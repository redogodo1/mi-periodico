import type { Article } from "./types";

export const MAX_RESULTS = 50;

const WORD = /[\p{L}\p{N}]+/gu;
const SNIPPET_LEAD = 60;
const SNIPPET_LENGTH = 180;

export interface Segment {
  text: string;
  hit: boolean;
}

export interface SearchResult {
  article: Article;
  title: Segment[];
  snippet: Segment[];
}

interface Field {
  text: string;
  words: string[];
}

export interface SearchIndex {
  entries: { article: Article; title: Field; subtitle: Field; body: Field }[];
  vocabulary: Set<string>;
}

/** A query word and the indexed words it matches; the value is false for a typo match. */
interface Term {
  query: string;
  hits: Map<string, boolean>;
}

type Range = [start: number, end: number];

function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** fold() plus `at`: where each folded char starts in `text`, and text.length as a last entry. */
function foldWithPositions(text: string): { folded: string; at: number[] } {
  let folded = "";
  const at: number[] = [];
  let position = 0;
  for (const char of text) {
    const plain = fold(char);
    for (let i = 0; i < plain.length; i++) at.push(position);
    folded += plain;
    position += char.length;
  }
  at.push(position);
  return { folded, at };
}

function stripMarkdown(markdown: string): string {
  return markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:#{1,6}|>|[-*+])\s+/gm, "")
    .replace(/[*`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildSearchIndex(articles: Article[]): SearchIndex {
  const vocabulary = new Set<string>();
  const field = (text: string): Field => {
    const words = [...new Set(fold(text).match(WORD) ?? [])];
    for (const word of words) vocabulary.add(word);
    return { text, words };
  };
  const entries = articles.map((article) => ({
    article,
    title: field(article.title),
    subtitle: field(article.subtitle),
    body: field(stripMarkdown(article.bodyMarkdown)),
  }));
  return { entries, vocabulary };
}

/** Damerau-Levenshtein distance (a swap of two letters counts as one) of at most `max`. */
function withinDistance(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d = Math.min(d, beforePrevious[j - 2] + 1);
      }
      current[j] = d;
      best = Math.min(best, d);
    }
    if (best > max) return false;
    beforePrevious = previous;
    previous = current;
  }
  return previous[b.length] <= max;
}

function matchTerm(query: string, vocabulary: Set<string>): Term {
  // no typos in short words or numbers: "2025" must not find "2026"
  const typos = query.length < 4 || /\d/.test(query) ? 0 : query.length < 8 ? 1 : 2;
  const hits = new Map<string, boolean>();
  for (const word of vocabulary) {
    if (query.length < 4 ? word.startsWith(query) : word.includes(query)) hits.set(word, true);
    else if (typos > 0 && withinDistance(query, word, typos)) hits.set(word, false);
  }
  return { query, hits };
}

/** 0 when no word of the field matches. Any exact match beats any typo; then the heavier field wins. */
function fieldScore(field: Field, term: Term, weight: number): number {
  let score = 0;
  for (const word of field.words) {
    const exact = term.hits.get(word);
    if (exact) return weight + 3;
    if (exact === false) score = weight;
  }
  return score;
}

function hitRanges(text: string, terms: Term[]): Range[] {
  const { folded, at } = foldWithPositions(text);
  const ranges: Range[] = [];
  for (const match of folded.matchAll(WORD)) {
    const word = match[0];
    for (const { query, hits } of terms) {
      const exact = hits.get(word);
      if (exact === undefined) continue;
      const start = match.index + (exact ? word.indexOf(query) : 0);
      const end = exact ? start + query.length : start + word.length;
      ranges.push([at[start], at[end]]);
      break;
    }
  }
  return ranges;
}

function toSegments(text: string, ranges: Range[], from = 0, to = text.length): Segment[] {
  const segments: Segment[] = [];
  let position = from;
  for (const [start, end] of ranges) {
    if (start < position || end > to) continue;
    if (start > position) segments.push({ text: text.slice(position, start), hit: false });
    segments.push({ text: text.slice(start, end), hit: true });
    position = end;
  }
  if (position < to) segments.push({ text: text.slice(position, to), hit: false });
  return segments;
}

/** The part of `text` around its first hit, cut at spaces. */
function excerpt(text: string, ranges: Range[]): Segment[] {
  const [hitStart, hitEnd] = ranges[0];
  let from = Math.max(0, hitStart - SNIPPET_LEAD);
  if (from > 0) from = text.indexOf(" ", from) + 1 || from;
  if (from > hitStart) from = hitStart;
  let to = Math.min(text.length, from + SNIPPET_LENGTH);
  if (to < text.length) to = Math.max(hitEnd, text.lastIndexOf(" ", to));
  const segments = toSegments(text, ranges, from, to);
  if (from > 0) segments.unshift({ text: "…", hit: false });
  if (to < text.length) segments.push({ text: "…", hit: false });
  return segments;
}

/**
 * Every query word must appear in the title, subtitle or body. `onlyIds` limits the
 * search to those articles; with it, an empty query lists them all.
 */
export function searchArticles(index: SearchIndex, query: string, onlyIds?: Set<string>): SearchResult[] {
  const words = fold(query).match(WORD) ?? [];
  if (words.length === 0 && !onlyIds) return [];
  const terms = words.map((word) => matchTerm(word, index.vocabulary));

  const scored = [];
  for (const entry of index.entries) {
    if (onlyIds && !onlyIds.has(entry.article.id)) continue;
    let score = 0;
    const matchesAll = terms.every((term) => {
      const best = Math.max(
        fieldScore(entry.title, term, 3),
        fieldScore(entry.subtitle, term, 2),
        fieldScore(entry.body, term, 1)
      );
      score += best;
      return best > 0;
    });
    if (matchesAll) scored.push({ entry, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || b.entry.article.publishedAt.localeCompare(a.entry.article.publishedAt))
    .slice(0, MAX_RESULTS)
    .map(({ entry: { article, title, subtitle, body } }) => {
      const inSubtitle = hitRanges(subtitle.text, terms);
      const inBody = inSubtitle.length ? [] : hitRanges(body.text, terms);
      return {
        article,
        title: toSegments(title.text, hitRanges(title.text, terms)),
        snippet: inBody.length ? excerpt(body.text, inBody) : toSegments(subtitle.text, inSubtitle),
      };
    });
}

import { decodeHtmlEntities } from "./html-entities";
import { readTextCapped, withAbortTimeout } from "./http";
import { safeFetch } from "./safe-fetch";

const NUMBER = /(?<![\w#.,/-])(?:[$€£]\s?)?\d[\d.,]*(?:\s?[%€]|\s?[kKM]\b)?/g;
const MAX_NUMBER_LENGTH = 14;
const CONTEXT_LENGTH = 32;
const MAX_CANDIDATES = 1500;
/** The timeout can't interrupt the parsing, so a huge table of numbers needs its own limit. */
const MAX_NUMBERS = 20_000;

/** Where a number sits in a page: the text around it, with every digit run masked so it survives updates. */
export interface NumberLocator {
  before: string;
  after: string;
  /** Position among the numbers that share the same surroundings. */
  index: number;
}

export interface NumberCandidate extends NumberLocator {
  text: string;
  /** Unmasked surroundings, to show to the reader. */
  shownBefore: string;
  shownAfter: string;
}

const mask = (text: string) => text.replace(/\d[\d.,]*/g, "#");

/** Visible text of an HTML or SVG document. JSON and plain text pass through almost unchanged. */
function toPlainText(body: string): string {
  const text = body
    .replace(/<!--[\s\S]*?(?:-->|$)/g, " ")
    .replace(/<(script|style)\b[\s\S]*?(?:<\/\1>|$)/gi, " ")
    // Quoted attributes may hold ">"; the length cap keeps an unclosed quote from rescanning the whole page
    .replace(/<[a-z/!](?:"[^"]{0,5000}"|'[^']{0,5000}'|[^<>"'])*>/gi, " ")
    .replace(/<[^<>]*>/g, " ");
  return decodeHtmlEntities(text).replace(/\s+/g, " ").trim();
}

function findNumbers(text: string): NumberCandidate[] {
  const seen = new Map<string, number>();
  const found: NumberCandidate[] = [];
  for (const match of text.matchAll(NUMBER)) {
    const number = match[0].replace(/[.,]+$/, "");
    if (number.length > MAX_NUMBER_LENGTH) continue;
    const start = match.index;
    const end = start + number.length;
    // Masked from a wider slice: a neighbour that gains a digit must not shift the window
    const rawBefore = text.slice(Math.max(0, start - CONTEXT_LENGTH * 4), start);
    const rawAfter = text.slice(end, end + CONTEXT_LENGTH * 4);
    const before = mask(rawBefore).slice(-CONTEXT_LENGTH);
    const after = mask(rawAfter).slice(0, CONTEXT_LENGTH);
    const key = `${before}\n${after}`;
    const index = seen.get(key) ?? 0;
    seen.set(key, index + 1);
    if (found.length >= MAX_NUMBERS) break;
    found.push({
      text: number,
      before,
      after,
      index,
      shownBefore: rawBefore.slice(-CONTEXT_LENGTH),
      shownAfter: rawAfter.slice(0, CONTEXT_LENGTH),
    });
  }
  return found;
}

/** The number at `locator`, or null when the page no longer has one there or it is ambiguous. */
export function locateNumber(numbers: NumberCandidate[], locator: NumberLocator): string | null {
  const exact = numbers.find(
    (n) => n.before === locator.before && n.after === locator.after && n.index === locator.index
  );
  if (exact) return exact.text;
  // One side of the text may change (a date, a name); the other still identifies the number if it is unique
  for (const side of ["before", "after"] as const) {
    const matches = numbers.filter((n) => locator[side].trim() && n[side] === locator[side]);
    if (matches.length === 1) return matches[0].text;
  }
  return null;
}

/** Reads a page and lists its numbers, or returns null when it can't be read. */
export async function readPageNumbers(url: string): Promise<{ title: string; numbers: NumberCandidate[] } | null> {
  try {
    return await withAbortTimeout(8000, async (signal) => {
      const fetched = await safeFetch(url, {
        signal,
        cache: "no-store",
        headers: () => ({ Accept: "text/html,application/json,image/svg+xml,*/*;q=0.5", "User-Agent": "MiPeriodico-Counters/1.0" }),
      });
      if (!fetched?.res.ok) return null;
      const type = fetched.res.headers.get("content-type") ?? "";
      if (type && !/text|json|xml/i.test(type)) return null;
      const body = await readTextCapped(fetched.res, 2 * 1024 * 1024);
      const title = body.match(/<title[^<>]*>([^<]*)</i)?.[1] ?? "";
      return { title: decodeHtmlEntities(title).replace(/\s+/g, " ").trim(), numbers: findNumbers(toPlainText(body)) };
    });
  } catch {
    return null;
  }
}

/** Candidates to offer: percentages first, since most progress counters are one, then page order. */
export function rankNumbers(numbers: NumberCandidate[]): NumberCandidate[] {
  const isPercent = (n: NumberCandidate) => n.text.endsWith("%");
  return [...numbers.filter(isPercent), ...numbers.filter((n) => !isPercent(n))].slice(0, MAX_CANDIDATES);
}

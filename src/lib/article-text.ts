import { decodeHtmlEntities } from "./html-entities";

// Tag matches are single passes over the page. A lazy `<p>[\s\S]*?</p>` rescans the rest of the page for
// every unclosed tag, which takes seconds on a 1 MB page, and no timeout can interrupt it.

const MIN_BLOCK_CHARS = 35;
/** Less text than this inside a container means the body is somewhere else. */
const MIN_BODY_CHARS = 400;
/** Blocks with more link text than this are menus and lists of other stories. */
const MAX_LINK_SHARE = 0.6;

const NOISE_TAG = /<(\/?)(script|style|nav|footer|header|aside|noscript)\b[^<>]*>/gi;
const TEXT_TAG = /<(\/?)(?:p|li|td|th|h2|h3)\b[^<>]*>/gi;
/** Also takes text that sits directly in a <div> or between <br>. */
const ANY_BLOCK_TAG = /<(\/?)(?:p|li|td|th|h[1-6]|div|section|ul|ol|table|tr|br|figure|figcaption|blockquote)\b[^<>]*>/gi;

const toText = (html: string) =>
  decodeHtmlEntities(html.replace(/<[^<>]*>/g, " ")).replace(/\s+/g, " ").trim();

function removeComments(html: string): string {
  const [first, ...rest] = html.split("<!--");
  return [first, ...rest.map((part) => part.slice(part.includes("-->") ? part.indexOf("-->") + 3 : 0))].join(" ");
}

function removeNoise(html: string): string {
  const tags = [...html.matchAll(NOISE_TAG)].map((m) => ({
    name: m[2].toLowerCase(),
    closes: m[1] === "/",
    start: m.index,
    end: m.index + m[0].length,
  }));
  const lastClose = new Map(tags.filter((t) => t.closes).map((t) => [t.name, t.start]));
  let out = "";
  let kept = 0;
  let open: string | null = null;
  for (const tag of tags) {
    if (open === null) {
      // One that never closes would swallow the rest of the page
      if (tag.closes || (lastClose.get(tag.name) ?? -1) < tag.start) continue;
      out += `${html.slice(kept, tag.start)} `;
      open = tag.name;
    } else if (tag.closes && tag.name === open) {
      open = null;
      kept = tag.end;
    }
  }
  return out + html.slice(kept);
}

function linkTextLength(html: string): number {
  return html
    .split(/<a\b[^<>]*>/i)
    .slice(1)
    .reduce((sum, part) => sum + toText(part.split(/<\/a>/i)[0]).length, 0);
}

/** Joins the text that follows each `tag`, up to the next one, skipping short pieces and lists of links. */
function readBlocks(html: string, tag: RegExp, maxChars: number): string {
  const tags = [...html.matchAll(tag)];
  const blocks: string[] = [];
  let length = 0;
  for (let i = 0; i < tags.length && length < maxChars; i++) {
    if (tag === TEXT_TAG && tags[i][1] === "/") continue;
    const block = html.slice(tags[i].index + tags[i][0].length, tags[i + 1]?.index);
    const text = toText(block);
    if (text.length < MIN_BLOCK_CHARS || linkTextLength(block) > text.length * MAX_LINK_SHARE) continue;
    blocks.push(text);
    length += text.length + 1;
  }
  return blocks.join("\n").slice(0, maxChars);
}

/** Text of an element known to hold the article. Some sites write it without <p>. */
function readBody(html: string, maxChars: number): string {
  const text = readBlocks(html, TEXT_TAG, maxChars);
  if (text.length >= maxChars / 2) return text;
  const loose = readBlocks(html, ANY_BLOCK_TAG, maxChars);
  return loose.length > text.length * 1.5 ? loose : text;
}

/**
 * The text of the article in a page, without the menus and headlines around it. Looks in the marked
 * article body first, then in the longest <article>, then in <main>, and last in the whole page.
 */
export function extractReadableExcerpt(html: string, maxChars = 3400): string {
  const clean = removeNoise(removeComments(html));

  const body = clean.search(/<[a-z]+\b[^<>]*\bitemprop=["']?articleBody/i);
  const main = clean.search(/<main\b/i);
  const articles = clean
    .split(/<article\b/i)
    .slice(1)
    .map((part) => part.split(/<\/article>/i)[0]);

  const candidates = [
    () => (body >= 0 ? readBlocks(clean.slice(body), TEXT_TAG, maxChars) : ""),
    () => articles.map((a) => readBody(a, maxChars)).reduce((a, b) => (b.length > a.length ? b : a), ""),
    () => (main >= 0 ? readBlocks(clean.slice(main), TEXT_TAG, maxChars) : ""),
  ];
  for (const read of candidates) {
    const text = read();
    if (text.length >= MIN_BODY_CHARS) return text;
  }
  return readBlocks(clean, TEXT_TAG, maxChars);
}

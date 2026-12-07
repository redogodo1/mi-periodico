import { decodeHtmlEntities } from "./html-entities";
import { readTextCapped } from "./http";
import { safeFetch } from "./safe-fetch";
import { verifyImageUrl, verifyWebPage, verifyYouTubeVideo } from "./link-verifier";
import type { InlineImage, SourceLink, YouTubeVideo } from "./types";

export interface RawNewsItem {
  title: string;
  url: string;
  sourceName: string;
  pubDate: string;
  description: string;
  imageUrl?: string;
}

export interface GatheredSource {
  title: string;
  url: string;
  sourceName: string;
  pubDate: string;
  snippet: string;
  articleText: string;
  isOfficial: boolean;
  verifiedImages: string[];
}

export interface GatheredStoryBundle {
  topicQuery: string;
  sources: GatheredSource[];
  youtubeVideos: YouTubeVideo[];
}

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function decodeXmlEntities(str: string): string {
  const unwrapped = str.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  // RSS feeds escape HTML text inside XML ("&amp;#243;"), which needs two passes.
  return decodeHtmlEntities(decodeHtmlEntities(unwrapped))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function unwrapBingNewsUrl(rawLink: string): string {
  try {
    const u = new URL(rawLink);
    if (u.hostname.includes("bing.com")) {
      const target = u.searchParams.get("url");
      if (target) return target;
    }
  } catch {
    // ignore
  }
  return rawLink;
}

export function normalizeSourceUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    for (const key of Array.from(u.searchParams.keys())) {
      if (key.toLowerCase().startsWith("utm_")) u.searchParams.delete(key);
    }
    return u.toString();
  } catch {
    return url;
  }
}

export function isDateFresh(rawDate: string | null | undefined, maxAgeDays: number): boolean {
  if (!rawDate) return false;
  const ts = Date.parse(rawDate);
  if (!Number.isFinite(ts)) return false;
  const ageMs = Date.now() - ts;
  return ageMs >= -12 * 3600 * 1000 && ageMs <= maxAgeDays * 24 * 3600 * 1000;
}

export function formatSpainShortDate(rawDate: string | null | undefined): string {
  if (!rawDate) return "Fecha reciente";
  const ts = Date.parse(rawDate);
  if (!Number.isFinite(ts)) return rawDate;
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(ts));
}

function isUsefulEditorialImage(url: string | null | undefined): url is string {
  if (!url) return false;
  const lower = url.toLowerCase();
  if (
    lower.includes("favicon") ||
    lower.includes("avatar") ||
    lower.includes("/logo") ||
    lower.includes("site-icon") ||
    lower.includes("1x1") ||
    lower.endsWith(".svg")
  ) {
    return false;
  }
  return true;
}

function parseRssItems(xml: string, fallbackSource: string): RawNewsItem[] {
  const items: RawNewsItem[] = [];
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);
  for (const match of itemMatches) {
    const block = match[1];
    const titleMatch = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const descMatch = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
    const pubMatch = block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);
    const sourceMatch = block.match(/<(?:News:Source|source)[^>]*>([\s\S]*?)<\/(?:News:Source|source)>/i);
    const imgMatch =
      block.match(/<News:Image[^>]*>([\s\S]*?)<\/News:Image>/i) ??
      block.match(/<media:content[^>]+url=["']([^"']+)["']/i) ??
      block.match(/<enclosure[^>]+url=["']([^"']+)["']/i);

    const title = titleMatch ? decodeXmlEntities(titleMatch[1]) : "";
    let url = linkMatch ? decodeXmlEntities(linkMatch[1]) : "";
    if (!title || !url) continue;

    url = unwrapBingNewsUrl(url);
    items.push({
      title,
      url,
      sourceName: sourceMatch ? decodeXmlEntities(sourceMatch[1]) : fallbackSource,
      pubDate: pubMatch ? decodeXmlEntities(pubMatch[1]) : "",
      description: descMatch ? decodeXmlEntities(descMatch[1]).slice(0, 600) : "",
      imageUrl: imgMatch ? decodeXmlEntities(imgMatch[1]) : undefined,
    });
  }
  return items;
}

async function fetchRssFeed(url: string, fallbackSource: string): Promise<RawNewsItem[]> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 6500);
  try {
    const fetched = await safeFetch(url, {
      signal: c.signal,
      headers: () => ({ "User-Agent": BROWSER_UA, Accept: "application/rss+xml, application/xml, text/xml" }),
      cache: "no-store",
    });
    if (!fetched || !fetched.res.ok) return [];
    const { res } = fetched;
    const xml = await readTextCapped(res, 1024 * 1024);
    return parseRssItems(xml, fallbackSource);
  } catch {
    return [];
  } finally {
    clearTimeout(t);
  }
}

export async function searchBingNews(query: string, mkt: "es-ES" | "en-US" = "es-ES"): Promise<RawNewsItem[]> {
  const url = `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss&mkt=${mkt}&qft=interval%3d%227%22`;
  return fetchRssFeed(url, mkt === "es-ES" ? "Bing Noticias" : "Bing News");
}

export async function searchGoogleNews(query: string, days = 4, lang: "es" | "en" = "es"): Promise<RawNewsItem[]> {
  const params =
    lang === "es"
      ? "hl=es&gl=ES&ceid=ES:es"
      : "hl=en-US&gl=US&ceid=US:en";
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:${days}d`)}&${params}`;
  return fetchRssFeed(url, "Google News");
}

export async function searchYouTubeVideos(query: string, limit = 1): Promise<YouTubeVideo[]> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 6000);
  try {
    const res = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIIAw%253D%253D`,
      {
        signal: c.signal,
        headers: { "User-Agent": BROWSER_UA, "Accept-Language": "es-ES,es;q=0.9,en;q=0.8" },
      }
    );
    if (!res.ok) return [];
    const html = await readTextCapped(res, 2 * 1024 * 1024);
    const ids = Array.from(
      new Set(
        Array.from(html.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g)).map((m) => m[1])
      )
    ).slice(0, 3);

    const verified = await Promise.all(
      ids.map((id) => verifyYouTubeVideo(`https://www.youtube.com/watch?v=${id}`))
    );
    return verified.filter((v): v is YouTubeVideo => v !== null).slice(0, limit);
  } catch {
    return [];
  } finally {
    clearTimeout(t);
  }
}

const OFFICIAL_DOMAIN_HINTS = [
  "nvidia.com",
  "amd.com",
  "apple.com",
  "samsung.com",
  "xiaomi.com",
  "mi.com",
  "huawei.com",
  "rockstargames.com",
  "nintendo.com",
  "nintendo.es",
  "nintendo.co.jp",
  "nintendo.co.uk",
  "nintendo.de",
  "nintendo.fr",
  "nintendo.it",
  "nintendo.com.au",
  "playstation.com",
  "minecraft.net",
  "github.com",
  "git.magicbean.dev",
  "favb.es",
  "nasa.gov",
  "esa.int",
  "spacex.com",
  "marvel.com",
  "steampowered.com",
];

export function looksOfficialUrl(url: string): boolean {
  let hostname: string;
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return OFFICIAL_DOMAIN_HINTS.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`)
  );
}

/**
 * Matches whole words (plus a plural ending), so "ia" does not match "Suecia".
 * Digits count as a boundary: "cv" matches "300CV".
 */
function keywordMatcher(keywords: string[]): (text: string) => boolean {
  const words = keywords.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const re = new RegExp(`(?<!\\p{L})(?:${words})(?:s|es)?(?!\\p{L})`, "iu");
  return (text) => re.test(text);
}

export async function gatherVerifiedNewsForQuery(
  query: string,
  options: {
    mkt?: "es-ES" | "en-US";
    extraRssUrls?: string[];
    filteredRssFeeds?: Array<{ url: string; keywords: string[]; sourceLabel?: string }>;
    includeYouTube?: boolean;
    youtubeQuery?: string;
    maxAgeDays?: number;
    maxCandidates?: number;
    skipUrls?: ReadonlySet<string>;
  } = {}
): Promise<GatheredStoryBundle> {
  const mkt = options.mkt ?? "es-ES";
  const maxAgeDays = options.maxAgeDays ?? 5;
  const maxCandidates = options.maxCandidates ?? 8;

  const [bingItems, extraBatches, filteredBatches, ytVideos] = await Promise.all([
    searchBingNews(query, mkt),
    Promise.all((options.extraRssUrls ?? []).map((u) => fetchRssFeed(u, "Feed especializado"))),
    Promise.all(
      (options.filteredRssFeeds ?? []).map(async (f) => {
        const items = await fetchRssFeed(f.url, f.sourceLabel ?? "Medio especializado");
        const matches = keywordMatcher(f.keywords);
        return items.filter((item) => matches(`${item.title} ${item.description}`));
      })
    ),
    options.includeYouTube
      ? searchYouTubeVideos(options.youtubeQuery ?? query, 1)
      : Promise.resolve([]),
  ]);

  const combinedRaw = [...extraBatches.flat(), ...filteredBatches.flat(), ...bingItems];
  let candidates = combinedRaw.filter(
    (item) => !item.pubDate || isDateFresh(item.pubDate, maxAgeDays)
  );

  if (candidates.length < 4) {
    const gItems = await searchGoogleNews(query, maxAgeDays, mkt === "es-ES" ? "es" : "en");
    candidates = [
      ...candidates,
      ...gItems.filter((item) => !item.pubDate || isDateFresh(item.pubDate, maxAgeDays)),
    ];
  }

  candidates.sort((a, b) => (Date.parse(b.pubDate || "0") || 0) - (Date.parse(a.pubDate || "0") || 0));
  const uniqueByUrl = Array.from(
    new Map(candidates.map((c) => [c.url, c])).values()
  )
    .filter((c) => !options.skipUrls?.has(normalizeSourceUrl(c.url)))
    .slice(0, maxCandidates);

  const verifiedPages = await Promise.all(
    uniqueByUrl.map(async (item) => {
      const check = await verifyWebPage(item.url);
      if (!check.ok || check.finalUrl.includes("news.google.com/rss/articles")) {
        return null;
      }
      const effectiveDate = item.pubDate || check.publishedTime || "";
      if (!isDateFresh(effectiveDate, maxAgeDays)) return null;

      // Verify images belonging ONLY to THIS specific article (never cross-contaminate!)
      const rawPerSourceImages = [check.ogImage, item.imageUrl].filter(isUsefulEditorialImage);
      const imgChecks = await Promise.all(rawPerSourceImages.map(verifyImageUrl));
      const verifiedImages = Array.from(
        new Set(imgChecks.filter((u): u is string => Boolean(u)))
      );

      return {
        title: item.title || check.title || "Noticia",
        url: check.finalUrl,
        sourceName: item.sourceName,
        pubDate: formatSpainShortDate(effectiveDate),
        snippet: item.description,
        articleText: check.textExcerpt || item.description,
        isOfficial: looksOfficialUrl(check.finalUrl),
        verifiedImages,
      } satisfies GatheredSource;
    })
  );

  const sources = verifiedPages.filter((s): s is GatheredSource => s !== null);

  return {
    topicQuery: query,
    sources,
    youtubeVideos: ytVideos,
  };
}

export function buildArticleMediaFromBundle(
  bundle: GatheredStoryBundle,
  usedSourceIndices: number[],
  wordCount: number
): {
  sourceLinks: SourceLink[];
  coverImageUrl: string;
  inlineImages: InlineImage[];
  youtubeVideos: YouTubeVideo[];
} {
  const validIndices = usedSourceIndices.filter(
    (idx) => Number.isInteger(idx) && idx >= 0 && idx < bundle.sources.length
  );
  const selectedSources =
    validIndices.length > 0
      ? validIndices.map((idx) => bundle.sources[idx])
      : bundle.sources.slice(0, 2);

  // Use ONLY images from the specific sources used for THIS article!
  const scopedImages = Array.from(
    new Set(selectedSources.flatMap((s) => s.verifiedImages))
  );

  const maxInline = wordCount >= 750 ? 3 : 2;
  return {
    sourceLinks: selectedSources.slice(0, 4).map((s) => ({
      title: `${s.title} (${s.sourceName} · ${s.pubDate})`,
      url: s.url,
      isOfficial: s.isOfficial,
    })),
    coverImageUrl: scopedImages[0] ?? "",
    inlineImages: scopedImages.slice(1, 1 + maxInline).map((url, idx) => ({
      url,
      caption: `Imagen verificada de la fuente (${selectedSources[0]?.sourceName ?? "medio"}) ${idx + 1}`,
    })),
    youtubeVideos: bundle.youtubeVideos,
  };
}

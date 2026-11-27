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

export interface GatheredStoryBundle {
  topicQuery: string;
  sources: Array<{
    title: string;
    url: string;
    sourceName: string;
    pubDate: string;
    snippet: string;
    isOfficial: boolean;
  }>;
  images: string[];
  youtubeVideos: YouTubeVideo[];
}

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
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
      description: descMatch ? decodeXmlEntities(descMatch[1]).slice(0, 500) : "",
      imageUrl: imgMatch ? decodeXmlEntities(imgMatch[1]) : undefined,
    });
  }
  return items;
}

async function fetchRssFeed(url: string, fallbackSource: string): Promise<RawNewsItem[]> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 6500);
  try {
    const res = await fetch(url, {
      signal: c.signal,
      headers: { "User-Agent": BROWSER_UA, Accept: "application/rss+xml, application/xml, text/xml" },
      cache: "no-store",
    });
    if (!res.ok) return [];
    const xml = await res.text();
    return parseRssItems(xml, fallbackSource);
  } catch {
    return [];
  } finally {
    clearTimeout(t);
  }
}

export async function searchBingNews(query: string, mkt: "es-ES" | "en-US" = "es-ES"): Promise<RawNewsItem[]> {
  const url = `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss&mkt=${mkt}`;
  return fetchRssFeed(url, mkt === "es-ES" ? "Bing Noticias" : "Bing News");
}

export async function searchGoogleNews(query: string, lang: "es" | "en" = "es"): Promise<RawNewsItem[]> {
  const params =
    lang === "es"
      ? "hl=es&gl=ES&ceid=ES:es"
      : "hl=en-US&gl=US&ceid=US:en";
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:7d`)}&${params}`;
  return fetchRssFeed(url, "Google News");
}

export async function searchYouTubeVideos(query: string, limit = 2): Promise<YouTubeVideo[]> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 6000);
  try {
    const res = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
      {
        signal: c.signal,
        headers: { "User-Agent": BROWSER_UA, "Accept-Language": "es-ES,es;q=0.9,en;q=0.8" },
      }
    );
    if (!res.ok) return [];
    const html = await res.text();
    const ids = Array.from(
      new Set(
        Array.from(html.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g)).map((m) => m[1])
      )
    ).slice(0, 4);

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
  "xiaomi",
  "huawei.com",
  "rockstargames.com",
  "nintendo.",
  "playstation.com",
  "minecraft.net",
  "github.com",
  "git.magicbean.dev",
  "favb.es",
  "nasa.gov",
  "esa.int",
  "spacex.com",
  "marvel.com",
  "store.steampowered.com",
];

function looksOfficialUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return OFFICIAL_DOMAIN_HINTS.some((hint) => lower.includes(hint));
}

export async function gatherVerifiedNewsForQuery(
  query: string,
  options: {
    mkt?: "es-ES" | "en-US";
    extraRssUrls?: string[];
    includeYouTube?: boolean;
    youtubeQuery?: string;
  } = {}
): Promise<GatheredStoryBundle> {
  const mkt = options.mkt ?? "es-ES";
  const [bingItems, extraBatches, ytVideos] = await Promise.all([
    searchBingNews(query, mkt),
    Promise.all((options.extraRssUrls ?? []).map((u) => fetchRssFeed(u, "Feed oficial"))),
    options.includeYouTube
      ? searchYouTubeVideos(options.youtubeQuery ?? query, 1)
      : Promise.resolve([]),
  ]);

  let candidates = [...extraBatches.flat(), ...bingItems];
  if (candidates.length < 3) {
    const gItems = await searchGoogleNews(query, mkt === "es-ES" ? "es" : "en");
    candidates = [...candidates, ...gItems];
  }

  // Deduplicate by URL and pick top 5 to verify live HTTP status + extract OG images
  const uniqueByUrl = Array.from(
    new Map(candidates.map((c) => [c.url, c])).values()
  ).slice(0, 5);

  const verifiedPages = await Promise.all(
    uniqueByUrl.map(async (item) => {
      const check = await verifyWebPage(item.url);
      return { item, check };
    })
  );

  const sources: GatheredStoryBundle["sources"] = [];
  const rawImages: string[] = [];

  for (const { item, check } of verifiedPages) {
    if (!check.ok) continue;
    // Skip unresolvable Google News wrapper URLs if they didn't redirect to publisher
    if (check.finalUrl.includes("news.google.com/rss/articles")) continue;

    sources.push({
      title: item.title || check.title || "Noticia",
      url: check.finalUrl,
      sourceName: item.sourceName,
      pubDate: item.pubDate,
      snippet: item.description,
      isOfficial: looksOfficialUrl(check.finalUrl),
    });

    if (check.ogImage) rawImages.push(check.ogImage);
    if (item.imageUrl) rawImages.push(item.imageUrl);
  }

  for (const yt of ytVideos) {
    rawImages.push(`https://i.ytimg.com/vi/${yt.videoId}/hqdefault.jpg`);
  }

  const verifiedImgChecks = await Promise.all(
    Array.from(new Set(rawImages)).slice(0, 6).map(verifyImageUrl)
  );
  const images = Array.from(
    new Set(verifiedImgChecks.filter((u): u is string => Boolean(u)))
  );

  return {
    topicQuery: query,
    sources,
    images,
    youtubeVideos: ytVideos,
  };
}

export function buildArticleMediaFromBundle(
  bundle: GatheredStoryBundle,
  wordCount: number
): {
  sourceLinks: SourceLink[];
  coverImageUrl: string;
  inlineImages: InlineImage[];
  youtubeVideos: YouTubeVideo[];
} {
  const maxInline = wordCount >= 750 ? 3 : 2;
  return {
    sourceLinks: bundle.sources.slice(0, 4).map((s) => ({
      title: `${s.title} (${s.sourceName})`,
      url: s.url,
      isOfficial: s.isOfficial,
    })),
    coverImageUrl: bundle.images[0] ?? "",
    inlineImages: bundle.images.slice(1, 1 + maxInline).map((url, idx) => ({
      url,
      caption: `Imagen de fuente verificada ${idx + 1}`,
    })),
    youtubeVideos: bundle.youtubeVideos,
  };
}

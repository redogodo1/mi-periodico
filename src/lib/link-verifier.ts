import { readTextCapped, withAbortTimeout } from "./http";
import type { InlineImage, SourceLink, YouTubeVideo } from "./types";

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const BLOCKED_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "metadata.google.internal",
]);

function isSafeExternalUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (BLOCKED_HOSTS.has(host) || host.endsWith(".local") || host.endsWith(".internal")) {
      return null;
    }
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(host)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractMetaTag(html: string, propertyNames: string[]): string | null {
  for (const prop of propertyNames) {
    const escaped = prop.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regexA = new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      "i"
    );
    const matchA = html.match(regexA);
    if (matchA?.[1]) return matchA[1].trim();

    const regexB = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
      "i"
    );
    const matchB = html.match(regexB);
    if (matchB?.[1]) return matchB[1].trim();
  }
  return null;
}

function extractPublishedTime(html: string): string | null {
  const fromMeta = extractMetaTag(html, [
    "article:published_time",
    "og:published_time",
    "publish-date",
    "pubdate",
    "datePublished",
    "og:updated_time",
  ]);
  if (fromMeta) return fromMeta;

  const jsonLdMatch = html.match(/"datePublished"\s*:\s*"([^"]+)"/i);
  if (jsonLdMatch?.[1]) return jsonLdMatch[1].trim();

  const timeTagMatch = html.match(/<time[^>]+datetime=["']([^"']+)["']/i);
  if (timeTagMatch?.[1]) return timeTagMatch[1].trim();

  return null;
}

function extractReadableExcerpt(html: string, maxChars = 3400): string {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ");

  const paragraphs: string[] = [];
  const pMatches = withoutScripts.matchAll(/<(?:p|li|td|th|h2|h3)\b[^>]*>([\s\S]*?)<\/(?:p|li|td|th|h2|h3)>/gi);
  for (const m of pMatches) {
    const text = m[1]
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/\s+/g, " ")
      .trim();
    if (text.length >= 35) {
      paragraphs.push(text);
    }
    if (paragraphs.join("\n").length >= maxChars) break;
  }

  return paragraphs.join("\n").slice(0, maxChars);
}

export interface VerifiedWebPage {
  ok: boolean;
  finalUrl: string;
  title: string | null;
  ogImage: string | null;
  publishedTime: string | null;
  textExcerpt: string;
}

export async function verifyWebPage(rawUrl: string): Promise<VerifiedWebPage> {
  const parsed = isSafeExternalUrl(rawUrl);
  if (!parsed) {
    return { ok: false, finalUrl: rawUrl, title: null, ogImage: null, publishedTime: null, textExcerpt: "" };
  }

  try {
    return await withAbortTimeout(7500, async (signal) => {
      const res = await fetch(parsed.toString(), {
        method: "GET",
        redirect: "follow",
        signal,
        headers: {
          "User-Agent": BROWSER_UA,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
        },
      });

      if (!res.ok || res.status >= 400) {
        return {
          ok: false,
          finalUrl: res.url || rawUrl,
          title: null,
          ogImage: null,
          publishedTime: null,
          textExcerpt: "",
        };
      }

      const contentType = res.headers.get("content-type") ?? "";
      if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
        return {
          ok: true,
          finalUrl: res.url || rawUrl,
          title: null,
          ogImage: null,
          publishedTime: null,
          textExcerpt: "",
        };
      }

      const html = await readTextCapped(res, 256 * 1024);
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const pageTitle = titleMatch?.[1]?.replace(/\s+/g, " ").trim() ?? null;

      if (
        pageTitle &&
        /^(404|page not found|not found|error 404|página no encontrada)/i.test(pageTitle)
      ) {
        return {
          ok: false,
          finalUrl: res.url || rawUrl,
          title: pageTitle,
          ogImage: null,
          publishedTime: null,
          textExcerpt: "",
        };
      }

      let ogImage = extractMetaTag(html, [
        "og:image",
        "twitter:image",
        "twitter:image:src",
      ]);
      if (ogImage) {
        try {
          ogImage = new URL(ogImage, res.url || parsed.toString()).toString();
        } catch {
          ogImage = null;
        }
      }

      const publishedTime = extractPublishedTime(html);
      const textExcerpt = extractReadableExcerpt(html, 3400);

      return {
        ok: true,
        finalUrl: res.url || parsed.toString(),
        title: pageTitle,
        ogImage,
        publishedTime,
        textExcerpt,
      };
    });
  } catch {
    return { ok: false, finalUrl: rawUrl, title: null, ogImage: null, publishedTime: null, textExcerpt: "" };
  }
}

export async function verifyImageUrl(rawUrl: string): Promise<string | null> {
  const parsed = isSafeExternalUrl(rawUrl);
  if (!parsed) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    let res = await fetch(parsed.toString(), {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": BROWSER_UA, Accept: "image/*,*/*;q=0.8" },
    });
    if (res.status === 405 || res.status === 403) {
      res = await fetch(parsed.toString(), {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": BROWSER_UA,
          Accept: "image/*,*/*;q=0.8",
          Range: "bytes=0-1024",
        },
      });
    }
    clearTimeout(timer);
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!ct.startsWith("image/")) return null;
    return res.url || parsed.toString();
  } catch {
    return null;
  }
}

export function extractYouTubeId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtu.be") {
      const id = u.pathname.split("/").filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      const v = u.searchParams.get("v");
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split("/").filter(Boolean);
      if ((parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live") && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function verifyYouTubeVideo(rawUrl: string, fallbackTitle?: string): Promise<YouTubeVideo | null> {
  const videoId = extractYouTubeId(rawUrl);
  if (!videoId) return null;
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  try {
    const data = await withAbortTimeout(5000, async (signal) => {
      const res = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
        { signal }
      );
      if (!res.ok) return null;
      return JSON.parse(await readTextCapped(res, 64 * 1024)) as { title?: string };
    });
    if (!data) return null;
    return {
      videoId,
      title: data.title || fallbackTitle || "Vídeo relacionado",
      url: canonicalUrl,
    };
  } catch {
    return null;
  }
}

export async function verifySourcesAndExtractMedia(
  candidateLinks: Array<{ title: string; url: string; isOfficial?: boolean }>,
  candidateImageUrls: string[],
  candidateYouTubeUrls: Array<{ url: string; title?: string }>
): Promise<{
  verifiedLinks: SourceLink[];
  coverImageUrl: string;
  inlineImages: InlineImage[];
  youtubeVideos: YouTubeVideo[];
}> {
  const uniqueLinks = Array.from(
    new Map(candidateLinks.filter((l) => l.url).map((l) => [l.url.trim(), l])).values()
  ).slice(0, 6);

  const pageChecks = await Promise.all(
    uniqueLinks.map(async (link) => {
      const check = await verifyWebPage(link.url);
      return { link, check };
    })
  );

  const verifiedLinks: SourceLink[] = [];
  const discoveredOgImages: string[] = [];

  for (const { link, check } of pageChecks) {
    if (!check.ok) continue;
    verifiedLinks.push({
      title: link.title || check.title || new URL(check.finalUrl).hostname,
      url: check.finalUrl,
      isOfficial: Boolean(link.isOfficial),
    });
    if (check.ogImage) discoveredOgImages.push(check.ogImage);
  }

  const ytChecks = await Promise.all(
    candidateYouTubeUrls.slice(0, 3).map((item) => verifyYouTubeVideo(item.url, item.title))
  );
  const youtubeVideos = ytChecks.filter((v): v is YouTubeVideo => v !== null);

  for (const sl of verifiedLinks) {
    if (youtubeVideos.length >= 2) break;
    const ytId = extractYouTubeId(sl.url);
    if (ytId && !youtubeVideos.some((v) => v.videoId === ytId)) {
      const yt = await verifyYouTubeVideo(sl.url, sl.title);
      if (yt) youtubeVideos.push(yt);
    }
  }

  const allImgCandidates = Array.from(
    new Set([
      ...discoveredOgImages,
      ...candidateImageUrls,
      ...youtubeVideos.map((v) => `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`),
    ])
  ).slice(0, 8);

  const verifiedImageResults = await Promise.all(allImgCandidates.map(verifyImageUrl));
  const validImages = Array.from(
    new Set(verifiedImageResults.filter((u): u is string => Boolean(u)))
  );

  const coverImageUrl = validImages[0] ?? "";
  const inlineImages: InlineImage[] = validImages.slice(1, 4).map((url, idx) => ({
    url,
    caption: `Imagen relacionada ${idx + 1}`,
  }));

  return {
    verifiedLinks,
    coverImageUrl,
    inlineImages,
    youtubeVideos,
  };
}

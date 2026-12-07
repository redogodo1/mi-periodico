import { decodeHtmlEntities } from "./html-entities";
import { readTextCapped, withAbortTimeout } from "./http";
import { safeFetch } from "./safe-fetch";
import type { YouTubeChannel } from "./types";

const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;

/** Accepts a UC id, an @handle or a youtube.com channel URL. The input is only parsed, never fetched. */
export function parseChannelInput(raw: string): { id: string } | { handle: string } | null {
  let value = raw.trim();
  const url = value.match(/^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/([^?#]*)/i);
  if (url) {
    const [first = "", second = ""] = url[1].split("/");
    try {
      value = decodeURIComponent(first === "channel" ? second : first);
    } catch {
      return null;
    }
  }
  if (CHANNEL_ID.test(value)) return { id: value };
  if (/^@[\p{L}\p{N}._·-]{1,100}$/u.test(value)) return { handle: value };
  return null;
}

async function youtubeApi<T>(resource: "channels" | "videos", params: Record<string, string>): Promise<T> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("Falta YOUTUBE_API_KEY");
  const url = `https://www.googleapis.com/youtube/v3/${resource}?${new URLSearchParams(params)}`;
  return withAbortTimeout(8000, async (signal) => {
    const hit = await safeFetch(url, {
      signal,
      cache: "no-store",
      headers: (u): Record<string, string> =>
        u.hostname === "www.googleapis.com" ? { "X-goog-api-key": key } : {},
    });
    if (!hit?.res.ok) throw new Error(`YouTube ${resource}: HTTP ${hit?.res.status ?? "bloqueado"}`);
    return JSON.parse(await readTextCapped(hit.res, 2_000_000)) as T;
  });
}

export const VIDEO_WINDOW_HOURS = 48;
/** Gemini's free tier takes at most 8 hours of YouTube video per day. */
export const DAILY_VIDEO_SECONDS = 8 * 3600;
const MAX_VIDEO_SECONDS = 3600;
const SEGMENT_SECONDS = 1800;

export interface FeedVideo {
  videoId: string;
  channelId: string;
  title: string;
  publishedAt: string;
  description: string;
  isShort: boolean;
}

export function parseAtomFeed(xml: string, channelId: string): FeedVideo[] {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap(([, entry]) => {
    const tag = (name: string) =>
      decodeHtmlEntities(entry.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1] ?? "").trim();
    const videoId = tag("yt:videoId");
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return [];
    return [{
      videoId,
      channelId,
      title: tag("title"),
      publishedAt: tag("published"),
      description: tag("media:description"),
      isShort: /<link[^>]+href="[^"]*\/shorts\//.test(entry),
    }];
  });
}

export async function fetchChannelVideos(channelId: string): Promise<FeedVideo[]> {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
  return withAbortTimeout(8000, async (signal) => {
    const hit = await safeFetch(url, { signal, cache: "no-store", headers: () => ({}) });
    if (!hit?.res.ok) throw new Error(`YouTube RSS ${channelId}: HTTP ${hit?.res.status ?? "bloqueado"}`);
    return parseAtomFeed(await readTextCapped(hit.res, 1_000_000), channelId);
  });
}

export function isCandidate(video: FeedVideo, nowMs: number): boolean {
  const age = nowMs - Date.parse(video.publishedAt);
  return !video.isShort && age <= VIDEO_WINDOW_HOURS * 3600_000;
}

/** ISO 8601 duration as videos.list returns it (PT1H2M3S, P1DT2H, P0D). */
export function parseIsoDuration(value: string): number {
  const m = value.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return 0;
  const [d, h, min, s] = m.slice(1).map((n) => Number(n ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

/** Duration in seconds of each finished video. Live, upcoming and unknown ids are left out. */
export async function fetchVideoDurations(videoIds: string[]): Promise<Map<string, number>> {
  const durations = new Map<string, number>();
  for (let i = 0; i < videoIds.length; i += 50) {
    const data = await youtubeApi<{
      items?: Array<{ id: string; contentDetails: { duration?: string }; snippet: { liveBroadcastContent?: string } }>;
    }>("videos", { part: "contentDetails,snippet", id: videoIds.slice(i, i + 50).join(",") });
    for (const item of data.items ?? []) {
      const seconds = parseIsoDuration(item.contentDetails.duration ?? "");
      const live = item.snippet.liveBroadcastContent;
      if (seconds > 0 && live !== "live" && live !== "upcoming") durations.set(item.id, seconds);
    }
  }
  return durations;
}

/** The first hour of a video, in pieces of at most 30 minutes. */
export function segmentVideo(seconds: number): Array<{ start: number; end: number }> {
  const total = Math.min(seconds, MAX_VIDEO_SECONDS);
  const segments = [];
  for (let start = 0; start < total; start += SEGMENT_SECONDS) {
    segments.push({ start, end: Math.min(start + SEGMENT_SECONDS, total) });
  }
  return segments;
}

/** About 100 tokens per second at low media resolution, plus the prompt. */
export function estimateSegmentTokens(seconds: number): number {
  return seconds * 100 + 3000;
}

/** Last midnight in Pacific time, when the daily quota resets. Off by an hour on DST change days. */
export function lastPacificMidnight(now: Date): Date {
  const [h, m, s] = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
    .format(now)
    .split(":")
    .map(Number);
  return new Date(now.getTime() - ((h * 3600 + m * 60 + s) * 1000 + now.getMilliseconds()));
}

/** Name and avatar of a channel through channels.list; null when it does not exist. */
export async function lookupChannel(
  query: { id: string } | { handle: string }
): Promise<Omit<YouTubeChannel, "status"> | null> {
  const data = await youtubeApi<{
    items?: Array<{ id: string; snippet: { title: string; thumbnails?: { medium?: { url: string } } } }>;
  }>("channels", {
    part: "snippet",
    ...("id" in query ? { id: query.id } : { forHandle: query.handle }),
  });
  const item = data.items?.[0];
  if (!item) return null;
  return {
    channelId: item.id,
    name: item.snippet.title,
    avatarUrl: item.snippet.thumbnails?.medium?.url ?? "",
  };
}
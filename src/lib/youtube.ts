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

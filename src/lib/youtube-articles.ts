import { MediaResolution, type GoogleGenAI } from "@google/genai";
import { countWords, generateJsonWithGemini, PRIMARY_MODEL, toImportance } from "./gemini";
import { GeminiRpmLimiter } from "./gemini-limiter";
import { SECTIONS } from "./profile";
import { listSeenVideoIds, listYouTubeChannels, sumSeenVideoSeconds } from "./storage";
import type { Article, SeenVideo } from "./types";
import {
  DAILY_VIDEO_SECONDS,
  estimateSegmentTokens,
  fetchChannelVideos,
  fetchVideoDurations,
  isCandidate,
  lastPacificMidnight,
  segmentVideo,
  type FeedVideo,
} from "./youtube";

const VIDEO_MODEL = process.env.GEMINI_VIDEO_MODEL || "gemini-3.1-flash-lite";
const MODEL_ERRORS = [400, 404, 503];
const VIDEO_TIMEOUT_MS = 90_000;
const MIN_SEGMENT_WINDOW_MS = 30_000;
// Bounds the answer of the single text call when many videos fall back at once.
const MAX_DESCRIPTION_VIDEOS = 10;

type DraftArticle = Omit<Article, "id" | "editionId" | "publishedAt">;
type Video = FeedVideo & { channelName: string };

interface VideoDecision {
  action?: string;
  sectionSlug?: string;
  title?: string;
  subtitle?: string;
  bodyMarkdown?: string;
  importance?: number;
  mergeInto?: number;
  paragraph?: string;
}

/**
 * Applies Gemini's decision about one video to `articles` in place.
 * Returns null, without changes, when the decision is not usable.
 */
export function applyVideoDecision(
  articles: DraftArticle[],
  video: Video,
  decision: VideoDecision | null | undefined
): "article" | "merged" | "skipped" | null {
  if (decision?.action === "skip") return "skipped";
  const url = `https://www.youtube.com/watch?v=${video.videoId}`;
  const embed = { videoId: video.videoId, title: video.title, url };
  const link = { title: `Vídeo de ${video.channelName}: ${video.title}`, url, isOfficial: false };

  if (decision?.action === "merge") {
    const target = Number.isInteger(decision.mergeInto) ? articles[decision.mergeInto!] : undefined;
    const paragraph = typeof decision.paragraph === "string" ? decision.paragraph.trim() : "";
    if (!target || !paragraph) return null;
    const heading = target.bodyMarkdown.includes("## En vídeo") ? "" : "## En vídeo\n\n";
    const bodyMarkdown = `${target.bodyMarkdown.trimEnd()}\n\n${heading}${paragraph}`;
    articles[decision.mergeInto!] = {
      ...target,
      bodyMarkdown,
      wordCount: countWords(bodyMarkdown),
      // The video is not an official source of the added paragraph.
      verificationStatus: target.verificationStatus === "official" ? "corroborated" : target.verificationStatus,
      youtubeVideos: [...target.youtubeVideos.filter((v) => v.videoId !== video.videoId), embed],
      sourceLinks: [...target.sourceLinks, link],
    };
    return "merged";
  }

  const { title, bodyMarkdown } = decision ?? {};
  if (decision?.action !== "article" || typeof title !== "string" || typeof bodyMarkdown !== "string" || !bodyMarkdown.trim()) {
    return null;
  }
  const section =
    SECTIONS.find((s) => s.slug === decision.sectionSlug) ?? SECTIONS.find((s) => s.source === "youtube")!;
  articles.push({
    sectionSlug: section.slug,
    sectionName: section.name,
    title,
    subtitle: typeof decision.subtitle === "string" ? decision.subtitle : "",
    bodyMarkdown,
    wordCount: countWords(bodyMarkdown),
    verificationStatus: "corroborated",
    verificationNote: `Resumen de un vídeo de ${video.channelName}.`,
    coverImageUrl: `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`,
    inlineImages: [],
    youtubeVideos: [embed],
    sourceLinks: [link],
    repoKey: null,
    importance: toImportance(decision.importance, 1, 5),
  });
  return "article";
}

function editionContext(articles: DraftArticle[], mutedLabels: string[]): string {
  const sections = SECTIONS.map((s) => `- ${s.slug}: ${s.name}`).join("\n");
  return `Artículos que ya tiene esta edición (número y titular):
${articles.map((a, i) => `[${i}] ${a.title}`).join("\n") || "Ninguno."}

Temas bloqueados por el lector (si el vídeo trata de ellos, "skip"):
${mutedLabels.map((l) => `- ${l}`).join("\n") || "Ninguno."}

Secciones (sectionSlug):
${sections}

Decide una de estas tres opciones:
- El vídeo cuenta la misma historia que un artículo de la lista: {"action":"merge","mergeInto":<número>,"paragraph":"un párrafo con lo que aporta el vídeo"}
- Merece artículo propio: {"action":"article","sectionSlug":"...","title":"...","subtitle":"...","bodyMarkdown":"150 a 400 palabras en Markdown","importance":5}. Usa una sección de noticias si el vídeo es una noticia y "youtube" si no lo es.
- Es publicidad, relleno o no aporta nada: {"action":"skip"}
No inventes datos ni pongas URLs.`;
}

export async function addYouTubeVideos({
  ai,
  primaryLimiter,
  articles: sectionArticles,
  mutedLabels,
  deadlineMs,
}: {
  ai: GoogleGenAI;
  primaryLimiter: GeminiRpmLimiter;
  articles: DraftArticle[];
  mutedLabels: string[];
  deadlineMs: number;
}): Promise<{ articles: DraftArticle[]; seen: SeenVideo[]; summary: string | null }> {
  const articles = [...sectionArticles];
  const seen: SeenVideo[] = [];
  const channels = (await listYouTubeChannels()).filter((c) => c.status === "active");
  if (!channels.length) return { articles, seen, summary: null };
  const skip = (reason: string) => ({ articles, seen, summary: `YouTube: fase omitida (${reason})` });
  if (!process.env.YOUTUBE_API_KEY) return skip("falta YOUTUBE_API_KEY");
  if (deadlineMs - Date.now() < MIN_SEGMENT_WINDOW_MS) return skip("sin tiempo");

  const now = new Date();
  let failedFeeds = 0;
  const feeds = await Promise.all(
    channels.map(async (channel) => {
      try {
        const videos = await fetchChannelVideos(channel.channelId);
        return videos.map((v) => ({ ...v, channelName: channel.name }));
      } catch (err) {
        failedFeeds += 1;
        console.warn(err instanceof Error ? err.message : err);
        return [];
      }
    })
  );
  const recent: Video[] = feeds.flat().filter((v) => isCandidate(v, now.getTime()));
  const known = await listSeenVideoIds(recent.map((v) => v.videoId));
  // Oldest first, so a deferred video does not age out of the window.
  let videos = recent
    .filter((v) => !known.has(v.videoId))
    .sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));

  let durations: Map<string, number>;
  try {
    durations = await fetchVideoDurations(videos.map((v) => v.videoId));
  } catch (err) {
    return skip(err instanceof Error ? err.message : String(err));
  }
  videos = videos.filter((v) => durations.has(v.videoId));

  const videoLimiter = VIDEO_MODEL === PRIMARY_MODEL ? primaryLimiter : new GeminiRpmLimiter();
  const models = new Set<string>();
  const state = { deadlineHit: false, lastStatus: undefined as number | undefined, promptTokens: 0 };
  let calls = 0;
  const fallback: Array<{ video: Video; secondsProcessed: number }> = [];
  let rateLimited = false;

  const record = (video: Video, outcome: SeenVideo["outcome"], secondsProcessed: number) =>
    seen.push({ videoId: video.videoId, channelId: video.channelId, outcome, secondsProcessed });

  const ask = <T>(prompt: string, model: string, call: Parameters<typeof generateJsonWithGemini>[7]) => {
    calls += 1;
    models.add(model);
    state.deadlineHit = false;
    state.lastStatus = undefined;
    const limiter = model === PRIMARY_MODEL ? primaryLimiter : videoLimiter;
    // One attempt for video: a retry would wait for a new token window. The text call keeps two.
    const attempts = call?.parts ? 1 : 2;
    return generateJsonWithGemini<T>(ai, limiter, prompt, VIDEO_TIMEOUT_MS, attempts, deadlineMs, state, { ...call, model });
  };

  let usedSeconds = await sumSeenVideoSeconds(lastPacificMidnight(now));
  let stopped = false;
  for (const video of videos) {
    const segments = segmentVideo(durations.get(video.videoId)!);
    const length = segments[segments.length - 1].end;
    if (stopped || usedSeconds + length > DAILY_VIDEO_SECONDS) continue;

    let notes = "";
    let secondsProcessed = 0;
    let outcome: ReturnType<typeof applyVideoDecision> = null;
    for (const [index, segment] of segments.entries()) {
      if (deadlineMs - Date.now() < MIN_SEGMENT_WINDOW_MS) {
        stopped = true;
        break;
      }
      const isLast = index === segments.length - 1;
      const prompt = `Eres redactor de un periódico digital personal en español. Has visto el vídeo "${video.title}" del canal "${video.channelName}"${
        segments.length > 1 ? ` (tramo ${index + 1} de ${segments.length})` : ""
      }.
${notes ? `Notas de los tramos anteriores:\n${notes}\n` : ""}
${
  isLast
    ? `${editionContext(articles, mutedLabels)}\nDevuelve SOLO ese JSON.`
    : 'Todavía no escribas el artículo. Devuelve SOLO JSON: {"notes":"hechos, cifras y conclusiones de este tramo"}'
}`;
      const seconds = segment.end - segment.start;
      const call = {
        parts: [
          {
            fileData: { fileUri: `https://www.youtube.com/watch?v=${video.videoId}` },
            videoMetadata: { startOffset: `${segment.start}s`, endOffset: `${segment.end}s` },
          },
        ],
        config: { mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW },
        estimatedTokens: estimateSegmentTokens(seconds),
        minWindowMs: MIN_SEGMENT_WINDOW_MS,
      };
      let answer = await ask<VideoDecision & { notes?: string }>(prompt, VIDEO_MODEL, call);
      if (!answer && VIDEO_MODEL !== PRIMARY_MODEL && MODEL_ERRORS.includes(state.lastStatus ?? 0)) {
        answer = await ask<VideoDecision & { notes?: string }>(prompt, PRIMARY_MODEL, call);
      }
      if (!answer) {
        rateLimited = state.lastStatus === 429;
        stopped = rateLimited || state.deadlineHit;
        break;
      }
      secondsProcessed += seconds;
      usedSeconds += seconds;
      if (isLast) outcome = applyVideoDecision(articles, video, answer);
      else if (typeof answer.notes === "string") notes = [notes, answer.notes].filter(Boolean).join("\n");
      else break;
    }
    if (outcome) record(video, outcome, secondsProcessed);
    // A video cut before Gemini watched any of it stays unseen.
    else if (secondsProcessed > 0 || !stopped) fallback.push({ video, secondsProcessed });
  }

  // Watched videos first: they are recorded either way, so they get a place in the call.
  fallback.sort((a, b) => Number(b.secondsProcessed > 0) - Number(a.secondsProcessed > 0));
  const batch = rateLimited ? [] : fallback.slice(0, MAX_DESCRIPTION_VIDEOS);
  let byDescription = 0;
  if (batch.length) {
    const list = batch
      .map(
        ({ video }) =>
          `=== videoId: ${video.videoId} ===\nCanal: ${video.channelName}\nTítulo: ${video.title}\nDescripción:\n${video.description.slice(0, 1500)}`
      )
      .join("\n\n");
    const prompt = `Eres redactor de un periódico digital personal en español. No has podido ver estos vídeos: usa solo su título y descripción, y si no dan para escribir algo concreto, "skip".

${editionContext(articles, mutedLabels)}
"mergeInto" solo puede apuntar a un artículo de la lista de arriba, no a otro vídeo de esta respuesta.

Devuelve SOLO JSON: {"videos":[{"videoId":"...","action":"..."}]}, con una entrada por vídeo.

${list}`;
    const answer = await ask<{ videos?: Array<VideoDecision & { videoId?: string }> }>(prompt, PRIMARY_MODEL, {});
    const listed = articles.length;
    for (const { video, secondsProcessed } of batch) {
      let decision = answer?.videos?.find((d) => d?.videoId === video.videoId);
      if (decision?.action === "merge" && Number(decision.mergeInto) >= listed) decision = undefined;
      const outcome = applyVideoDecision(articles, video, decision);
      if (!outcome) continue;
      if (outcome !== "skipped") byDescription += 1;
      record(video, outcome === "skipped" ? "skipped" : "description", secondsProcessed);
    }
  }

  // A watched video is never paid for twice, even without a usable decision.
  for (const { video, secondsProcessed } of fallback) {
    if (secondsProcessed > 0 && !seen.some((s) => s.videoId === video.videoId)) {
      record(video, "skipped", secondsProcessed);
    }
  }

  // Anything not recorded stays unseen and the next edition picks it up.
  const merged = seen.filter((v) => v.outcome === "merged").length;
  const skipped = seen.filter((v) => v.outcome === "skipped").length;
  const summary = `YouTube: ${videos.length} vídeos, ${calls} llamadas (${[...models].join(" + ") || "ninguna"}), ${merged} fusionados, ${skipped} omitidos, ${videos.length - seen.length} aplazados, ${byDescription} por descripción, ${state.promptTokens} tokens${
    failedFeeds ? ` (${failedFeeds} canales sin RSS)` : ""
  }${rateLimited ? " (cortado por un 429)" : ""}`;
  return { articles, seen, summary };
}
import { GoogleGenAI, type GenerateContentConfig, type Part } from "@google/genai";
import { GeminiRpmLimiter } from "./gemini-limiter";

export const PRIMARY_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
// Watches the videos and takes over a drafting batch the primary model could not write.
export const FALLBACK_MODEL = process.env.GEMINI_VIDEO_MODEL || "gemini-3.1-flash-lite";
const OVERLOAD_RETRY_DELAY_MS = 15_000;

export function toImportance(raw: unknown, min: number, fallback: number): number {
  const n = Math.round(Number(raw));
  // 0 also covers null and "": like the old `|| fallback`, they get the fallback.
  return Math.min(10, Math.max(min, Number.isFinite(n) && n !== 0 ? n : fallback));
}

export function countWords(text: string | null | undefined): number {
  if (typeof text !== "string" || !text.trim()) return 0;
  return text
    .replace(/[#*_`>\-\[\]()]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function parseJsonLoose<T>(rawText: string | null | undefined): T | null {
  if (typeof rawText !== "string" || !rawText.trim()) return null;
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export const MIN_GEMINI_WINDOW_MS = 6000;

export async function generateJsonWithGemini<T>(
  ai: GoogleGenAI,
  limiter: GeminiRpmLimiter,
  prompt: string,
  timeoutMs = 26000,
  maxAttempts = 3,
  deadlineMs?: number,
  state?: { deadlineHit: boolean; lastStatus?: number; promptTokens?: number },
  call: { model?: string; parts?: Part[]; config?: GenerateContentConfig; estimatedTokens?: number; minWindowMs?: number; overloadDelayMs?: number } = {}
): Promise<T | null> {
  const model = call.model ?? PRIMARY_MODEL;
  const contents = call.parts ? [{ role: "user", parts: [...call.parts, { text: prompt }] }] : prompt;
  const tokens = call.estimatedTokens ?? Math.ceil(prompt.length / 4);
  const minWindowMs = call.minWindowMs ?? MIN_GEMINI_WINDOW_MS;
  const giveUp = () => {
    if (state) state.deadlineHit = true;
    return null;
  };
  const remainingMs = () => (deadlineMs === undefined ? Infinity : deadlineMs - Date.now());
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      if (remainingMs() < minWindowMs) return giveUp();
      const gotTurn = await limiter.waitTurn(
        deadlineMs === undefined ? undefined : deadlineMs - minWindowMs,
        tokens
      );
      if (!gotTurn) return giveUp();
      const remaining = remainingMs();
      if (remaining < minWindowMs) return giveUp();
      const attemptTimeoutMs = Math.min(timeoutMs, remaining);
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      let response;
      try {
        response = await Promise.race([
          ai.models.generateContent({
            model,
            contents,
            config: {
              ...call.config,
              responseMimeType: "application/json",
              abortSignal: controller.signal,
            },
          }),
          new Promise<never>((_, rej) => {
            timer = setTimeout(() => {
              controller.abort();
              rej(new Error(`Timeout ${attemptTimeoutMs}ms en ${model}`));
            }, attemptTimeoutMs);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
      if (state) state.promptTokens = (state.promptTokens ?? 0) + (response.usageMetadata?.promptTokenCount ?? 0);
      const parsed = parseJsonLoose<T>(response.text ?? "");
      if (parsed) return parsed;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (state) state.lastStatus = (err as { status?: number }).status;
      console.warn(`[Gemini ${model} intento ${attempt + 1}] fallo:`, msg.slice(0, 150));
      if (attempt < maxAttempts - 1) {
        const isOverload = msg.includes("503");
        const isRateOrOverload = isOverload || msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED");
        const delayMs = (isOverload && call.overloadDelayMs) || (isRateOrOverload ? 4500 : 1200);
        if (remainingMs() - delayMs < minWindowMs) return giveUp();
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  return null;
}

export interface DraftingGemini {
  ai: GoogleGenAI;
  limiter: GeminiRpmLimiter;
  fallbackLimiter: GeminiRpmLimiter;
  lostBatches: number;
  rescuedBatches: number;
  /** Added to every drafting prompt. */
  extraInstructions?: string;
}

/**
 * Drafts one batch of articles in at most `maxAttempts` calls: all but the last go to PRIMARY_MODEL
 * and the last one to FALLBACK_MODEL. An empty `articles` list is a valid answer.
 */
export async function draftArticlesWithGemini<T>(
  gemini: DraftingGemini,
  basePrompt: string,
  timeoutMs: number,
  maxAttempts: number,
  deadlineMs: number | undefined,
  state: { deadlineHit: boolean }
): Promise<{ articles: T[]; withExtraInstructions: boolean } | null> {
  type Draft = { articles: T[] };
  const { ai, limiter, fallbackLimiter, extraInstructions } = gemini;
  const prompt = extraInstructions
    ? `${basePrompt}\n\n${extraInstructions}\n\nLo anterior no cambia el formato: devuelve SOLO el JSON válido descrito arriba.`
    : basePrompt;
  const first = await generateJsonWithGemini<Draft>(ai, limiter, prompt, timeoutMs, maxAttempts - 1, deadlineMs, state, {
    overloadDelayMs: OVERLOAD_RETRY_DELAY_MS,
  });
  if (Array.isArray(first?.articles)) return { articles: first.articles, withExtraInstructions: Boolean(extraInstructions) };
  // The primary may have given up only because its retry wait did not fit.
  const primaryHitDeadline = state.deadlineHit;
  state.deadlineHit = false;
  // Without the extra instructions, in case they are what broke the first answer
  const second = await generateJsonWithGemini<Draft>(ai, fallbackLimiter, basePrompt, timeoutMs, 1, deadlineMs, state, {
    model: FALLBACK_MODEL,
  });
  if (Array.isArray(second?.articles)) {
    gemini.rescuedBatches += 1;
    return { articles: second.articles, withExtraInstructions: false };
  }
  // Batches cut by the deadline are reported as such, not as Gemini failures.
  state.deadlineHit ||= primaryHitDeadline;
  if (!state.deadlineHit) gemini.lostBatches += 1;
  return null;
}

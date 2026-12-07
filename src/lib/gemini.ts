import { GoogleGenAI, type GenerateContentConfig, type Part } from "@google/genai";
import { GeminiRpmLimiter } from "./gemini-limiter";

export const PRIMARY_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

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
  call: { model?: string; parts?: Part[]; config?: GenerateContentConfig; estimatedTokens?: number; minWindowMs?: number } = {}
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
        const isRateOrOverload =
          msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("503");
        const delayMs = isRateOrOverload ? 4500 : 1200;
        if (remainingMs() - delayMs < minWindowMs) return giveUp();
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  return null;
}
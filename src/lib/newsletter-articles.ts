import type { GoogleGenAI } from "@google/genai";
import { countWords, FALLBACK_MODEL, generateJsonWithGemini, PRIMARY_MODEL, toImportance } from "./gemini";
import type { GeminiRpmLimiter } from "./gemini-limiter";
import { SECTIONS } from "./profile";
import { getNewsletterSlot, listNewsletterSources, listPendingNewsletterEmails } from "./storage";
import type { Article, EditionSlot, NewsletterEmail, NewsletterSource } from "./types";

const NEWSLETTERS_PER_BATCH = 5;
const NEWSLETTER_TIMEOUT_MS = 28_000;
const EMAIL_TEXT_LIMIT = 8_000;

type DraftArticle = Omit<Article, "id" | "editionId" | "publishedAt">;

interface NewsletterDecision {
  index?: number;
  action?: string;
  title?: string;
  subtitle?: string;
  bodyMarkdown?: string;
  importance?: number;
}

interface NewsletterBatchResponse {
  items?: NewsletterDecision[];
}

function isMutedBySource(email: NewsletterEmail, mutedSources: NewsletterSource[]): boolean {
  if (!mutedSources.length) return false;
  const sender = `${email.senderEmail} ${email.senderName}`.toLowerCase();
  return mutedSources.some((src) => {
    const hint = src.senderHint.trim().toLowerCase();
    const name = src.name.trim().toLowerCase();
    return (hint && sender.includes(hint)) || (name && sender.includes(name));
  });
}

function buildBatchPrompt(batch: NewsletterEmail[]): string {
  const entries = batch
    .map((email, index) => {
      const from = email.senderName ? `${email.senderName} <${email.senderEmail}>` : email.senderEmail;
      return [
        `[index ${index}]`,
        `Remitente: ${from}`,
        `Asunto: ${email.subject}`,
        `Fecha: ${email.receivedAt}`,
        `Contenido:\n${email.bodyText.slice(0, EMAIL_TEXT_LIMIT)}`,
      ].join("\n");
    })
    .join("\n\n---\n\n");

  return [
    "Eres el editor de la sección 'Newsletters' de El Diario Personal.",
    "Recibes correos de newsletters y debes decidir para cada uno si aporta contenido informativo real ('article') o si es un aviso puramente promocional, confirmación de suscripción o correo sin sustancia ('skip').",
    "Para cada 'article', redacta en español claro y directo un resumen bien estructurado en Markdown (2–4 párrafos o viñetas con las ideas clave, datos concretos y enlaces útiles si los hay; sin inventar nada fuera del correo).",
    "Devuelve ÚNICAMENTE un JSON válido con esta forma:",
    '{ "items": [{ "index": 0, "action": "article" | "skip", "title": "...", "subtitle": "...", "bodyMarkdown": "...", "importance": 1-10 }] }',
    "",
    entries,
  ].join("\n");
}

export async function addNewsletterArticles(params: {
  journalId: string;
  ai: GoogleGenAI;
  primaryLimiter: GeminiRpmLimiter;
  fallbackLimiter: GeminiRpmLimiter;
  slot: EditionSlot;
  articles: DraftArticle[];
  deadlineMs?: number;
}): Promise<{
  articles: DraftArticle[];
  processedUpdates: Array<{ id: string; outcome: "article" | "skipped" }>;
  summary: string | null;
}> {
  const { journalId } = params;
  const configuredSlot = await getNewsletterSlot(journalId);
  if (params.slot !== configuredSlot) {
    return { articles: params.articles, processedUpdates: [], summary: null };
  }

  const [pending, sources] = await Promise.all([
    listPendingNewsletterEmails(journalId, 72),
    listNewsletterSources(journalId),
  ]);
  if (!pending.length) {
    return { articles: params.articles, processedUpdates: [], summary: null };
  }

  const mutedSources = sources.filter((s) => s.status === "muted");
  const activeEmails: NewsletterEmail[] = [];
  const processedUpdates: Array<{ id: string; outcome: "article" | "skipped" }> = [];

  for (const email of pending) {
    if (isMutedBySource(email, mutedSources)) {
      processedUpdates.push({ id: email.id, outcome: "skipped" });
    } else {
      activeEmails.push(email);
    }
  }

  const section = SECTIONS.find((s) => s.source === "newsletter")!;
  const out = [...params.articles];
  let created = 0;
  let skipped = processedUpdates.length;

  for (let i = 0; i < activeEmails.length; i += NEWSLETTERS_PER_BATCH) {
    const batch = activeEmails.slice(i, i + NEWSLETTERS_PER_BATCH);
    const prompt = buildBatchPrompt(batch);
    const state = { deadlineHit: false };

    let res = await generateJsonWithGemini<NewsletterBatchResponse>(
      params.ai,
      params.primaryLimiter,
      prompt,
      NEWSLETTER_TIMEOUT_MS,
      2,
      params.deadlineMs,
      state,
      { model: PRIMARY_MODEL }
    );
    if (!res && !state.deadlineHit) {
      res = await generateJsonWithGemini<NewsletterBatchResponse>(
        params.ai,
        params.fallbackLimiter,
        prompt,
        NEWSLETTER_TIMEOUT_MS,
        1,
        params.deadlineMs,
        state,
        { model: FALLBACK_MODEL }
      );
    }
    if (!res || !Array.isArray(res.items)) {
      if (state.deadlineHit) break;
      continue;
    }

    const byIndex = new Map<number, NewsletterDecision>();
    for (const item of res.items) {
      if (typeof item.index === "number") byIndex.set(item.index, item);
    }

    for (let idx = 0; idx < batch.length; idx++) {
      const email = batch[idx];
      const decision = byIndex.get(idx);
      if (!decision || decision.action === "skip") {
        processedUpdates.push({ id: email.id, outcome: "skipped" });
        skipped += 1;
        continue;
      }
      const title = typeof decision.title === "string" ? decision.title.trim() : "";
      const bodyMarkdown = typeof decision.bodyMarkdown === "string" ? decision.bodyMarkdown.trim() : "";
      if (decision.action !== "article" || !title || !bodyMarkdown) {
        processedUpdates.push({ id: email.id, outcome: "skipped" });
        skipped += 1;
        continue;
      }

      const senderLabel = email.senderName ? `${email.senderName} (${email.senderEmail})` : email.senderEmail;
      out.push({
        sectionSlug: section.slug,
        sectionName: section.name,
        title,
        subtitle: typeof decision.subtitle === "string" ? decision.subtitle.trim() : "",
        bodyMarkdown,
        wordCount: countWords(bodyMarkdown),
        verificationStatus: "official",
        verificationNote: `Newsletter recibida por correo de ${senderLabel}.`,
        coverImageUrl: "",
        inlineImages: [],
        youtubeVideos: [],
        sourceLinks: email.webUrl
          ? [{ title: email.subject, url: email.webUrl, isOfficial: true }]
          : [],
        repoKey: null,
        importance: toImportance(decision.importance, 1, 5),
      });
      processedUpdates.push({ id: email.id, outcome: "article" });
      created += 1;
    }
  }

  return {
    articles: out,
    processedUpdates,
    summary: `Newsletters: ${created} artículo(s), ${skipped} omitida(s)`,
  };
}

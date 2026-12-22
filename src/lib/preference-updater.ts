import { GoogleGenAI } from "@google/genai";
import { GeminiRpmLimiter } from "./gemini-limiter";
import { SECTIONS } from "./profile";
import { addFeedbackLog, getTopicPreferences, upsertTopicPreference } from "./storage";

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const GEMINI_TIMEOUT_MS = 10000;
const MAX_LABEL_LENGTH = 80;
const MAX_FALLBACK_TOPIC_LENGTH = 60;
const ACTIONS = ["activate", "mute"] as const;
const PRIORITIES = ["must_track", "high", "normal", "low"] as const;
const MUTE_PHRASES = /no me interesa(?:n)?|deja(?:r)? de|quita(?:r)?|silencia(?:r)?|(?:me )?aburre(?:n)?/gi;
const ACTIVATE_PHRASES = /a[ñn]ade|a[ñn]adir|agrega(?:r)?|sigue|seguir|quiero (?:m[aá]s )?(?:noticias )?(?:de|sobre)?|me interesa(?:n)?|m[aá]s (?:de|sobre)/gi;

// The YouTube section follows the channel list, not topics.
const TOPIC_SECTIONS = SECTIONS.filter((s) => !s.source);

// Preference edits are rare and interactive: they share one limiter per server process.
const limiter = new GeminiRpmLimiter(11, 62000);

type FeedbackChange = {
  label: string;
  sectionSlug: string;
  action: (typeof ACTIONS)[number];
  priority: (typeof PRIORITIES)[number];
  note: string;
};

interface ParsedFeedbackAction {
  replyMessage: string;
  changes: unknown[];
}

function validateChange(raw: unknown): FeedbackChange | null {
  if (!raw || typeof raw !== "object") return null;
  const ch = raw as Record<string, unknown>;
  const label = typeof ch.label === "string" ? ch.label.trim() : "";
  if (!label || label.length > MAX_LABEL_LENGTH) return null;
  const action = ACTIONS.find((a) => a === ch.action);
  if (!action) return null;
  const priority = PRIORITIES.find((p) => p === ch.priority) ?? (action === "mute" ? "low" : "normal");
  return {
    label,
    sectionSlug: typeof ch.sectionSlug === "string" ? ch.sectionSlug : "",
    action,
    priority,
    note: typeof ch.note === "string" ? ch.note : "",
  };
}

export async function applyUserPreferenceInstruction(
  journalId: string,
  userMessage: string
): Promise<{
  replyMessage: string;
  appliedChanges: string[];
}> {
  const existing = await getTopicPreferences(journalId);
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const sectionList = TOPIC_SECTIONS.map((s) => `${s.slug}: ${s.name}`).join("\n");
      const currentTopics = existing
        .map((t) => `- ${t.label} [${t.sectionSlug}] (${t.status})`)
        .join("\n");

      const prompt = `El usuario de este periódico digital personalizado ha escrito una instrucción para ajustar sus gustos:
"${userMessage}"

Secciones válidas (usa exactamente estos sectionSlug):
${sectionList}

Temas actuales:
${currentTopics}

Devuelve SOLO JSON válido con esta estructura:
{
  "replyMessage": "Confirmación cercana en español",
  "changes": [
    {
      "label": "Nombre corto del tema",
      "sectionSlug": "slug_valido",
      "action": "activate" | "mute",
      "priority": "must_track" | "high" | "normal" | "low",
      "note": "motivo"
    }
  ]
}

Si coincide con un tema existente, reutiliza exactamente su label para actualizarlo. Si es un tema nuevo, crea un label claro y corto.`;

      const gotTurn = await limiter.waitTurn(Date.now() + GEMINI_TIMEOUT_MS);
      if (!gotTurn) throw new Error("RATE_LIMITED");

      const response = await Promise.race([
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: { responseMimeType: "application/json" },
        }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("TIMEOUT")), GEMINI_TIMEOUT_MS)),
      ]);

      const parsed = JSON.parse(response.text ?? "{}") as ParsedFeedbackAction;
      const changes = Array.isArray(parsed.changes)
        ? parsed.changes.map(validateChange).filter((c): c is FeedbackChange => c !== null)
        : [];
      if (changes.length > 0) {
        const applied: string[] = [];
        for (const ch of changes) {
          const validSection = TOPIC_SECTIONS.some((s) => s.slug === ch.sectionSlug)
            ? ch.sectionSlug
            : "ia-moviles";
          await upsertTopicPreference(journalId, {
            label: ch.label,
            sectionSlug: validSection,
            status: ch.action === "mute" ? "muted" : "active",
            priority: ch.priority,
            note: ch.note || userMessage,
          });
          applied.push(
            `${ch.action === "mute" ? "Silenciado" : "Activado"}: ${ch.label}`
          );
        }
        await addFeedbackLog(journalId, userMessage, applied);
        return {
          replyMessage: parsed.replyMessage || "Preferencias actualizadas para las próximas ediciones.",
          appliedChanges: applied,
        };
      }
    } catch (err) {
      console.warn("Preference AI parser fallback:", err);
    }
  }

  const isMute = new RegExp(MUTE_PHRASES.source, "i").test(userMessage);
  const label = userMessage
    .replace(MUTE_PHRASES, " ")
    .replace(ACTIVATE_PHRASES, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.,;:!?¡¿"'-]+|[\s.,;:!?¡¿"'-]+$/g, "")
    .replace(/^(?:el|la|los|las) /i, "");

  if (!label || label.length > MAX_FALLBACK_TOPIC_LENGTH) {
    return {
      replyMessage:
        "No he entendido la instrucción. Prueba con una frase corta que nombre el tema, por ejemplo \"no me interesa Intel\" o \"añade Fórmula 1\".",
      appliedChanges: [],
    };
  }

  await upsertTopicPreference(journalId, {
    label,
    sectionSlug: "ia-moviles",
    status: isMute ? "muted" : "active",
    priority: isMute ? "low" : "high",
    note: userMessage,
  });

  const summary = `${isMute ? "Silenciado" : "Añadido"}: ${label}`;
  await addFeedbackLog(journalId, userMessage, [summary]);
  return {
    replyMessage: `¡Anotado! ${summary}. Se aplicará desde la siguiente edición.`,
    appliedChanges: [summary],
  };
}
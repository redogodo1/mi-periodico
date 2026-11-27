import { GoogleGenAI } from "@google/genai";
import { SECTIONS } from "./profile";
import { addFeedbackLog, getTopicPreferences, upsertTopicPreference } from "./storage";

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

interface ParsedFeedbackAction {
  replyMessage: string;
  changes: Array<{
    label: string;
    sectionSlug: string;
    action: "activate" | "mute";
    priority: "must_track" | "high" | "normal" | "low";
    note: string;
  }>;
}

export async function applyUserPreferenceInstruction(userMessage: string): Promise<{
  replyMessage: string;
  appliedChanges: string[];
}> {
  const existing = await getTopicPreferences();
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const sectionList = SECTIONS.map((s) => `${s.slug}: ${s.name}`).join("\n");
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

      const response = await Promise.race([
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: { responseMimeType: "application/json" },
        }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("TIMEOUT")), 10000)),
      ]);

      const parsed = JSON.parse(response.text ?? "{}") as ParsedFeedbackAction;
      if (Array.isArray(parsed.changes) && parsed.changes.length > 0) {
        const applied: string[] = [];
        for (const ch of parsed.changes) {
          const validSection = SECTIONS.some((s) => s.slug === ch.sectionSlug)
            ? ch.sectionSlug
            : "ia-moviles";
          await upsertTopicPreference({
            label: ch.label,
            sectionSlug: validSection,
            status: ch.action === "mute" ? "muted" : "active",
            priority: ch.priority || "normal",
            note: ch.note || userMessage,
          });
          applied.push(
            `${ch.action === "mute" ? "Silenciado" : "Activado"}: ${ch.label}`
          );
        }
        await addFeedbackLog(userMessage, applied);
        return {
          replyMessage: parsed.replyMessage || "Preferencias actualizadas para las próximas ediciones.",
          appliedChanges: applied,
        };
      }
    } catch (err) {
      console.warn("Preference AI parser fallback:", err);
    }
  }

  const lower = userMessage.toLowerCase();
  const isMute =
    lower.includes("no me interesa") ||
    lower.includes("deja de") ||
    lower.includes("dejar de") ||
    lower.includes("quita") ||
    lower.includes("silencia") ||
    lower.includes("aburre");

  const label = userMessage.trim().slice(0, 80);
  await upsertTopicPreference({
    label,
    sectionSlug: "ia-moviles",
    status: isMute ? "muted" : "active",
    priority: isMute ? "low" : "high",
    note: userMessage,
  });

  const summary = `${isMute ? "Silenciado" : "Añadido"}: ${label}`;
  await addFeedbackLog(userMessage, [summary]);
  return {
    replyMessage: `¡Anotado! ${summary}. Se aplicará desde la siguiente edición.`,
    appliedChanges: [summary],
  };
}

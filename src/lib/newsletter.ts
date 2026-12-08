import crypto from "node:crypto";
import { decodeHtmlEntities } from "./html-entities";

const MAX_BODY_CHARS = 24_000;

/**
 * Converts HTML email bodies into readable plain text by stripping scripts,
 * styles, and tags while preserving paragraph breaks.
 */
export function htmlToPlainText(html: string): string {
  const withoutBlocks = html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<head[\s\S]*?<\/head>/gi, " ")
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n");
  const stripped = withoutBlocks.replace(/<[^>]+>/g, " ");
  return decodeHtmlEntities(stripped)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function normalizeNewsletterBody(text?: string, html?: string): string {
  const raw = text?.trim() ? text.trim() : html ? htmlToPlainText(html) : "";
  return raw.slice(0, MAX_BODY_CHARS).trim();
}

export function safeHttpUrl(raw?: string): string {
  if (!raw) return "";
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
}

export function buildNewsletterDedupeKey(input: {
  messageId?: string;
  senderEmail: string;
  subject: string;
  bodyText: string;
}): string {
  const cleanId = input.messageId?.trim();
  if (cleanId) {
    return `mid:${crypto.createHash("sha256").update(cleanId).digest("hex")}`;
  }
  const fingerprint = `${input.senderEmail.toLowerCase()}\n${input.subject}\n${input.bodyText.slice(0, 500)}`;
  return `hash:${crypto.createHash("sha256").update(fingerprint).digest("hex")}`;
}

import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildNewsletterDedupeKey, normalizeNewsletterBody, safeHttpUrl } from "@/lib/newsletter";
import { FIRST_JOURNAL_ID } from "@/lib/journal";
import { enqueueNewsletterEmail } from "@/lib/storage";

const InboundSchema = z.object({
  messageId: z.string().max(500).optional(),
  fromEmail: z.string().min(3).max(320),
  fromName: z.string().max(200).optional(),
  subject: z.string().min(1).max(500),
  text: z.string().max(250_000).optional(),
  html: z.string().max(500_000).optional(),
  webUrl: z.string().max(2000).optional(),
  receivedAt: z.string().datetime().optional(),
});

function isAuthorized(req: NextRequest, secret: string): boolean {
  const header = req.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return false;
  const token = header.slice("Bearer ".length);
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  const secret = process.env.NEWSLETTER_WEBHOOK_SECRET?.trim();
  if (!secret) {
    console.error("Newsletter webhook: NEWSLETTER_WEBHOOK_SECRET is not set, every email is rejected.");
    return NextResponse.json({ error: "Falta NEWSLETTER_WEBHOOK_SECRET en el servidor" }, { status: 503 });
  }
  if (!isAuthorized(req, secret)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const json = await req.json().catch(() => null);
  const parsed = InboundSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
  }

  const { messageId, fromEmail, fromName, subject, text, html, webUrl, receivedAt } = parsed.data;
  const bodyText = normalizeNewsletterBody(text, html);
  if (!bodyText) {
    return NextResponse.json({ error: "El correo no contiene texto" }, { status: 400 });
  }

  const senderEmail = fromEmail.trim().toLowerCase();
  const dedupeKey = buildNewsletterDedupeKey({
    messageId,
    senderEmail,
    subject: subject.trim(),
    bodyText,
  });

  const inserted = await enqueueNewsletterEmail(FIRST_JOURNAL_ID, {
    dedupeKey,
    senderEmail,
    senderName: (fromName ?? "").trim(),
    subject: subject.trim(),
    bodyText,
    webUrl: safeHttpUrl(webUrl),
    receivedAt,
  });

  return NextResponse.json({ ok: true, duplicate: !inserted });
}

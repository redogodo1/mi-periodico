import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionJournalId } from "@/lib/auth";
import {
  addNewsletterSource,
  getNewsletterSlot,
  listNewsletterSources,
  listRecentNewsletterEmails,
  removeNewsletterSource,
  setNewsletterSlot,
  setNewsletterSourceStatus,
} from "@/lib/storage";

const unauthorized = () => NextResponse.json({ error: "No autorizado" }, { status: 401 });
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

async function payload(journalId: string) {
  const [sources, slot, emails] = await Promise.all([
    listNewsletterSources(journalId),
    getNewsletterSlot(journalId),
    listRecentNewsletterEmails(journalId, 10),
  ]);
  const pendingCount = emails.filter((e) => e.processedAt === null).length;
  return NextResponse.json({
    sources,
    slot,
    pendingCount,
    recentEmails: emails.map((e) => ({
      id: e.id,
      senderName: e.senderName || e.senderEmail,
      subject: e.subject,
      receivedAt: e.receivedAt,
      processedAt: e.processedAt,
      outcome: e.outcome,
    })),
  });
}

const PostSchema = z.object({
  name: z.string().trim().min(1).max(120),
  senderHint: z.string().trim().max(160).optional(),
});

const PatchSchema = z.union([
  z.object({ slot: z.enum(["morning", "evening"]) }),
  z.object({ id: z.string().min(1).max(80), status: z.enum(["active", "muted"]) }),
]);

const DeleteSchema = z.object({
  id: z.string().min(1).max(80),
});

export async function GET() {
  const journalId = await getSessionJournalId();
  if (!journalId) return unauthorized();
  return payload(journalId);
}

export async function POST(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) return unauthorized();
  const parsed = PostSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Escribe el nombre de la newsletter.", 400);
  const added = await addNewsletterSource(journalId, parsed.data);
  if (!added) return fail("Ya sigues esa newsletter.", 409);
  return payload(journalId);
}

export async function PATCH(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) return unauthorized();
  const parsed = PatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Datos inválidos", 400);
  if ("slot" in parsed.data) {
    await setNewsletterSlot(journalId, parsed.data.slot);
  } else {
    await setNewsletterSourceStatus(journalId, parsed.data.id, parsed.data.status);
  }
  return payload(journalId);
}

export async function DELETE(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) return unauthorized();
  const parsed = DeleteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Datos inválidos", 400);
  await removeNewsletterSource(journalId, parsed.data.id);
  return payload(journalId);
}

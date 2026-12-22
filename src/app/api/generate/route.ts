import { NextRequest, NextResponse } from "next/server";
import { getSessionJournalId } from "@/lib/auth";
import { generateFullEdition } from "@/lib/news-generator";
import { FIRST_JOURNAL_ID } from "@/lib/journal";
import { EditionSlotTakenError, listEditions } from "@/lib/storage";
import type { EditionSlot } from "@/lib/types";

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  const isCronAuthorized =
    Boolean(cronSecret) && authHeader === `Bearer ${cronSecret}`;

  // A bearer call carries no session, so it refreshes the first journal
  const journalId = isCronAuthorized ? FIRST_JOURNAL_ID : await getSessionJournalId();
  if (!journalId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { slot?: EditionSlot };
  const slot: EditionSlot =
    body.slot === "morning" || body.slot === "evening" ? body.slot : "manual";

  // Deduplicate automatic catch-up / scheduled slots ("morning" | "evening") server-side
  // so stale browser tabs or overlapping triggers never create duplicate editions.
  if (slot === "morning" || slot === "evening") {
    const todaySpain = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Madrid",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const recent = await listEditions(journalId, 8);
    const existing = recent.find(
      (e) => e.editionDate === todaySpain && e.slot === slot
    );
    if (existing) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        edition: existing,
        reason: `Ya existe edición "${slot}" para ${todaySpain}`,
      });
    }
  }

  try {
    const result = await generateFullEdition(journalId, slot, { webDeadline: true, source: "web_manual" });
    return NextResponse.json({
      ok: true,
      edition: result.edition,
      articlesCount: result.articles.length,
      stats: result.stats,
    });
  } catch (err) {
    if (err instanceof EditionSlotTakenError) {
      const edition = (await listEditions(journalId, 8)).find(
        (e) => e.editionDate === err.editionDate && e.slot === err.slot
      );
      return NextResponse.json({
        ok: true,
        skipped: true,
        edition,
        reason: `Ya existe edición "${err.slot}" para ${err.editionDate}`,
      });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error generando edición" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { isSessionAuthenticated } from "@/lib/auth";
import { generateFullEdition } from "@/lib/news-generator";
import type { EditionSlot } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  const isCronAuthorized =
    Boolean(cronSecret) && authHeader === `Bearer ${cronSecret}`;

  if (!isCronAuthorized && !(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { slot?: EditionSlot };
  const slot: EditionSlot =
    body.slot === "morning" || body.slot === "evening" ? body.slot : "manual";

  try {
    const result = await generateFullEdition(slot, { isQuickManual: true, source: "web_manual" });
    return NextResponse.json({
      ok: true,
      edition: result.edition,
      articlesCount: result.articles.length,
      stats: result.stats,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error generando edición" },
      { status: 500 }
    );
  }
}

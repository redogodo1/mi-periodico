import { NextRequest, NextResponse } from "next/server";
import { FIRST_JOURNAL_ID } from "@/lib/journal";
import { listEditions } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret || req.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const slot = req.nextUrl.searchParams.get("slot");
  if (slot !== "morning" && slot !== "evening") {
    return NextResponse.json({ error: "slot debe ser morning o evening" }, { status: 400 });
  }

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  try {
    const recent = await listEditions(FIRST_JOURNAL_ID, 8);
    const exists = recent.some((e) => e.editionDate === today && e.slot === slot);
    return NextResponse.json(
      { ok: exists, slot, editionDate: today },
      { status: exists ? 200 : 503 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error leyendo ediciones" },
      { status: 500 }
    );
  }
}

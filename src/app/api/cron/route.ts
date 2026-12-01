import { NextRequest, NextResponse } from "next/server";
import { isSessionAuthenticated } from "@/lib/auth";
import { generateFullEdition } from "@/lib/news-generator";
import { listEditions } from "@/lib/storage";
import type { EditionSlot } from "@/lib/types";

export const maxDuration = 60;

async function handleCron(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get("authorization");
  const querySecret = req.nextUrl.searchParams.get("secret")?.trim();
  const isSecretOk =
    Boolean(cronSecret) &&
    (authHeader === `Bearer ${cronSecret}` || querySecret === cronSecret);

  if (!isSecretOk && !(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const spainParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());

  const getPart = (t: string) => spainParts.find((p) => p.type === t)?.value ?? "00";
  const spainDate = `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
  const spainHour = Number(getPart("hour"));

  const slotParam = req.nextUrl.searchParams.get("slot");
  let slot: EditionSlot =
    slotParam === "morning" || slotParam === "evening" || slotParam === "manual"
      ? slotParam
      : spainHour >= 18 || spainHour < 6
      ? "evening"
      : "morning";

  const force = req.nextUrl.searchParams.get("force") === "1";

  if (!force && (slot === "morning" || slot === "evening")) {
    const recent = await listEditions(8);
    const alreadyExists = recent.some(
      (e) => e.editionDate === spainDate && e.slot === slot
    );
    if (alreadyExists) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: `Ya existe edición "${slot}" para ${spainDate}`,
      });
    }
  }

  try {
    const result = await generateFullEdition(slot, {
      isQuickManual: true,
      source: "web_manual",
    });
    return NextResponse.json({
      ok: true,
      skipped: false,
      edition: result.edition,
      articlesCount: result.articles.length,
      stats: result.stats,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error ejecutando cron" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleCron(req);
}

export async function POST(req: NextRequest) {
  return handleCron(req);
}

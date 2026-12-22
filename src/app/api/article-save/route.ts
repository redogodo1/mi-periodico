import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionJournalId } from "@/lib/auth";
import { getSavedArticleIds, setArticleSaved } from "@/lib/storage";

const MAX_IDS = 100;

const saveSchema = z.object({
  articleId: z.string().min(1).max(100),
  saved: z.boolean(),
});

export async function GET(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const ids = (req.nextUrl.searchParams.get("ids") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (ids.length > MAX_IDS) {
    return NextResponse.json({ error: `Máximo ${MAX_IDS} artículos.` }, { status: 400 });
  }
  return NextResponse.json({ saved: await getSavedArticleIds(journalId, ids) });
}

export async function POST(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const parsed = saveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Faltan datos del artículo." }, { status: 400 });
  }
  await setArticleSaved(journalId, parsed.data.articleId, parsed.data.saved);
  return NextResponse.json({ ok: true });
}

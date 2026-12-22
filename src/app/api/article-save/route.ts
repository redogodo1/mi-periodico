import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSessionAuthenticated } from "@/lib/auth";
import { FIRST_JOURNAL_ID } from "@/lib/journal";
import { getSavedArticleIds, setArticleSaved } from "@/lib/storage";

const MAX_IDS = 100;

const saveSchema = z.object({
  articleId: z.string().min(1).max(100),
  saved: z.boolean(),
});

export async function GET(req: NextRequest) {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const ids = (req.nextUrl.searchParams.get("ids") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (ids.length > MAX_IDS) {
    return NextResponse.json({ error: `Máximo ${MAX_IDS} artículos.` }, { status: 400 });
  }
  return NextResponse.json({ saved: await getSavedArticleIds(FIRST_JOURNAL_ID, ids) });
}

export async function POST(req: NextRequest) {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const parsed = saveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Faltan datos del artículo." }, { status: 400 });
  }
  await setArticleSaved(FIRST_JOURNAL_ID, parsed.data.articleId, parsed.data.saved);
  return NextResponse.json({ ok: true });
}

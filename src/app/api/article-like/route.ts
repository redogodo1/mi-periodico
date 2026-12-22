import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionJournalId } from "@/lib/auth";
import { getLikedArticleIds, setArticleLike } from "@/lib/storage";

const MAX_IDS = 100;

const likeSchema = z.object({
  articleId: z.string().min(1).max(100),
  sectionSlug: z.string().min(1).max(100),
  articleTitle: z.string().default("").transform((s) => s.slice(0, 220)),
  liked: z.boolean(),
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
  return NextResponse.json({ liked: await getLikedArticleIds(journalId, ids) });
}

export async function POST(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const parsed = likeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Faltan datos del artículo." }, { status: 400 });
  }
  await setArticleLike(journalId, parsed.data);
  return NextResponse.json({ ok: true });
}

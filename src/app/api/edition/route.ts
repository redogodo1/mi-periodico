import { NextRequest, NextResponse } from "next/server";
import { getSessionJournalId } from "@/lib/auth";
import { getEditionWithArticles, listEditions } from "@/lib/storage";

export async function GET(req: NextRequest) {
  const journalId = await getSessionJournalId();
  if (!journalId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const editionId = req.nextUrl.searchParams.get("editionId") || undefined;
  const [editions, current] = await Promise.all([
    listEditions(journalId, 14),
    getEditionWithArticles(journalId, editionId),
  ]);
  return NextResponse.json({
    editions,
    edition: current.edition,
    articles: current.articles,
  });
}

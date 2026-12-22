import { NextResponse } from "next/server";
import { getSessionJournalId } from "@/lib/auth";
import { listSavedArticleIds, listSearchableArticles } from "@/lib/storage";

/** Everything the browser needs to search: all stored articles and the saved ids. */
export async function GET() {
  const journalId = await getSessionJournalId();
  if (!journalId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const [articles, savedIds] = await Promise.all([listSearchableArticles(journalId), listSavedArticleIds(journalId)]);
  return NextResponse.json({ articles, savedIds }, { headers: { "Cache-Control": "no-store" } });
}

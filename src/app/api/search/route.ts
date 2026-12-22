import { NextResponse } from "next/server";
import { isSessionAuthenticated } from "@/lib/auth";
import { FIRST_JOURNAL_ID } from "@/lib/journal";
import { listSavedArticleIds, listSearchableArticles } from "@/lib/storage";

/** Everything the browser needs to search: all stored articles and the saved ids. */
export async function GET() {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const [articles, savedIds] = await Promise.all([listSearchableArticles(FIRST_JOURNAL_ID), listSavedArticleIds(FIRST_JOURNAL_ID)]);
  return NextResponse.json({ articles, savedIds }, { headers: { "Cache-Control": "no-store" } });
}

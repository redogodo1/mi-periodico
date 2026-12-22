import { NextRequest, NextResponse } from "next/server";
import { isSessionAuthenticated } from "@/lib/auth";
import { FIRST_JOURNAL_ID } from "@/lib/journal";
import { getEditionWithArticles, listEditions } from "@/lib/storage";

export async function GET(req: NextRequest) {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const editionId = req.nextUrl.searchParams.get("editionId") || undefined;
  const [editions, current] = await Promise.all([
    listEditions(FIRST_JOURNAL_ID, 14),
    getEditionWithArticles(FIRST_JOURNAL_ID, editionId),
  ]);
  return NextResponse.json({
    editions,
    edition: current.edition,
    articles: current.articles,
  });
}

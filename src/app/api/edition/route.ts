import { NextRequest, NextResponse } from "next/server";
import { isSessionAuthenticated } from "@/lib/auth";
import { getEditionWithArticles, listEditions } from "@/lib/storage";

export async function GET(req: NextRequest) {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const editionId = req.nextUrl.searchParams.get("editionId") || undefined;
  const [editions, current] = await Promise.all([
    listEditions(14),
    getEditionWithArticles(editionId),
  ]);
  return NextResponse.json({
    editions,
    edition: current.edition,
    articles: current.articles,
  });
}

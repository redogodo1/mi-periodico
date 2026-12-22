import { NextRequest, NextResponse } from "next/server";
import { isSessionAuthenticated } from "@/lib/auth";
import { buildEditorialLearningProfile } from "@/lib/learning";
import { FIRST_JOURNAL_ID } from "@/lib/journal";
import {
  getArticleFeedbackByArticleId,
  countRecentArticlesBySection,
  listArticleFeedback,
  listRecentLikes,
  saveArticleFeedback,
} from "@/lib/storage";

function clampScore(v: unknown, fallback = 3): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(5, Math.max(1, Math.round(n)));
}

export async function GET(req: NextRequest) {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const articleId = req.nextUrl.searchParams.get("articleId");
  if (articleId) {
    const existing = await getArticleFeedbackByArticleId(FIRST_JOURNAL_ID, articleId);
    return NextResponse.json({ feedback: existing });
  }

  const [feedbacks, likes, articleCounts] = await Promise.all([
    listArticleFeedback(FIRST_JOURNAL_ID, 80),
    listRecentLikes(FIRST_JOURNAL_ID),
    countRecentArticlesBySection(FIRST_JOURNAL_ID),
  ]);
  const profile = buildEditorialLearningProfile(feedbacks, likes, articleCounts);
  return NextResponse.json({ feedbacks, profile });
}

export async function POST(req: NextRequest) {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as {
    articleId?: string;
    sectionSlug?: string;
    sectionName?: string;
    articleTitle?: string;
    interestScore?: number;
    likedScore?: number;
    depthScore?: number;
    noveltyScore?: number;
    comment?: string;
  };

  if (!body.articleId || !body.sectionSlug) {
    return NextResponse.json({ error: "Faltan datos del artículo." }, { status: 400 });
  }

  const saved = await saveArticleFeedback(FIRST_JOURNAL_ID, {
    articleId: String(body.articleId),
    sectionSlug: String(body.sectionSlug),
    sectionName: String(body.sectionName ?? body.sectionSlug),
    articleTitle: String(body.articleTitle ?? "").slice(0, 220),
    interestScore: clampScore(body.interestScore, 3),
    likedScore: clampScore(body.likedScore, 3),
    depthScore: clampScore(body.depthScore, 3),
    noveltyScore: clampScore(body.noveltyScore, 3),
    comment: String(body.comment ?? "").trim().slice(0, 400),
  });

  return NextResponse.json({ ok: true, feedback: saved });
}

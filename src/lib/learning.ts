import { SECTIONS } from "./profile";
import type { ArticleSurveyFeedback } from "./types";

export interface ArticleLikeSignal {
  articleId: string;
  sectionSlug: string;
  articleTitle: string;
  createdAt: string;
}

export interface SectionLearningStats {
  sectionSlug: string;
  sectionName: string;
  count: number;
  avgInterest: number;
  avgLiked: number;
  avgDepthRequested: number;
  avgNovelty: number;
  weightMultiplier: number; // 0.55 to 1.45
  promptDirective: string;
  likedTitles: string[];
  avoidTitles: string[];
  comments: string[];
  likeCount: number;
  likeBonus: number;
}

export interface EditorialLearningProfile {
  totalRatings: number;
  globalAvgDepth: number | null;
  globalAvgNovelty: number | null;
  bySection: Record<string, SectionLearningStats>;
  humanSummaryLines: string[];
}

const MIN_RATINGS_FOR_DIRECTIVES = 3;
const MAX_LIKE_BONUS = 0.25;
const LIKE_BONUS_PER_EXTRA_RATE = 0.2;
const MAX_LIKED_TITLES = 4;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Per-section bonus from likes: 0.2 for each 1x the section's like rate (likes / articles
 * published) is above the average rate of all sections, capped at 0.25. Never negative.
 * Example: a section at 2x the average gets +0.2; at 3x, +0.4 capped to +0.25.
 */
function computeLikeBonuses(
  likesBySection: Map<string, ArticleLikeSignal[]>,
  articleCounts: Record<string, number>
): Map<string, number> {
  const bonuses = new Map<string, number>();
  const totalArticles = Object.values(articleCounts).reduce((s, n) => s + n, 0);
  // only sections with articles in the window count, so likes on older articles don't dilute the average
  let totalLikes = 0;
  for (const [slug, likes] of likesBySection.entries()) {
    if ((articleCounts[slug] ?? 0) > 0) totalLikes += likes.length;
  }
  if (totalArticles <= 0 || totalLikes === 0) return bonuses;

  const avgRate = totalLikes / totalArticles;
  for (const [slug, likes] of likesBySection.entries()) {
    const published = articleCounts[slug] ?? 0;
    if (published <= 0) continue;
    const ratio = likes.length / published / avgRate;
    const bonus = Math.min(MAX_LIKE_BONUS, Math.max(0, (ratio - 1) * LIKE_BONUS_PER_EXTRA_RATE));
    bonuses.set(slug, round2(bonus));
  }
  return bonuses;
}

function mergeTitles(primary: string[], extra: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const title of [...primary, ...extra]) {
    const key = title.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(title);
  }
  return out;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function buildEditorialLearningProfile(
  feedbacks: ArticleSurveyFeedback[],
  likes: ArticleLikeSignal[] = [],
  articleCounts: Record<string, number> = {}
): EditorialLearningProfile {
  const useLikes = likes.length >= MIN_RATINGS_FOR_DIRECTIVES;
  if (!feedbacks.length && !useLikes) {
    return {
      totalRatings: 0,
      globalAvgDepth: null,
      globalAvgNovelty: null,
      bySection: {},
      humanSummaryLines: [],
    };
  }

  const globalAvgDepth = feedbacks.length
    ? round1(feedbacks.reduce((s, f) => s + f.depthScore, 0) / feedbacks.length)
    : null;
  const globalAvgNovelty = feedbacks.length
    ? round1(feedbacks.reduce((s, f) => s + f.noveltyScore, 0) / feedbacks.length)
    : null;

  const grouped = new Map<string, ArticleSurveyFeedback[]>();
  for (const fb of feedbacks) {
    const arr = grouped.get(fb.sectionSlug) ?? [];
    arr.push(fb);
    grouped.set(fb.sectionSlug, arr);
  }

  const likesBySection = new Map<string, ArticleLikeSignal[]>();
  if (useLikes) {
    const newestFirst = [...likes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    for (const like of newestFirst) {
      const arr = likesBySection.get(like.sectionSlug) ?? [];
      arr.push(like);
      likesBySection.set(like.sectionSlug, arr);
    }
  }
  const likeBonuses = computeLikeBonuses(likesBySection, articleCounts);
  const sectionNames = new Map(SECTIONS.map((s) => [s.slug, s.name]));

  const bySection: Record<string, SectionLearningStats> = {};
  const humanSummaryLines: string[] = [];

  const slugs = [...new Set([...grouped.keys(), ...likesBySection.keys()])];
  for (const slug of slugs) {
    const items = grouped.get(slug) ?? [];
    const sectionLikes = likesBySection.get(slug) ?? [];
    const likeBonus = likeBonuses.get(slug) ?? 0;
    const likeCount = sectionLikes.length;
    const count = items.length;
    const avgInterest = count ? round1(items.reduce((s, i) => s + i.interestScore, 0) / count) : 0;
    const avgLiked = count ? round1(items.reduce((s, i) => s + i.likedScore, 0) / count) : 0;
    const avgDepthRequested = count ? round1(items.reduce((s, i) => s + i.depthScore, 0) / count) : 0;
    const avgNovelty = count ? round1(items.reduce((s, i) => s + i.noveltyScore, 0) / count) : 0;

    // Weight multiplier scales from 0.55 (disliked) up to 1.45 (loved & novel); likes add up to +0.25
    let surveyMultiplier = 1;
    if (count) {
      const appeal = (avgInterest * 0.5 + avgLiked * 0.5 - 3) / 2; // -1 to +1
      const noveltyAdj = (avgNovelty - 3) * 0.08;
      surveyMultiplier = round1(1 + appeal * 0.35 + noveltyAdj);
    }
    const weightMultiplier = Math.max(0.55, Math.min(1.45, round2(surveyMultiplier + likeBonus)));

    const surveyLikedTitles = items
      .filter((i) => i.interestScore >= 4 && i.likedScore >= 4)
      .slice(0, 4)
      .map((i) => i.articleTitle);
    const likeTitles = sectionLikes.slice(0, MAX_LIKED_TITLES).map((l) => l.articleTitle);
    const likedTitles = mergeTitles(surveyLikedTitles, likeTitles);

    const avoidTitles = items
      .filter((i) => i.likedScore <= 2 || i.noveltyScore <= 2)
      .slice(0, 4)
      .map((i) => i.articleTitle);

    const comments = items
      .map((i) => i.comment.trim())
      .filter(Boolean)
      .slice(0, 5);

    const directives: string[] = [];
    if (count) {
      directives.push(
        `Historial de encuestas del lector en esta sección (${count} valoraciones): interés ${avgInterest}/5, gusto ${avgLiked}/5, petición de tecnicismo/profundidad ${avgDepthRequested}/5, novedad ${avgNovelty}/5.`
      );
    }

    const enoughRatings = count >= MIN_RATINGS_FOR_DIRECTIVES;
    const wantsMoreDepth =
      avgDepthRequested >= 3.6 || ((globalAvgDepth ?? 0) >= 3.8 && avgDepthRequested >= 3.2);

    if (enoughRatings && wantsMoreDepth) {
      directives.push(
        "CALIBRACIÓN CRÍTICA DE PROFUNDIDAD: el lector ya domina los fundamentos y pide MUCHO MÁS tecnicismo y rigor. Prohibido explicar conceptos básicos o quedarse en titulares superficiales; prioriza arquitectura, cifras concretas, latencias, precios, benchmarks y detalles de ingeniería."
      );
    } else if (enoughRatings && avgDepthRequested <= 2.3) {
      directives.push(
        "CALIBRACIÓN: el lector percibió demasiada densidad aquí; mantén precisión factual pero con explicación más limpia y directa."
      );
    }

    if (count && avgNovelty <= 2.8) {
      directives.push(
        "CALIBRACIÓN ANTI-OBVIEDADES: el lector marcó que ya sabía lo publicado. Descarta noticias genéricas, obviedades o refritos; selecciona únicamente avances inéditos, cifras nuevas o ángulos poco obvios."
      );
    }

    if (likedTitles.length > 0) {
      directives.push(`Enfoques que le encantaron (busca temas similares): ${likedTitles.join(" | ")}`);
    }
    if (avoidTitles.length > 0) {
      directives.push(`Artículos que ya sabía o no le gustaron (evita este enfoque): ${avoidTitles.join(" | ")}`);
    }
    if (comments.length > 0) {
      directives.push(`Comentarios directos del lector en encuestas: ${comments.map((c) => `"${c}"`).join(" ; ")}`);
    }

    const sectionName = items[0]?.sectionName || sectionNames.get(slug) || slug;
    bySection[slug] = {
      sectionSlug: slug,
      sectionName,
      count,
      avgInterest,
      avgLiked,
      avgDepthRequested,
      avgNovelty,
      weightMultiplier,
      promptDirective: directives.join("\n"),
      likedTitles,
      avoidTitles,
      comments,
      likeCount,
      likeBonus,
    };

    const noteParts: string[] = [];
    if (count) {
      noteParts.push(`interés ${avgInterest}/5`, `profundidad ${avgDepthRequested}/5`, `novedad ${avgNovelty}/5`);
      if (enoughRatings && avgDepthRequested >= 3.6) noteParts.push("subiendo nivel técnico");
      if (avgNovelty <= 2.8) noteParts.push("filtrando temas ya conocidos");
    }
    if (likeCount) noteParts.push(`${likeCount} me gusta`);
    humanSummaryLines.push(
      count ? `${sectionName} (${count}): ${noteParts.join(" · ")}` : `${sectionName}: ${noteParts.join(" · ")}`
    );
  }

  return {
    totalRatings: feedbacks.length,
    globalAvgDepth,
    globalAvgNovelty,
    bySection,
    humanSummaryLines,
  };
}

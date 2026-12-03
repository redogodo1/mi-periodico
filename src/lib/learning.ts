import type { ArticleSurveyFeedback } from "./types";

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
}

export interface EditorialLearningProfile {
  totalRatings: number;
  globalAvgDepth: number | null;
  globalAvgNovelty: number | null;
  bySection: Record<string, SectionLearningStats>;
  humanSummaryLines: string[];
}

const MIN_RATINGS_FOR_DIRECTIVES = 3;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function buildEditorialLearningProfile(
  feedbacks: ArticleSurveyFeedback[]
): EditorialLearningProfile {
  if (!feedbacks.length) {
    return {
      totalRatings: 0,
      globalAvgDepth: null,
      globalAvgNovelty: null,
      bySection: {},
      humanSummaryLines: [],
    };
  }

  const globalAvgDepth = round1(
    feedbacks.reduce((s, f) => s + f.depthScore, 0) / feedbacks.length
  );
  const globalAvgNovelty = round1(
    feedbacks.reduce((s, f) => s + f.noveltyScore, 0) / feedbacks.length
  );

  const grouped = new Map<string, ArticleSurveyFeedback[]>();
  for (const fb of feedbacks) {
    const arr = grouped.get(fb.sectionSlug) ?? [];
    arr.push(fb);
    grouped.set(fb.sectionSlug, arr);
  }

  const bySection: Record<string, SectionLearningStats> = {};
  const humanSummaryLines: string[] = [];

  for (const [slug, items] of grouped.entries()) {
    const count = items.length;
    const avgInterest = round1(items.reduce((s, i) => s + i.interestScore, 0) / count);
    const avgLiked = round1(items.reduce((s, i) => s + i.likedScore, 0) / count);
    const avgDepthRequested = round1(items.reduce((s, i) => s + i.depthScore, 0) / count);
    const avgNovelty = round1(items.reduce((s, i) => s + i.noveltyScore, 0) / count);

    // Weight multiplier scales from 0.55 (disliked) up to 1.45 (loved & novel)
    const appeal = (avgInterest * 0.5 + avgLiked * 0.5 - 3) / 2; // -1 to +1
    const noveltyAdj = (avgNovelty - 3) * 0.08;
    const weightMultiplier = Math.max(0.55, Math.min(1.45, round1(1 + appeal * 0.35 + noveltyAdj)));

    const likedTitles = items
      .filter((i) => i.interestScore >= 4 && i.likedScore >= 4)
      .slice(0, 4)
      .map((i) => i.articleTitle);

    const avoidTitles = items
      .filter((i) => i.likedScore <= 2 || i.noveltyScore <= 2)
      .slice(0, 4)
      .map((i) => i.articleTitle);

    const comments = items
      .map((i) => i.comment.trim())
      .filter(Boolean)
      .slice(0, 5);

    const directives: string[] = [];
    directives.push(
      `Historial de encuestas del lector en esta sección (${count} valoraciones): interés ${avgInterest}/5, gusto ${avgLiked}/5, petición de tecnicismo/profundidad ${avgDepthRequested}/5, novedad ${avgNovelty}/5.`
    );

    const enoughRatings = count >= MIN_RATINGS_FOR_DIRECTIVES;
    const enoughGlobalRatings = feedbacks.length >= MIN_RATINGS_FOR_DIRECTIVES;
    const wantsMoreDepth =
      avgDepthRequested >= 3.6 || (enoughGlobalRatings && globalAvgDepth >= 3.8 && avgDepthRequested >= 3.2);

    if (enoughRatings && wantsMoreDepth) {
      directives.push(
        "CALIBRACIÓN CRÍTICA DE PROFUNDIDAD: el lector ya domina los fundamentos y pide MUCHO MÁS tecnicismo y rigor. Prohibido explicar conceptos básicos o quedarse en titulares superficiales; prioriza arquitectura, cifras concretas, latencias, precios, benchmarks y detalles de ingeniería."
      );
    } else if (enoughRatings && avgDepthRequested <= 2.3) {
      directives.push(
        "CALIBRACIÓN: el lector percibió demasiada densidad aquí; mantén precisión factual pero con explicación más limpia y directa."
      );
    }

    if (avgNovelty <= 2.8) {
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

    const sectionName = items[0]?.sectionName || slug;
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
    };

    const noteParts = [`interés ${avgInterest}/5`, `profundidad ${avgDepthRequested}/5`, `novedad ${avgNovelty}/5`];
    if (enoughRatings && avgDepthRequested >= 3.6) noteParts.push("subiendo nivel técnico");
    if (avgNovelty <= 2.8) noteParts.push("filtrando temas ya conocidos");
    humanSummaryLines.push(`${sectionName} (${count}): ${noteParts.join(" · ")}`);
  }

  return {
    totalRatings: feedbacks.length,
    globalAvgDepth,
    globalAvgNovelty,
    bySection,
    humanSummaryLines,
  };
}

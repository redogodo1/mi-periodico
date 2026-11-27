import { GoogleGenAI } from "@google/genai";
import { SECTIONS } from "./profile";
import { inspectAllTrackedRepos, type RepoUpdateReport } from "./repo-monitor";
import { verifySourcesAndExtractMedia } from "./link-verifier";
import {
  buildArticleMediaFromBundle,
  gatherVerifiedNewsForQuery,
  type GatheredStoryBundle,
} from "./web-search";
import {
  getEditionWithArticles,
  getRepoCheckpoints,
  getTopicPreferences,
  listEditions,
  listFeedbackLog,
  saveEditionWithArticles,
  saveRepoCheckpoint,
} from "./storage";
import type {
  Article,
  Edition,
  EditionSlot,
  SectionDefinition,
  TopicPreference,
  VerificationStatus,
} from "./types";

const PRIMARY_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const FALLBACK_MODEL = "gemini-3.6-flash";

interface SectionSearchPlan {
  sectionSlug: string;
  queries: Array<{
    q: string;
    mkt?: "es-ES" | "en-US";
    extraRssUrls?: string[];
    includeYouTube?: boolean;
    youtubeQuery?: string;
  }>;
}

const SECTION_SEARCH_PLANS: SectionSearchPlan[] = [
  {
    sectionSlug: "hardware-pc",
    queries: [
      {
        q: "NVIDIA DLSS AMD FSR Radeon RTX hardware",
        mkt: "en-US",
        extraRssUrls: ["https://videocardz.com/rss-feed"],
        includeYouTube: true,
        youtubeQuery: "NVIDIA DLSS AMD FSR hardware review",
      },
      {
        q: "monitores OLED TSMC tarjetas graficas AMD NVIDIA",
        mkt: "es-ES",
      },
    ],
  },
  {
    sectionSlug: "videojuegos",
    queries: [
      {
        q: "GTA VI PC Rockstar lanzamiento noticias",
        mkt: "es-ES",
        includeYouTube: true,
        youtubeQuery: "GTA 6 PC news trailer",
      },
      {
        q: "Minecraft Sodium Distant Horizons Satisfactory Hollow Knight Silksong Zelda",
        mkt: "en-US",
      },
    ],
  },
  {
    sectionSlug: "ia-moviles",
    queries: [
      {
        q: "AI model benchmark comparison Gemini Claude GPT pricing",
        mkt: "en-US",
      },
      {
        q: "Apple Xiaomi Samsung Huawei novedades moviles",
        mkt: "es-ES",
      },
    ],
  },
  {
    sectionSlug: "espacio-motor",
    queries: [
      {
        q: "NASA SpaceX telescopio espacio descubrimiento",
        mkt: "es-ES",
        includeYouTube: true,
        youtubeQuery: "espacio astronomia noticias semana",
      },
      {
        q: "hiperdeportivos coches electricos novedades",
        mkt: "es-ES",
      },
    ],
  },
  {
    sectionSlug: "bolsa",
    queries: [
      {
        q: "bolsa mercados IBEX Nasdaq acciones NVIDIA Apple resumen",
        mkt: "es-ES",
      },
    ],
  },
  {
    sectionSlug: "voleibol",
    queries: [
      {
        q: "voleibol Aragon Zaragoza FAVB competicion",
        mkt: "es-ES",
        extraRssUrls: ["https://favb.es/feed/"],
      },
    ],
  },
  {
    sectionSlug: "creadores-entretenimiento",
    queries: [
      {
        q: "Spider-Man Marvel MCU Project Hail Mary Harry Potter estreno trailer",
        mkt: "es-ES",
        includeYouTube: true,
        youtubeQuery: "Project Hail Mary Spider-Man Marvel trailer",
      },
      {
        q: "Haikyuu My Hero Academia One Punch Man Vinland Saga anime noticias",
        mkt: "es-ES",
      },
    ],
  },
  {
    sectionSlug: "politica",
    queries: [
      {
        q: "España politica actualidad PP VOX SALF",
        mkt: "es-ES",
      },
    ],
  },
];

function countWords(text: string): number {
  return text
    .replace(/[#*_`>\-\[\]()]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function parseJsonLoose<T>(rawText: string): T | null {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function generateJsonWithGemini<T>(
  ai: GoogleGenAI,
  prompt: string,
  timeoutMs = 28000
): Promise<T | null> {
  const modelsToTry = [PRIMARY_MODEL, FALLBACK_MODEL];
  for (const model of modelsToTry) {
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
          },
        }),
        new Promise<never>((_, rej) =>
          setTimeout(() => rej(new Error(`Timeout ${timeoutMs}ms en ${model}`)), timeoutMs)
        ),
      ]);
      const parsed = parseJsonLoose<T>(response.text ?? "");
      if (parsed) return parsed;
    } catch (err) {
      console.warn(
        `[Gemini ${model}] fallo:`,
        err instanceof Error ? err.message.slice(0, 140) : err
      );
    }
  }
  return null;
}

async function buildRepoArticle(
  ai: GoogleGenAI,
  report: RepoUpdateReport
): Promise<Omit<Article, "id" | "editionId" | "publishedAt"> | null> {
  const { config, latestRelease, meaningfulCommits, anyps5Percent, updateReason } = report;
  const commitsText = meaningfulCommits
    .slice(0, 6)
    .map((c) => `- [${c.shortSha}] ${c.message.split("\n")[0]} (${c.date})`)
    .join("\n");

  const prompt = `Eres redactor técnico de un periódico digital personal en español.
Analiza esta actualización real del repositorio seguido y responde SOLO con un objeto JSON válido:
{
  "shouldPublish": boolean,
  "title": string,
  "subtitle": string,
  "bodyMarkdown": string,
  "verificationNote": string,
  "importance": number (1-10)
}

Datos reales del proyecto:
- Proyecto: ${config.repoKey} (${config.description})
- Web oficial: ${config.htmlUrl}
- Motivo detectado: ${updateReason}
${anyps5Percent !== null ? `- Porcentaje actual de librerías de sistema implementadas en AnyPS5: ${anyps5Percent}%` : ""}
${latestRelease ? `- Última release: ${latestRelease.tag} (${latestRelease.publishedAt})\nNotas de release:\n${latestRelease.body.slice(0, 1200)}` : ""}
${commitsText ? `- Commits técnicos recientes:\n${commitsText}` : ""}

Reglas:
1. Si todos los cambios son triviales o puro mantenimiento sin impacto real, pon shouldPublish=false. Si hay avance técnico real o es una release/estado inicial importante, pon shouldPublish=true.
2. Tono medio serio, medio cercano, claro y útil en español.
3. Extensión: entre 260 y 430 palabras. Usa subtítulos Markdown (##) y explica qué cambia en términos técnicos claros.
4. NO inventes datos ni enlaces.`;

  const data = await generateJsonWithGemini<{
    shouldPublish: boolean;
    title: string;
    subtitle: string;
    bodyMarkdown: string;
    verificationNote: string;
    importance: number;
  }>(ai, prompt, 20000);

  if (!data || !data.shouldPublish) return null;

  const candidateLinks: Array<{ title: string; url: string; isOfficial?: boolean }> = [
    { title: `Repositorio oficial ${config.repoKey}`, url: config.htmlUrl, isOfficial: true },
  ];
  if (latestRelease?.url) {
    candidateLinks.push({
      title: `Release ${latestRelease.tag}`,
      url: latestRelease.url,
      isOfficial: true,
    });
  } else if (meaningfulCommits[0]?.url) {
    candidateLinks.push({
      title: `Último commit (${meaningfulCommits[0].shortSha})`,
      url: meaningfulCommits[0].url,
      isOfficial: true,
    });
  }
  if (config.repoKey === "boykopovar/AnyPS5") {
    candidateLinks.push({
      title: "Panel de progreso AnyPS5",
      url: "https://boykopovar.github.io/AnyPS5/progress.html",
      isOfficial: true,
    });
  }

  const candidateImages: string[] = [];
  if (config.platform === "github") {
    candidateImages.push(`https://opengraph.githubassets.com/1/${config.owner}/${config.repo}`);
  }

  const verified = await verifySourcesAndExtractMedia(candidateLinks, candidateImages, []);

  return {
    sectionSlug: "repos-emulacion",
    sectionName: "Emulación, Recompilaciones y GitHub",
    title: data.title,
    subtitle: data.subtitle,
    bodyMarkdown: data.bodyMarkdown,
    wordCount: countWords(data.bodyMarkdown),
    verificationStatus: "repo_update",
    verificationNote:
      data.verificationNote ||
      `Verificado directamente contra la API oficial de ${config.platform === "github" ? "GitHub" : "Forgejo"}.`,
    coverImageUrl: verified.coverImageUrl,
    inlineImages: verified.inlineImages.slice(0, 2),
    youtubeVideos: verified.youtubeVideos,
    sourceLinks: verified.verifiedLinks,
    repoKey: config.repoKey,
    importance: Math.min(10, Math.max(6, data.importance || 8)),
  };
}

interface DraftFromBundle {
  bundleIndex: number;
  sectionSlug: string;
  title: string;
  subtitle: string;
  bodyMarkdown: string;
  verificationStatus: Exclude<VerificationStatus, "repo_update">;
  verificationNote: string;
  importance: number;
}

async function draftArticlesFromBundles(
  ai: GoogleGenAI,
  section: SectionDefinition,
  bundles: GatheredStoryBundle[],
  prefs: TopicPreference[],
  recentTitles: string[],
  recentFeedback: string[],
  todaySpain: string
): Promise<Array<Omit<Article, "id" | "editionId" | "publishedAt">>> {
  const nonEmptyBundles = bundles.filter((b) => b.sources.length > 0);
  if (nonEmptyBundles.length === 0) return [];

  const mutedList = prefs
    .filter((p) => p.status === "muted")
    .map((p) => `- ${p.label}`)
    .join("\n");

  const activeInSection = prefs
    .filter((p) => p.status === "active" && p.sectionSlug === section.slug)
    .map((p) => `- (${p.priority}) ${p.label}${p.note ? ` — ${p.note}` : ""}`)
    .join("\n");

  const bundlesText = nonEmptyBundles
    .map((b, idx) => {
      const srcs = b.sources
        .map(
          (s, sIdx) =>
            `  [Fuente ${sIdx + 1}] (${s.isOfficial ? "OFICIAL" : "MEDIO"}) ${s.sourceName} | ${s.pubDate}\n  Título: ${s.title}\n  URL: ${s.url}\n  Extracto: ${s.snippet}`
        )
        .join("\n");
      return `=== PAQUETE ${idx} (tema: "${b.topicQuery}") ===\n${srcs}`;
    })
    .join("\n\n");

  const maxArticles = section.slug === "politica" ? 1 : Math.min(2, nonEmptyBundles.length);

  const prompt = `Eres redactor jefe de un periódico digital personalizado en español. Fecha: ${todaySpain}.
Sección actual: ${section.name} (sectionSlug: "${section.slug}").
Enfoque editorial: ${section.editorialFocus}

Intereses activos del lector en esta sección:
${activeInSection || "Los indicados en el enfoque editorial."}

Temas bloqueados (PROHIBIDO escribir sobre ellos):
${mutedList || "Ninguno."}

Últimas peticiones del lector:
${recentFeedback.join("\n") || "Ninguna."}

Titulares recientes ya publicados (evita repetirlos):
${recentTitles.slice(0, 15).join("\n") || "Ninguno."}

FUENTES REALES RECOPILADAS HOY (básate EXCLUSIVAMENTE en estos hechos reales y contrasta las fuentes entre sí):
${bundlesText}

Devuelve SOLO JSON válido con esta estructura exacta:
{
  "articles": [
    {
      "bundleIndex": 0,
      "sectionSlug": "${section.slug}",
      "title": "Titular atractivo y claro",
      "subtitle": "Subtítulo informativo de 1-2 frases",
      "bodyMarkdown": "Texto completo en español (320 a 850 palabras según importancia; usa subtítulos ## y párrafos cortos para leer en el móvil)",
      "verificationStatus": "official" | "corroborated" | "rumor",
      "verificationNote": "1 frase explicando qué fuentes se contrastaron",
      "importance": 7
    }
  ]
}

Reglas:
- Genera como máximo ${maxArticles} artículo(s) de calidad (uno por paquete relevante).
- Tono medio serio, medio cercano. En "bolsa", explica los conceptos financieros de forma sencilla para principiantes.
- Si es un rumor/posibilidad/filtración (no confirmado por web oficial), marca verificationStatus="rumor" y dilo claramente en el texto.
- Si hay fuente OFICIAL en el paquete, marca verificationStatus="official". Si varios medios coinciden, "corroborated".
- NO metas URLs ni imágenes dentro de bodyMarkdown; el sistema adjuntará automáticamente las fuentes e imágenes verificadas del paquete.`;

  const result = await generateJsonWithGemini<{ articles: DraftFromBundle[] }>(
    ai,
    prompt,
    28000
  );

  if (!result?.articles || !Array.isArray(result.articles)) return [];

  const out: Array<Omit<Article, "id" | "editionId" | "publishedAt">> = [];
  for (const draft of result.articles.slice(0, maxArticles)) {
    const bundle = nonEmptyBundles[draft.bundleIndex] ?? nonEmptyBundles[0];
    if (!bundle) continue;
    const wordCount = countWords(draft.bodyMarkdown);
    const media = buildArticleMediaFromBundle(bundle, wordCount);
    out.push({
      sectionSlug: section.slug,
      sectionName: section.name,
      title: draft.title,
      subtitle: draft.subtitle,
      bodyMarkdown: draft.bodyMarkdown,
      wordCount,
      verificationStatus: draft.verificationStatus || "corroborated",
      verificationNote: draft.verificationNote,
      coverImageUrl: media.coverImageUrl,
      inlineImages: media.inlineImages,
      youtubeVideos: media.youtubeVideos,
      sourceLinks: media.sourceLinks,
      repoKey: null,
      importance: Math.min(10, Math.max(1, draft.importance || 5)),
    });
  }
  return out;
}

export async function generateFullEdition(slot: EditionSlot = "manual"): Promise<{
  edition: Edition;
  articles: Article[];
  stats: { repoUpdates: number; webArticles: number; anyps5Percent: number | null };
}> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Falta GEMINI_API_KEY en las variables de entorno.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const now = new Date();
  const spainDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const spainLabel = new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    dateStyle: "full",
    timeStyle: "short",
  }).format(now);

  const [prefs, checkpoints, recentEditions, feedbackLog] = await Promise.all([
    getTopicPreferences(),
    getRepoCheckpoints(),
    listEditions(4),
    listFeedbackLog(5),
  ]);

  const recentTitles: string[] = [];
  for (const ed of recentEditions.slice(0, 3)) {
    const { articles } = await getEditionWithArticles(ed.id);
    for (const a of articles) recentTitles.push(`- [${a.sectionSlug}] ${a.title}`);
  }
  const recentFeedback = feedbackLog.map((f) => `- ${f.userMessage}`);

  // 1. Inspect all 6 tracked repositories + AnyPS5 live badge percentage
  console.log("[MiPeriódico] Revisando 6 repositorios vigilados + AnyPS5...");
  const { reports, anyps5Percent } = await inspectAllTrackedRepos(checkpoints);

  const repoArticles = (
    await Promise.all(
      reports.map(async (report) => {
        const art = report.hasMeaningfulUpdate
          ? await buildRepoArticle(ai, report)
          : null;
        await saveRepoCheckpoint({
          repoKey: report.config.repoKey,
          platform: report.config.platform,
          owner: report.config.owner,
          repo: report.config.repo,
          baseUrl: report.config.baseUrl,
          lastReleaseTag: report.latestRelease?.tag ?? null,
          lastCommitSha: report.latestHeadSha,
          lastCommitTitle: report.latestHeadMessage,
          anyps5Percent:
            report.config.repoKey === "boykopovar/AnyPS5" ? anyps5Percent : null,
          lastCheckedAt: now.toISOString(),
        });
        return art;
      })
    )
  ).filter((a): a is Omit<Article, "id" | "editionId" | "publishedAt"> => a !== null);

  // 2. Gather custom user-added active topics that aren't in the static plans
  const customActiveBySection = new Map<string, string[]>();
  for (const p of prefs) {
    if (p.status === "active" && !p.id.startsWith("seed-")) {
      const arr = customActiveBySection.get(p.sectionSlug) ?? [];
      arr.push(p.label);
      customActiveBySection.set(p.sectionSlug, arr);
    }
  }

  // Filter out sections where ALL preferences in that section are muted
  const activeSectionSlugs = new Set(
    prefs.filter((p) => p.status === "active").map((p) => p.sectionSlug)
  );

  const sectionMap = new Map(SECTIONS.map((s) => [s.slug, s]));
  const plansToRun = SECTION_SEARCH_PLANS.filter((p) =>
    activeSectionSlugs.has(p.sectionSlug)
  );

  console.log(`[MiPeriódico] Buscando fuentes reales para ${plansToRun.length} secciones...`);
  const webArticlesNested = await Promise.all(
    plansToRun.map(async (plan) => {
      const sec = sectionMap.get(plan.sectionSlug);
      if (!sec) return [];
      const customLabels = customActiveBySection.get(plan.sectionSlug) ?? [];
      const queries: SectionSearchPlan["queries"] = [
        ...plan.queries,
        ...customLabels.slice(0, 2).map((lbl) => ({ q: lbl, mkt: "es-ES" as const })),
      ];
      const bundles = await Promise.all(
        queries.map((qObj) =>
          gatherVerifiedNewsForQuery(qObj.q, {
            mkt: qObj.mkt,
            extraRssUrls: qObj.extraRssUrls,
            includeYouTube: qObj.includeYouTube,
            youtubeQuery: qObj.youtubeQuery,
          })
        )
      );
      return draftArticlesFromBundles(
        ai,
        sec,
        bundles,
        prefs,
        recentTitles,
        recentFeedback,
        spainLabel
      );
    })
  );

  const webArticles = webArticlesNested.flat();
  const allArticles = [...repoArticles, ...webArticles].sort(
    (a, b) => b.importance - a.importance
  );

  const slotLabel =
    slot === "morning"
      ? "Edición de la Mañana (06:30)"
      : slot === "evening"
      ? "Edición de la Tarde (18:40)"
      : "Edición Actualizada";

  const topHeadline = allArticles[0]?.title ?? "Resumen personalizado del día";

  const saved = await saveEditionWithArticles(
    {
      slot,
      editionDate: spainDate,
      title: `${slotLabel} · ${spainDate}`,
      summary: topHeadline,
      anyps5Percent,
      anyps5UpdatedAt: anyps5Percent !== null ? now.toISOString() : null,
    },
    allArticles
  );

  return {
    edition: saved.edition,
    articles: saved.articles,
    stats: {
      repoUpdates: repoArticles.length,
      webArticles: webArticles.length,
      anyps5Percent,
    },
  };
}

import { GoogleGenAI } from "@google/genai";
import {
  countWords,
  draftArticlesWithGemini,
  FALLBACK_MODEL,
  MIN_GEMINI_WINDOW_MS,
  PRIMARY_MODEL,
  toImportance,
  type DraftingGemini,
} from "./gemini";
import { startEditionExperiments } from "./experiments";
import type { DraftArticle } from "./experiments/types";
import { GeminiRpmLimiter } from "./gemini-limiter";
import { buildEditorialLearningProfile, type EditorialLearningProfile } from "./learning";
import { SECTIONS, SEED_TOPIC_LABELS } from "./profile";
import { inspectAllTrackedRepos, type RepoUpdateReport } from "./repo-monitor";
import { verifySourcesAndExtractMedia } from "./link-verifier";
import { publishWaitMs, videoDeadlineMs } from "./publish-time";
import { addYouTubeVideos } from "./youtube-articles";
import { addNewsletterArticles } from "./newsletter-articles";
import {
  buildArticleMediaFromBundle,
  formatSpainShortDate,
  gatherVerifiedNewsForQuery,
  normalizeSourceUrl,
  type GatheredSource,
  type GatheredStoryBundle,
} from "./web-search";
import {
  getEditionWithArticles,
  getRepoCheckpoints,
  getTopicPreferences,
  listArticleFeedback,
  listRecentLikes,
  countRecentArticlesBySection,
  listEditions,
  listRecentSourceUrls,
  listFeedbackLog,
  saveEditionLog,
  saveEditionWithArticles,
  EditionSlotTakenError,
  saveRepoCheckpoint,
  saveSeenVideos,
  markNewsletterEmailsProcessed,
} from "./storage";
import type {
  Article,
  Edition,
  EditionLogEntry,
  EditionSlot,
  RepoCheckpoint,
  SectionDefinition,
  SeenVideo,
  TopicPreference,
  VerificationStatus,
} from "./types";

interface SectionSearchPlan {
  sectionSlug: string;
  baseWeight: number;
  maxCap: number;
  queries: Array<{
    q: string;
    mkt?: "es-ES" | "en-US";
    extraRssUrls?: string[];
    filteredRssFeeds?: Array<{ url: string; keywords: string[]; sourceLabel?: string }>;
    includeYouTube?: boolean;
    youtubeQuery?: string;
    maxAgeDays?: number;
    maxCandidates?: number;
  }>;
}

const SECTION_SEARCH_PLANS: SectionSearchPlan[] = [
  {
    sectionSlug: "hardware-pc",
    baseWeight: 7,
    maxCap: 10,
    queries: [
      {
        q: "NVIDIA AMD GPU DLSS FSR Radeon RTX benchmark",
        mkt: "en-US",
        extraRssUrls: ["https://www.techpowerup.com/rss/news"],
        filteredRssFeeds: [
          {
            url: "https://arstechnica.com/feed/",
            keywords: ["gpu", "nvidia", "amd", "radeon", "rtx", "ryzen", "tsmc", "oled", "pc", "vulkan"],
            sourceLabel: "Ars Technica",
          },
        ],
        includeYouTube: true,
        youtubeQuery: "NVIDIA AMD GPU benchmark review",
        maxAgeDays: 5,
        maxCandidates: 10,
      },
      {
        q: "tarjetas graficas AMD NVIDIA",
        mkt: "es-ES",
        extraRssUrls: ["https://hardzone.es/feed/"],
        maxAgeDays: 5,
        maxCandidates: 10,
      },
      {
        q: "TSMC semiconductor GPU",
        mkt: "en-US",
        maxAgeDays: 6,
        maxCandidates: 7,
      },
    ],
  },
  {
    sectionSlug: "videojuegos",
    baseWeight: 7,
    maxCap: 10,
    queries: [
      {
        q: "GTA VI PC Rockstar",
        mkt: "es-ES",
        extraRssUrls: [
          "https://vandal.elespanol.com/xml.cgi",
          "https://www.3djuegos.com/universo/rss/rss.php",
        ],
        maxAgeDays: 5,
        maxCandidates: 9,
      },
      {
        q: "PC gaming performance patch",
        mkt: "en-US",
        extraRssUrls: ["https://www.rockpapershotgun.com/feed"],
        maxAgeDays: 5,
        maxCandidates: 9,
      },
      {
        q: "Steam juegos",
        mkt: "es-ES",
        extraRssUrls: ["https://www.vidaextra.com/feedburner.xml"],
        maxAgeDays: 5,
        maxCandidates: 8,
      },
    ],
  },
  {
    sectionSlug: "ia-moviles",
    baseWeight: 6,
    maxCap: 9,
    queries: [
      {
        q: "OpenAI Anthropic Gemini",
        mkt: "en-US",
        maxAgeDays: 5,
        maxCandidates: 9,
      },
      {
        q: "inteligencia artificial smartphone",
        mkt: "es-ES",
        filteredRssFeeds: [
          {
            url: "https://www.xataka.com/feedburner.xml",
            keywords: ["ia", "gemini", "openai", "claude", "chatgpt", "apple", "iphone", "xiaomi", "samsung", "huawei", "snapdragon", "inteligencia artificial", "llm", "anthropic", "robot"],
            sourceLabel: "Xataka",
          },
        ],
        maxAgeDays: 5,
        maxCandidates: 9,
      },
    ],
  },
  {
    sectionSlug: "espacio-motor",
    baseWeight: 4,
    maxCap: 7,
    queries: [
      {
        q: "NASA SpaceX James Webb telescopio cohete mision espacial",
        mkt: "es-ES",
        extraRssUrls: ["https://www.nasa.gov/news-release/feed/"],
        includeYouTube: true,
        youtubeQuery: "espacio astronomia noticias",
        maxAgeDays: 5,
        maxCandidates: 8,
      },
      {
        q: "coche electrico",
        mkt: "es-ES",
        filteredRssFeeds: [
          {
            url: "https://www.motorpasion.com/feedburner.xml",
            keywords: ["eléctrico", "electrico", "eléctrica", "electrica", "hiperdeportivo", "superdeportivo", "ferrari", "porsche", "lamborghini", "bugatti", "rimac", "koenigsegg", "tesla", "batería", "bateria", "cv"],
            sourceLabel: "Motorpasión",
          },
        ],
        maxAgeDays: 5,
        maxCandidates: 8,
      },
    ],
  },
  {
    sectionSlug: "bolsa",
    baseWeight: 3,
    maxCap: 4,
    queries: [
      {
        q: "IBEX 35",
        mkt: "es-ES",
        maxAgeDays: 4,
        maxCandidates: 5,
      },
      {
        q: "Nasdaq NVIDIA acciones",
        mkt: "es-ES",
        maxAgeDays: 4,
        maxCandidates: 5,
      },
    ],
  },
  {
    sectionSlug: "voleibol",
    baseWeight: 3,
    maxCap: 4,
    queries: [
      {
        q: "voleibol Superliga",
        mkt: "es-ES",
        extraRssUrls: ["https://favb.es/feed/"],
        maxAgeDays: 12,
        maxCandidates: 6,
      },
    ],
  },
  {
    sectionSlug: "creadores-entretenimiento",
    baseWeight: 5,
    maxCap: 8,
    queries: [
      {
        q: "Marvel estreno",
        mkt: "es-ES",
        filteredRssFeeds: [
          {
            url: "https://www.espinof.com/feedburner.xml",
            keywords: ["spider-man", "marvel", "mcu", "harry potter", "interstellar", "nolan", "ciencia ficción", "anime", "temporada", "estreno", "netflix", "disney"],
            sourceLabel: "Espinof",
          },
        ],
        maxAgeDays: 5,
        maxCandidates: 8,
      },
      {
        q: "anime temporada",
        mkt: "es-ES",
        extraRssUrls: ["https://ramenparados.com/feed/"],
        maxAgeDays: 7,
        maxCandidates: 8,
      },
    ],
  },
  {
    sectionSlug: "politica",
    baseWeight: 1,
    maxCap: 1, // Dosis breve estricta
    queries: [
      {
        q: "España politica PP VOX gobierno Congreso",
        mkt: "es-ES",
        maxAgeDays: 4,
        maxCandidates: 6,
      },
    ],
  },
  {
    sectionSlug: "repos-emulacion",
    baseWeight: 2,
    maxCap: 3,
    queries: [
      {
        q: "PS5 emulator",
        mkt: "en-US",
        maxAgeDays: 6,
        maxCandidates: 5,
      },
      {
        q: "static recompilation",
        mkt: "en-US",
        maxAgeDays: 6,
        maxCandidates: 5,
      },
    ],
  },
];

// The web route runs under maxDuration 300 (src/app/api/generate/route.ts); --quick uses the same limits.
// The Gemini deadline leaves room for the ~13 s repo link verification plus the save; the soft deadline stops new batches.
const WEB_GEMINI_DEADLINE_MS = 240_000;
const WEB_SOFT_DEADLINE_MS = 255_000;

function formatSpainDateTime(rawDate: string | null | undefined): string {
  if (!rawDate) return "Fecha no especificada";
  const ts = Date.parse(rawDate);
  if (!Number.isFinite(ts)) return rawDate;
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts));
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function areTitlesSimilar(a: string, b: string): boolean {
  const wordsA = new Set(normalizeTitleKey(a).split(" ").filter((w) => w.length > 3));
  const wordsB = new Set(normalizeTitleKey(b).split(" ").filter((w) => w.length > 3));
  if (wordsA.size < 3 || wordsB.size < 3) return false;
  let overlap = 0;
  for (const w of wordsA) if (wordsB.has(w)) overlap += 1;
  return overlap / Math.min(wordsA.size, wordsB.size) >= 0.65;
}

const WEB_VERIFICATION_STATUSES = ["official", "corroborated", "rumor"] as const;

async function buildRepoArticlesBatch(
  gemini: DraftingGemini,
  reports: RepoUpdateReport[],
  repoLearningDirective: string | undefined,
  opts: { quickMode: boolean; deadlineMs?: number; onDeadline?: (skippedChunks: number) => void }
): Promise<Array<Omit<Article, "id" | "editionId" | "publishedAt">>> {
  if (!reports.length) return [];
  const timeoutMs = opts.quickMode ? 18000 : 26000;
  const maxAttempts = opts.quickMode ? 2 : 3;
  const deadlineState = { deadlineHit: false };

  const chunks: RepoUpdateReport[][] = [];
  for (let i = 0; i < reports.length; i += 3) {
    chunks.push(reports.slice(i, i + 3));
  }

  const out: Array<Omit<Article, "id" | "editionId" | "publishedAt">> = [];

  for (const [chunkIndex, chunk] of chunks.entries()) {
    if (opts.deadlineMs !== undefined && opts.deadlineMs - Date.now() < MIN_GEMINI_WINDOW_MS) {
      opts.onDeadline?.(chunks.length - chunkIndex);
      break;
    }
    const reportsText = chunk
      .map((report) => {
        const { config, latestRelease, meaningfulCommits, anyps5Percent, updateReason } = report;
        const latestActivityIso =
          latestRelease?.publishedAt || meaningfulCommits[0]?.date || new Date().toISOString();
        const latestActivityFormatted = formatSpainDateTime(latestActivityIso);
        const commitsText = meaningfulCommits
          .slice(0, 6)
          .map(
            (c) =>
              `  - [${c.shortSha}] (${formatSpainDateTime(c.date)}) ${c.message.split("\n")[0]} — Autor: ${c.author}`
          )
          .join("\n");

        return `=== REPO: ${config.repoKey} ===
- Descripción: ${config.description}
- URL oficial: ${config.htmlUrl}
- Motivo detectado: ${updateReason}
- Fecha exacta última actividad/release: ${latestActivityFormatted}
${anyps5Percent !== null ? `- Porcentaje actual de librerías implementadas en AnyPS5: ${anyps5Percent}%` : ""}
${latestRelease ? `- Última release: ${latestRelease.tag} (publicada el ${formatSpainDateTime(latestRelease.publishedAt)})\n  Notas release:\n  ${latestRelease.body.slice(0, 1400)}` : ""}
${commitsText ? `- Commits técnicos recientes:\n${commitsText}` : ""}`;
      })
      .join("\n\n");

    const prompt = `Eres redactor técnico experto de un periódico digital personal en español.
Analiza las actualizaciones reales de estos repositorios vigilados y redacta 1 artículo por cada repositorio que tenga avance técnico real.
${repoLearningDirective ? `\nPREFERENCIAS APRENDIDAS DEL LECTOR EN REPOS:\n${repoLearningDirective}\n` : ""}
Devuelve SOLO JSON válido:
{
  "articles": [
    {
      "repoKey": "owner/repo exacto",
      "shouldPublish": true,
      "title": "Titular técnico directo",
      "subtitle": "Subtítulo con versión/hito y fecha exacta en España",
      "bodyMarkdown": "Análisis técnico de 240 a 420 palabras con ## subtítulos y lista de cambios concretos",
      "verificationNote": "Resumen verificación + fecha exacta",
      "importance": 8
    }
  ]
}

REGLAS:
1. Usa los repoKey exactos listados abajo.
2. Si un repo solo tiene cambios triviales sin impacto técnico, pon shouldPublish=false para ese repoKey. Si es release o avance de código real, shouldPublish=true.
3. CITA OBLIGATORIAMENTE la fecha exacta (hora de España) en el subtítulo o primer párrafo.
4. Nivel técnico alto: detalla subsistemas (recompilador estático, SPIR-V/Vulkan, relinker, librerías PRX, hooking, JIT, memoria, audio, entrada). Prohibido rellenar o inventar datos.

Repositorios reales:
${reportsText}`;

    const parsed = await draftArticlesWithGemini<{
      repoKey: string;
      shouldPublish: boolean;
      title: string;
      subtitle: string;
      bodyMarkdown: string;
      verificationNote: string;
      importance: number;
    }>(gemini, prompt, timeoutMs, maxAttempts, opts.deadlineMs, deadlineState);

    if (deadlineState.deadlineHit) {
      opts.onDeadline?.(chunks.length - chunkIndex);
      break;
    }
    if (!parsed?.articles?.length) continue;

    const chunkArticles = await Promise.all(
      parsed.articles.map(async (draft) => {
      if (!draft?.shouldPublish || typeof draft.title !== "string" || typeof draft.bodyMarkdown !== "string") {
        return null;
      }
      const report = chunk.find((r) => r.config.repoKey === draft.repoKey);
      if (!report) return null;

      const { config, latestRelease, meaningfulCommits } = report;
      const latestActivityIso =
        latestRelease?.publishedAt || meaningfulCommits[0]?.date || new Date().toISOString();
      const latestActivityFormatted = formatSpainDateTime(latestActivityIso);

      const candidateLinks: Array<{ title: string; url: string; isOfficial?: boolean }> = [
        { title: `Repositorio oficial ${config.repoKey}`, url: config.htmlUrl, isOfficial: true },
      ];
      if (latestRelease?.url) {
        candidateLinks.push({
          title: `Release ${latestRelease.tag} (${formatSpainShortDate(latestRelease.publishedAt)})`,
          url: latestRelease.url,
          isOfficial: true,
        });
      } else if (meaningfulCommits[0]?.url) {
        candidateLinks.push({
          title: `Commit ${meaningfulCommits[0].shortSha} (${formatSpainShortDate(meaningfulCommits[0].date)})`,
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
        title: draft.title,
        subtitle: typeof draft.subtitle === "string" ? draft.subtitle : "",
        bodyMarkdown: draft.bodyMarkdown,
        wordCount: countWords(draft.bodyMarkdown),
        verificationStatus: "repo_update" as const,
        verificationNote: `Último avance verificado: ${latestActivityFormatted}. ${
          draft.verificationNote ||
          `Consultado en la API oficial de ${config.platform === "github" ? "GitHub" : "Forgejo"}.`
        }`,
        coverImageUrl: verified.coverImageUrl,
        inlineImages: verified.inlineImages.slice(0, 2),
        youtubeVideos: verified.youtubeVideos,
        sourceLinks: verified.verifiedLinks,
        repoKey: config.repoKey,
        importance: toImportance(draft.importance, 6, 8),
        withExtraInstructions: parsed.withExtraInstructions,
      };
      })
    );
    for (const article of chunkArticles) {
      if (article) out.push(article);
    }
  }

  return out;
}

interface DraftFromChunk {
  usedSourceIndices?: number[];
  title: string;
  subtitle: string;
  bodyMarkdown: string;
  verificationStatus: Exclude<VerificationStatus, "repo_update">;
  verificationNote: string;
  importance: number;
}

function getSectionDepthRules(sectionSlug: string): string {
  if (sectionSlug === "hardware-pc") {
    return `NIVEL HARDWARE AVANZADO (PROHIBIDO tono de principiante):
- Exige datos técnicos duros de las fuentes: nodo (nm TSMC), arquitectura, CUs/SMs/núcleos, VRAM/bus/ancho de banda, frecuencias (MHz/GHz), TDP/TBP, deltas porcentuales en rasterización, Ray Tracing, Path Tracing, DLSS/FSR, latencia (ms), frametimes y precios MSRP.
- No expliques conceptos básicos (qué es GPU/VRAM/FSR). Ve directo al dato de ingeniería y comparativas.`;
  }
  if (sectionSlug === "ia-moviles") {
    return `NIVEL DATOS DUROS DE IA Y HARDWARE MÓVIL:
- En modelos de IA, NUNCA digas solo "supera a OpenAI/Claude". Extrae las cifras exactas por categoría de las fuentes (SWE-bench, GPQA Diamond, AIME, MMMU, MMLU-Pro, LiveCodeBench, Arena Elo), precios $/1M tokens (input/output), velocidad (tok/s) y ventana de contexto. Si una fuente no da un número exacto, di qué dato sí reporta sin inventar adjetivos vacíos.
- En móviles: SoC, proceso de fabricación, NPU TOPS, batería (mAh/Wh), carga (W), brillo (nits), sensores y precios.`;
  }
  if (sectionSlug === "bolsa") {
    return `BOLSA CON CIFRAS REALES Y EXPLICACIÓN CLARA:
- Incluye variaciones porcentuales concretas (%), niveles de cierre (IBEX 35, Nasdaq, S&P 500) y acciones clave (NVIDIA, AMD, TSMC, Apple) que figuren en las fuentes, explicando en lenguaje claro qué implica cada indicador financiero.`;
  }
  return `PROFUNDIDAD Y DATOS CONCRETOS:
- Prioriza cifras reales, fechas concretas, versiones, especificaciones, FPS/resoluciones o hechos contrastados frente a frases genéricas o paja introductoria.`;
}

async function draftChunkFromSources(
  gemini: DraftingGemini,
  section: SectionDefinition,
  sources: GatheredSource[],
  youtubeVideos: GatheredStoryBundle["youtubeVideos"],
  targetCount: number,
  prefs: TopicPreference[],
  recentTitles: string[],
  recentFeedback: string[],
  learning: EditorialLearningProfile,
  todaySpain: string,
  quickMode = false,
  deadlineMs?: number,
  onDeadline?: () => void
): Promise<Array<Omit<Article, "id" | "editionId" | "publishedAt">>> {
  if (!sources.length || targetCount <= 0) return [];

  const mutedList = prefs
    .filter((p) => p.status === "muted")
    .map((p) => `- ${p.label}`)
    .join("\n");

  const activeInSection = prefs
    .filter((p) => p.status === "active" && p.sectionSlug === section.slug)
    .map((p) => `- (${p.priority}) ${p.label}${p.note ? ` — ${p.note}` : ""}`)
    .join("\n");

  const sectionLearning = learning.bySection[section.slug];

  const sourcesText = sources
    .map(
      (s, idx) =>
        `[sourceIndex ${idx}] (${s.isOfficial ? "OFICIAL" : "MEDIO"}) ${s.sourceName} | Fecha: ${s.pubDate}
Título: ${s.title}
URL: ${s.url}
Texto:\n${s.articleText.slice(0, 1900)}`
    )
    .join("\n\n---\n\n");

  const bundle: GatheredStoryBundle = {
    topicQuery: section.name,
    sources,
    youtubeVideos,
  };

  const prompt = `Eres redactor jefe técnico de un periódico digital personalizado en español. Fecha en España: ${todaySpain}.
Sección: ${section.name} (sectionSlug: "${section.slug}").
Enfoque editorial: ${section.editorialFocus}

Intereses activos del lector en esta sección:
${activeInSection || "Los del enfoque editorial."}

Temas bloqueados (PROHIBIDO escribir sobre ellos):
${mutedList || "Ninguno."}

${sectionLearning ? `APRENDIZAJE DE ENCUESTAS DEL LECTOR:\n${sectionLearning.promptDirective}\n` : ""}
${recentFeedback.length ? `Últimas peticiones textuales del lector:\n${recentFeedback.join("\n")}\n` : ""}
Titulares ya publicados en ediciones anteriores (NO repitas estos temas ni refritos):
${recentTitles.slice(0, 18).join("\n") || "Ninguno."}

${getSectionDepthRules(section.slug)}

REGLAS ESTRICTAS:
1. Redacta HASTA ${targetCount} artículos DISTINTOS entre sí (cada artículo debe corresponder a un tema/noticia diferente y usar sus propios usedSourceIndices sin mezclar noticias distintas).
2. Solo usa fuentes cuya fecha sea realmente reciente (esta semana). Si una fuente trata un tráiler/evento viejo de hace semanas o meses, DESCÁRTALA.
3. Extensión óptima por artículo: 240 a 480 palabras densas en datos reales, subtítulos Markdown (##) y viñetas con cifras. Cero relleno.
4. NO inventes datos ni URLs, ni metas URLs de imágenes dentro de bodyMarkdown.
5. Usa SOLO fuentes que encajen en el enfoque de esta sección. Si una fuente trata otro tema, ignórala aunque escribas menos artículos.

FUENTES VERIFICADAS DE ESTA SECCIÓN:
${sourcesText}

Devuelve SOLO JSON válido:
{
  "articles": [
    {
      "usedSourceIndices": [0],
      "title": "Titular directo con dato factual",
      "subtitle": "Subtítulo con cifra clave y fecha",
      "bodyMarkdown": "Cuerpo Markdown denso en datos",
      "verificationStatus": "official" | "corroborated" | "rumor",
      "verificationNote": "1 frase citando fuente y fecha",
      "importance": 7
    }
  ]
}`;

  const deadlineState = { deadlineHit: false };
  const parsed = await draftArticlesWithGemini<DraftFromChunk>(
    gemini,
    prompt,
    quickMode ? 18000 : 28000,
    quickMode ? 2 : 3,
    deadlineMs,
    deadlineState
  );
  if (deadlineState.deadlineHit) onDeadline?.();
  if (!parsed) return [];

  const out: DraftArticle[] = [];
  for (const draft of parsed.articles.slice(0, targetCount)) {
    if (!draft || typeof draft.title !== "string" || typeof draft.bodyMarkdown !== "string" || !draft.bodyMarkdown.trim()) {
      continue;
    }
    const wordCount = countWords(draft.bodyMarkdown);
    const media = buildArticleMediaFromBundle(
      bundle,
      Array.isArray(draft.usedSourceIndices) && draft.usedSourceIndices.length > 0
        ? draft.usedSourceIndices
        : [0],
      wordCount
    );
    out.push({
      sectionSlug: section.slug,
      sectionName: section.name,
      title: draft.title,
      subtitle: typeof draft.subtitle === "string" ? draft.subtitle : "",
      bodyMarkdown: draft.bodyMarkdown,
      wordCount,
      verificationStatus:
        draft.verificationStatus === "official" && !media.sourceLinks.some((l) => l.isOfficial)
          ? "corroborated"
          : WEB_VERIFICATION_STATUSES.find((s) => s === draft.verificationStatus) ?? "corroborated",
      verificationNote: typeof draft.verificationNote === "string" ? draft.verificationNote : "",
      coverImageUrl: media.coverImageUrl,
      inlineImages: media.inlineImages,
      youtubeVideos: out.length === 0 ? media.youtubeVideos : [],
      sourceLinks: media.sourceLinks,
      repoKey: null,
      importance: toImportance(draft.importance, 1, 5),
      withExtraInstructions: parsed.withExtraInstructions,
    });
  }
  return out;
}

async function runWithConcurrency<T>(
  tasks: Array<() => Promise<T>>,
  concurrency: number,
  deadlineMs?: number,
  onDeadline?: () => void
): Promise<T[]> {
  const results: T[] = [];
  let idx = 0;
  async function worker() {
    while (idx < tasks.length) {
      if (deadlineMs && Date.now() > deadlineMs) {
        onDeadline?.();
        return;
      }
      const current = idx++;
      results[current] = await tasks[current]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker()));
  return results;
}

export async function generateFullEdition(
  journalId: string,
  slot: EditionSlot = "manual",
  options: {
    isQuickManual?: boolean;
    webDeadline?: boolean;
    source?: EditionLogEntry["source"];
    publishNotBefore?: Date;
  } = {}
): Promise<{
  edition: Edition;
  articles: Article[];
  stats: { repoUpdates: number; webArticles: number };
}> {
  const runStartedMs = Date.now();
  const startedAtIso = new Date(runStartedMs).toISOString();
  const logSource: EditionLogEntry["source"] = options.source ?? "cli";
  const steps: string[] = [];
  const logStep = (msg: string) => {
    const elapsed = ((Date.now() - runStartedMs) / 1000).toFixed(1);
    const line = `[+${elapsed}s] ${msg}`;
    steps.push(line);
    console.log(`[MiPeriódico] ${line}`);
  };

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("Falta GEMINI_API_KEY en las variables de entorno.");
    }

    const ai = new GoogleGenAI({ apiKey });
    const limiter = new GeminiRpmLimiter(11, 62000);
    // One per model: drafting retries and videos share the fallback model's window.
    const fallbackLimiter = FALLBACK_MODEL === PRIMARY_MODEL ? limiter : new GeminiRpmLimiter(11, 62000);
    const gemini: DraftingGemini = { ai, limiter, fallbackLimiter, lostBatches: 0, rescuedBatches: 0 };
    const hasDeadline = options.isQuickManual || options.webDeadline;
    const softDeadlineMs = hasDeadline ? runStartedMs + WEB_SOFT_DEADLINE_MS : undefined;
    const geminiDeadlineMs = hasDeadline ? runStartedMs + WEB_GEMINI_DEADLINE_MS : undefined;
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

    logStep(
      `Inicio generación (${slot}, modo=${options.isQuickManual ? "rápido" : options.webDeadline ? "completo-web" : "completo"}, origen=${logSource})`
    );

    const [prefs, checkpoints, recentEditions, feedbackLog, surveyFeedbacks, recentLikes, recentArticleCounts, recentUrls] = await Promise.all([
      getTopicPreferences(journalId),
      getRepoCheckpoints(journalId),
      listEditions(journalId, 4),
      listFeedbackLog(journalId, 8),
      listArticleFeedback(journalId, 80),
      listRecentLikes(journalId),
      countRecentArticlesBySection(journalId),
      listRecentSourceUrls(journalId, 8),
    ]);

    const experiments = await startEditionExperiments({ journalId, slot, log: logStep }, {
      ai, limiter, deadlineMs: geminiDeadlineMs, publishNotBefore: options.publishNotBefore,
    });
    gemini.extraInstructions = await experiments.draftingInstructions();

    const learning = buildEditorialLearningProfile(surveyFeedbacks, recentLikes, recentArticleCounts);
    const recentTitles: string[] = [];
    for (const ed of recentEditions.slice(0, 2)) {
      const { articles } = await getEditionWithArticles(journalId, ed.id);
      for (const a of articles) recentTitles.push(a.title);
    }
    const recentFeedback = feedbackLog.map((f) => `- ${f.userMessage}`);

    logStep("Revisando los repositorios vigilados...");
    const reports = await inspectAllTrackedRepos(journalId, checkpoints);

    const latestEditionId = recentEditions[0]?.id;
    const latestEditionRepoKeys = new Set<string>();
    if (latestEditionId) {
      const { articles: latestArts } = await getEditionWithArticles(journalId, latestEditionId);
      for (const a of latestArts) {
        if (a.repoKey) latestEditionRepoKeys.add(a.repoKey);
      }
    }

    const nowMs = Date.now();
    const reportsToPublish: RepoUpdateReport[] = [];
    const checkpointsToSave: RepoCheckpoint[] = [];
    for (const report of reports) {
      const latestActivityTs = Date.parse(
        report.latestRelease?.publishedAt || report.meaningfulCommits[0]?.date || ""
      );
      const isRecent72h =
        Number.isFinite(latestActivityTs) && nowMs - latestActivityTs <= 72 * 3600 * 1000;
      const missingInLatestEdition = !latestEditionRepoKeys.has(report.config.repoKey);
      if (report.hasMeaningfulUpdate || (isRecent72h && missingInLatestEdition)) {
        reportsToPublish.push(report);
      }
      checkpointsToSave.push({
        repoKey: report.config.repoKey,
        platform: report.config.platform,
        owner: report.config.owner,
        repo: report.config.repo,
        baseUrl: report.config.baseUrl,
        lastReleaseTag: report.latestRelease?.tag ?? null,
        lastCommitSha: report.latestHeadSha,
        lastCommitTitle: report.latestHeadMessage,
        lastCheckedAt: now.toISOString(),
      });
    }
    logStep(
      `Repos comprobados: ${reportsToPublish.length} con novedades (${reportsToPublish.map((r) => r.config.repo).join(", ") || "ninguno"})`
    );

    const customActiveBySection = new Map<string, string[]>();
    for (const p of prefs) {
      if (p.status === "active" && !SEED_TOPIC_LABELS.has(p.label)) {
        const arr = customActiveBySection.get(p.sectionSlug) ?? [];
        arr.push(p.label);
        customActiveBySection.set(p.sectionSlug, arr);
      }
    }

    const activeSectionSlugs = new Set(
      prefs.filter((p) => p.status === "active").map((p) => p.sectionSlug)
    );
    const sectionMap = new Map(SECTIONS.map((s) => [s.slug, s]));
    const plansToRun = SECTION_SEARCH_PLANS.filter((p) => activeSectionSlugs.has(p.sectionSlug));

    logStep(`Recopilando fuentes frescas en ${plansToRun.length} secciones...`);
    const gatheredBySection = new Map<
      string,
      { plan: SectionSearchPlan; sources: GatheredSource[]; youtubeVideos: GatheredStoryBundle["youtubeVideos"] }
    >();

    const seenUrls = new Set<string>(recentUrls.map(normalizeSourceUrl));
    const seenTitles: string[] = [...recentTitles];

    await Promise.all(
      plansToRun.map(async (plan) => {
        const customLabels = customActiveBySection.get(plan.sectionSlug) ?? [];
        const queries: SectionSearchPlan["queries"] = [
          ...plan.queries,
          ...customLabels.slice(0, 2).map((lbl) => ({
            q: lbl,
            mkt: "es-ES" as const,
            maxAgeDays: 5,
            maxCandidates: 5,
          })),
        ];

        const bundles = await Promise.all(
          queries.map((qObj) =>
            gatherVerifiedNewsForQuery(qObj.q, {
              mkt: qObj.mkt,
              extraRssUrls: qObj.extraRssUrls,
              filteredRssFeeds: qObj.filteredRssFeeds,
              includeYouTube: qObj.includeYouTube,
              youtubeQuery: qObj.youtubeQuery,
              maxAgeDays: qObj.maxAgeDays,
              maxCandidates: options.isQuickManual
                ? Math.min(qObj.maxCandidates ?? 6, 5)
                : qObj.maxCandidates,
              skipUrls: seenUrls,
            })
          )
        );

        const distinctSources: GatheredSource[] = [];
        const ytAll: GatheredStoryBundle["youtubeVideos"] = [];

        for (const b of bundles) {
          for (const vid of b.youtubeVideos) {
            if (!ytAll.some((v) => v.videoId === vid.videoId)) ytAll.push(vid);
          }
          for (const src of b.sources) {
            const cleanUrl = normalizeSourceUrl(src.url);
            if (seenUrls.has(cleanUrl)) continue;
            if (seenTitles.some((t) => areTitlesSimilar(t, src.title))) continue;
            seenUrls.add(cleanUrl);
            seenTitles.push(src.title);
            distinctSources.push(src);
          }
        }

        gatheredBySection.set(plan.sectionSlug, {
          plan,
          sources: distinctSources,
          youtubeVideos: ytAll.slice(0, 1),
        });
      })
    );

    const targetMaxTotal = options.isQuickManual ? 25 : 50;
    const targetMinTotal = 12;

    const totalGatheredCount = Array.from(gatheredBySection.values()).reduce(
      (sum, g) => sum + g.sources.length,
      0
    );
    logStep(`Fuentes únicas verificadas: ${totalGatheredCount}`);

    if (!options.isQuickManual && totalGatheredCount + reportsToPublish.length < targetMinTotal + 4) {
      const backup = await gatherVerifiedNewsForQuery(
        "tecnologia hardware videojuegos inteligencia artificial ciencia",
        { mkt: "es-ES", maxAgeDays: 6, maxCandidates: 12, skipUrls: seenUrls }
      );
      const hw = gatheredBySection.get("hardware-pc");
      if (hw) {
        for (const src of backup.sources) {
          const cleanUrl = normalizeSourceUrl(src.url);
          if (!seenUrls.has(cleanUrl) && !seenTitles.some((t) => areTitlesSimilar(t, src.title))) {
            seenUrls.add(cleanUrl);
            seenTitles.push(src.title);
            hw.sources.push(src);
          }
        }
      }
    }

    const sectionWeight = (slug: string) =>
      (gatheredBySection.get(slug)?.plan.baseWeight ?? 1) *
      (learning.bySection[slug]?.weightMultiplier ?? 1);

    const maxWebBudget = Math.max(8, targetMaxTotal - reportsToPublish.length);
    const quotas = new Map<string, number>();

    for (const [slug, data] of gatheredBySection.entries()) {
      const available = data.sources.length;
      if (available === 0) {
        quotas.set(slug, 0);
        continue;
      }
      const weightMult = learning.bySection[slug]?.weightMultiplier ?? 1;
      const initial = Math.max(1, Math.round(data.plan.baseWeight * weightMult));
      quotas.set(slug, Math.min(available, data.plan.maxCap, initial));
    }

    let assignedTotal = Array.from(quotas.values()).reduce((a, b) => a + b, 0);

    if (assignedTotal > maxWebBudget) {
      const sortedAsc = Array.from(quotas.entries()).sort(
        ([a], [b]) => sectionWeight(a) - sectionWeight(b)
      );
      while (assignedTotal > maxWebBudget) {
        let reduced = false;
        for (const [slug] of sortedAsc) {
          if (assignedTotal <= maxWebBudget) break;
          const cur = quotas.get(slug) ?? 0;
          if (cur > 1) {
            quotas.set(slug, cur - 1);
            assignedTotal -= 1;
            reduced = true;
          }
        }
        if (!reduced) break;
      }
    }

    if (assignedTotal < maxWebBudget) {
      const sortedDesc = Array.from(gatheredBySection.keys()).sort(
        (a, b) => sectionWeight(b) - sectionWeight(a)
      );
      let added = true;
      while (assignedTotal < maxWebBudget && added) {
        added = false;
        for (const slug of sortedDesc) {
          if (assignedTotal >= maxWebBudget) break;
          const data = gatheredBySection.get(slug)!;
          const cur = quotas.get(slug) ?? 0;
          const hardCap = Math.min(data.sources.length, data.plan.maxCap);
          if (cur < hardCap) {
            quotas.set(slug, cur + 1);
            assignedTotal += 1;
            added = true;
          }
        }
      }
    }

    let hitSoftDeadline = false;
    let hitRepoDeadline = false;
    let hitSectionDeadline = false;
    const articlesPerBatch = options.isQuickManual ? 5 : 4;
    const maxBatches = options.isQuickManual ? 7 : 18;
    const concurrency = options.isQuickManual ? 4 : 2;
    const draftTasks: Array<() => Promise<Array<Omit<Article, "id" | "editionId" | "publishedAt">>>> = [];

    if (reportsToPublish.length > 0) {
      const repoLearning = learning.bySection["repos-emulacion"]?.promptDirective;
      draftTasks.push(() =>
        buildRepoArticlesBatch(gemini, reportsToPublish, repoLearning, {
          quickMode: Boolean(options.isQuickManual),
          deadlineMs: geminiDeadlineMs,
          onDeadline: (skippedChunks) => {
            hitRepoDeadline = true;
            logStep(`Aviso: ${skippedChunks} trozo(s) de repos sin redactar por límite de tiempo (${WEB_GEMINI_DEADLINE_MS / 1000}s).`);
          },
        })
      );
    }

    const sectionBatches = Array.from(quotas.entries())
      .sort(([a], [b]) => sectionWeight(b) - sectionWeight(a) || a.localeCompare(b))
      .map(([slug, quota]) => {
        if (quota <= 0) return { slug, list: [] };
        const sec = sectionMap.get(slug);
        const data = gatheredBySection.get(slug);
        if (!sec || !data || !data.sources.length) return { slug, list: [] };

        const numBatches = Math.ceil(quota / articlesPerBatch);
        const perBatchSources = Math.ceil(data.sources.length / numBatches);
        const list: Array<() => Promise<Array<Omit<Article, "id" | "editionId" | "publishedAt">>>> = [];
        for (let b = 0; b < numBatches; b++) {
          const batchTarget = Math.min(articlesPerBatch, quota - b * articlesPerBatch);
          const batchSources = data.sources.slice(b * perBatchSources, (b + 1) * perBatchSources);
          if (batchTarget <= 0 || batchSources.length === 0) continue;
          list.push(() =>
            draftChunkFromSources(
              gemini,
              sec,
              batchSources,
              b === 0 ? data.youtubeVideos : [],
              batchTarget,
              prefs,
              recentTitles,
              recentFeedback,
              learning,
              spainLabel,
              Boolean(options.isQuickManual),
              geminiDeadlineMs,
              () => {
                hitSectionDeadline = true;
              }
            )
          );
        }
        return { slug, list };
      })
      .filter((s) => s.list.length > 0);

    const maxRoundCount = Math.max(0, ...sectionBatches.map((s) => s.list.length));
    for (let b = 0; b < maxRoundCount; b++) {
      for (const { list } of sectionBatches) {
        if (draftTasks.length >= maxBatches) break;
        if (list[b]) draftTasks.push(list[b]);
      }
      if (draftTasks.length >= maxBatches) break;
    }
    const sectionsWithoutBatch = sectionBatches
      .filter(({ list }) => !draftTasks.includes(list[0]))
      .map(({ slug }) => slug);
    if (sectionsWithoutBatch.length) {
      logStep(`Secciones sin lote por límite de lotes: ${sectionsWithoutBatch.join(", ")}`);
    }

    logStep(
      `Redactando en ${draftTasks.length} lotes (objetivo web: ${assignedTotal}, repos: ${reportsToPublish.length}, concurrencia: ${concurrency})...`
    );
    const nestedResults = await runWithConcurrency(
      draftTasks,
      concurrency,
      softDeadlineMs,
      () => {
        hitSoftDeadline = true;
      }
    );
    if (hitSoftDeadline) {
      logStep(`Aviso: límite preventivo de tiempo (${WEB_SOFT_DEADLINE_MS / 1000}s) alcanzado en modo web; guardando lotes completados.`);
    }

    if (gemini.rescuedBatches) {
      logStep(`Modelo de reserva (${FALLBACK_MODEL}): ${gemini.rescuedBatches} lote(s) rescatado(s).`);
    }
    if (gemini.lostBatches) {
      logStep(`Aviso: ${gemini.lostBatches} lote(s) de redacción perdido(s) por fallos de Gemini.`);
    }

    const allDrafted = nestedResults.filter(Array.isArray).flat();
    const repoArticles = allDrafted.filter((a) => a.verificationStatus === "repo_update");
    const webArticles = allDrafted.filter((a) => a.verificationStatus !== "repo_update");

    let allArticles = [...repoArticles, ...webArticles]
      .sort((a, b) => b.importance - a.importance)
      .slice(0, 50);

    let seenVideos: SeenVideo[] = [];
    let videoArticles = 0;
    // Videos only once a day: they take far longer than the rest of the edition.
    if (slot === "morning" && !options.isQuickManual) {
      try {
        const video = await addYouTubeVideos({
          journalId,
          ai,
          primaryLimiter: limiter,
          videoLimiter: fallbackLimiter,
          articles: allArticles,
          mutedLabels: prefs.filter((p) => p.status === "muted").map((p) => p.label),
          deadlineMs: geminiDeadlineMs ?? videoDeadlineMs(options.publishNotBefore, Date.now()),
        });
        videoArticles = video.articles.length - allArticles.length;
        seenVideos = video.seen;
        allArticles = video.articles.sort((a, b) => b.importance - a.importance);
        if (video.summary) logStep(video.summary);
      } catch (err) {
        // A YouTube failure must not cost the edition.
        logStep(`Aviso: fase de YouTube omitida (${err instanceof Error ? err.message : String(err)})`);
      }
    }
    let newsletterUpdates: Array<{ id: string; outcome: "article" | "skipped" }> = [];
    let newsletterArticlesCount = 0;
    if (!options.isQuickManual) {
      try {
        const nl = await addNewsletterArticles({
          journalId,
          ai,
          primaryLimiter: limiter,
          fallbackLimiter,
          slot,
          articles: allArticles,
          deadlineMs: geminiDeadlineMs,
        });
        newsletterArticlesCount = nl.articles.length - allArticles.length;
        newsletterUpdates = nl.processedUpdates;
        allArticles = nl.articles.sort((a, b) => b.importance - a.importance);
        if (nl.summary) logStep(nl.summary);
      } catch (err) {
        logStep(`Aviso: fase de newsletters omitida (${err instanceof Error ? err.message : String(err)})`);
      }
    }
    const webCount = webArticles.length + videoArticles + newsletterArticlesCount;

    if (allArticles.length) {
      allArticles = await experiments.afterDraft(allArticles);
    }

    const waitMs =
      options.publishNotBefore && allArticles.length
        ? publishWaitMs(options.publishNotBefore, Date.now())
        : 0;
    if (waitMs > 0) {
      logStep(`Esperando ${Math.ceil(waitMs / 1000)}s hasta la hora de publicación...`);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }

    const publishedDate = new Date();
    const actualSpainTime = new Intl.DateTimeFormat("es-ES", {
      timeZone: "Europe/Madrid",
      hour: "2-digit",
      minute: "2-digit",
    }).format(publishedDate);
    const actualSpainDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Madrid",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(publishedDate);

    const slotLabel =
      slot === "morning"
        ? "Edición Mañana"
        : slot === "evening"
        ? "Edición Tarde"
        : "Edición Manual";

    if (!allArticles.length) {
      throw new Error("Gemini no devolvió ningún artículo; no se guarda una edición vacía");
    }

    const topHeadline = allArticles[0]?.title ?? "Resumen personalizado del día";

    const saved = await saveEditionWithArticles(
      journalId,
      {
        slot,
        // Scheduled slots keep the Madrid date at the start of the run, so a run that
        // crosses midnight still counts for the day it was launched for.
        editionDate: slot === "manual" ? actualSpainDate : spainDate,
        title: `${slotLabel} · ${actualSpainDate} · ${actualSpainTime}`,
        summary: topHeadline,
      },
      allArticles
    );

    for (const checkpoint of checkpointsToSave) {
      await saveRepoCheckpoint(journalId, checkpoint).catch((cpErr) =>
        console.warn("Error guardando checkpoint de repo:", cpErr)
      );
    }

    await saveSeenVideos(journalId, seenVideos).catch((seenErr) =>
      console.warn("Error guardando vídeos procesados:", seenErr)
    );

    await markNewsletterEmailsProcessed(journalId, newsletterUpdates).catch((nlErr) =>
      console.warn("Error marcando newsletters procesadas:", nlErr)
    );

    logStep(
      `Edición publicada: ${saved.articles.length} artículos (${repoArticles.length} repos, ${webCount} web) a las ${actualSpainTime}`
    );

    await experiments.afterSave(saved.edition, saved.articles);

    const timedOut = hitSoftDeadline || hitRepoDeadline || hitSectionDeadline;
    await saveEditionLog(journalId, {
      editionId: saved.edition.id,
      slot,
      source: logSource,
      status: timedOut || gemini.lostBatches ? "partial" : "success",
      startedAt: startedAtIso,
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - runStartedMs,
      articlesCount: saved.articles.length,
      repoUpdates: repoArticles.length,
      webArticles: webCount,
      steps,
      errorMessage: timedOut
        ? "Guardada parcialmente antes del límite de tiempo web"
        : gemini.lostBatches
        ? `Guardada parcialmente: Gemini falló en ${gemini.lostBatches} lote(s)`
        : null,
    }).catch((logErr) => console.warn("Error guardando log de edición:", logErr));

    return {
      edition: saved.edition,
      articles: saved.articles,
      stats: {
        repoUpdates: repoArticles.length,
        webArticles: webCount,
      },
    };
  } catch (err) {
    const errMsg =
      err instanceof EditionSlotTakenError
        ? "Turno ya publicado por otro proceso"
        : err instanceof Error
        ? err.message
        : String(err);
    steps.push(`[ERROR] ${errMsg}`);
    await saveEditionLog(journalId, {
      editionId: null,
      slot,
      source: logSource,
      status: "error",
      startedAt: startedAtIso,
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - runStartedMs,
      articlesCount: 0,
      repoUpdates: 0,
      webArticles: 0,
      steps,
      errorMessage: errMsg,
    }).catch(() => {});
    throw err;
  }
}

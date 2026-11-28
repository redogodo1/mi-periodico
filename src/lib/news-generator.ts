import { GoogleGenAI } from "@google/genai";
import { SECTIONS } from "./profile";
import { inspectAllTrackedRepos, type RepoUpdateReport } from "./repo-monitor";
import { verifySourcesAndExtractMedia } from "./link-verifier";
import {
  buildArticleMediaFromBundle,
  formatSpainShortDate,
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

interface SectionSearchPlan {
  sectionSlug: string;
  queries: Array<{
    q: string;
    mkt?: "es-ES" | "en-US";
    extraRssUrls?: string[];
    includeYouTube?: boolean;
    youtubeQuery?: string;
    maxAgeDays?: number;
  }>;
}

const SECTION_SEARCH_PLANS: SectionSearchPlan[] = [
  {
    sectionSlug: "hardware-pc",
    queries: [
      {
        q: "NVIDIA AMD GPU DLSS FSR",
        mkt: "en-US",
        extraRssUrls: [
          "https://videocardz.com/rss-feed",
          "https://www.phoronix.com/rss.php",
        ],
        includeYouTube: true,
        youtubeQuery: "NVIDIA AMD GPU benchmark review",
        maxAgeDays: 5,
      },
      {
        q: "tarjetas graficas AMD NVIDIA Ryzen monitores OLED",
        mkt: "es-ES",
        extraRssUrls: ["https://elchapuzasinformatico.com/feed/"],
        maxAgeDays: 5,
      },
    ],
  },
  {
    sectionSlug: "videojuegos",
    queries: [
      {
        q: "GTA VI PC Rockstar",
        mkt: "es-ES",
        maxAgeDays: 5,
      },
      {
        q: "PC gaming DLSS FSR patch Minecraft",
        mkt: "en-US",
        extraRssUrls: ["https://www.dsogaming.com/feed/"],
        maxAgeDays: 5,
      },
    ],
  },
  {
    sectionSlug: "ia-moviles",
    queries: [
      {
        q: "AI model benchmark Gemini OpenAI Claude",
        mkt: "en-US",
        maxAgeDays: 5,
      },
      {
        q: "Apple Xiaomi Samsung Huawei movil",
        mkt: "es-ES",
        maxAgeDays: 5,
      },
    ],
  },
  {
    sectionSlug: "espacio-motor",
    queries: [
      {
        q: "NASA SpaceX telescopio espacio",
        mkt: "es-ES",
        extraRssUrls: ["https://www.nasa.gov/news-release/feed/"],
        includeYouTube: true,
        youtubeQuery: "espacio astronomia noticias",
        maxAgeDays: 5,
      },
      {
        q: "hiperdeportivos coches electricos",
        mkt: "es-ES",
        maxAgeDays: 5,
      },
    ],
  },
  {
    sectionSlug: "bolsa",
    queries: [
      {
        q: "IBEX Nasdaq bolsa acciones NVIDIA Apple",
        mkt: "es-ES",
        maxAgeDays: 4,
      },
    ],
  },
  {
    sectionSlug: "voleibol",
    queries: [
      {
        q: "voleibol Aragon Zaragoza FAVB",
        mkt: "es-ES",
        extraRssUrls: ["https://favb.es/feed/"],
        maxAgeDays: 12,
      },
    ],
  },
  {
    sectionSlug: "creadores-entretenimiento",
    queries: [
      {
        q: "Spider-Man Marvel MCU estreno",
        mkt: "es-ES",
        maxAgeDays: 5,
      },
      {
        q: "anime Haikyuu My Hero Academia One Punch Man",
        mkt: "es-ES",
        maxAgeDays: 7,
      },
    ],
  },
  {
    sectionSlug: "politica",
    queries: [
      {
        q: "España politica PP VOX",
        mkt: "es-ES",
        maxAgeDays: 4,
      },
    ],
  },
  {
    sectionSlug: "repos-emulacion",
    queries: [
      {
        q: "PS5 Switch 2 emulator static recompilation PC GitHub",
        mkt: "en-US",
        maxAgeDays: 5,
      },
    ],
  },
];

function countWords(text: string | null | undefined): number {
  if (typeof text !== "string" || !text.trim()) return 0;
  return text
    .replace(/[#*_`>\-\[\]()]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function parseJsonLoose<T>(rawText: string | null | undefined): T | null {
  if (typeof rawText !== "string" || !rawText.trim()) return null;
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
  timeoutMs = 20000
): Promise<T | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model: PRIMARY_MODEL,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
          },
        }),
        new Promise<never>((_, rej) =>
          setTimeout(() => rej(new Error(`Timeout ${timeoutMs}ms en ${PRIMARY_MODEL}`)), timeoutMs)
        ),
      ]);
      const parsed = parseJsonLoose<T>(response.text ?? "");
      if (parsed) return parsed;
    } catch (err) {
      console.warn(
        `[Gemini ${PRIMARY_MODEL} intento ${attempt + 1}] fallo:`,
        err instanceof Error ? err.message.slice(0, 140) : err
      );
      if (attempt === 0) await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return null;
}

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

async function buildRepoArticle(
  ai: GoogleGenAI,
  report: RepoUpdateReport
): Promise<Omit<Article, "id" | "editionId" | "publishedAt"> | null> {
  const { config, latestRelease, meaningfulCommits, anyps5Percent, updateReason } = report;

  const latestActivityIso =
    latestRelease?.publishedAt || meaningfulCommits[0]?.date || new Date().toISOString();
  const latestActivityFormatted = formatSpainDateTime(latestActivityIso);

  const commitsText = meaningfulCommits
    .slice(0, 6)
    .map(
      (c) =>
        `- [${c.shortSha}] (${formatSpainDateTime(c.date)}) ${c.message.split("\n")[0]} — Autor: ${c.author}`
    )
    .join("\n");

  const prompt = `Eres redactor técnico experto de un periódico digital personal en español.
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
- Fecha exacta de la última actividad/release: ${latestActivityFormatted}
${anyps5Percent !== null ? `- Porcentaje actual de librerías de sistema implementadas en AnyPS5: ${anyps5Percent}%` : ""}
${latestRelease ? `- Última release: ${latestRelease.tag} (publicada el ${formatSpainDateTime(latestRelease.publishedAt)})\nNotas de release:\n${latestRelease.body.slice(0, 1800)}` : ""}
${commitsText ? `- Commits técnicos recientes (con fecha exacta):\n${commitsText}` : ""}

Reglas OBLIGATORIAS:
1. Si todos los cambios son triviales o puro mantenimiento sin impacto técnico, pon shouldPublish=false. Si hay avance técnico real o es una release/hito, pon shouldPublish=true.
2. CITA OBLIGATORIAMENTE en el subtítulo o primer párrafo y en cada hito la **fecha exacta** de la release o de los commits (${latestActivityFormatted}).
3. Nivel técnico alto, sin relleno de novato: explica qué subsistemas cambian (recompilador estático, shader SPIR-V/Vulkan, relinker, librerías PRX, hooking, audio, input, etc.) usando los datos reales arriba indicados.
4. Extensión: entre 280 y 450 palabras con subtítulos Markdown (##) y listas de cambios concretos.
5. NO inventes datos ni fechas.`;

  const data = await generateJsonWithGemini<{
    shouldPublish: boolean;
    title: string;
    subtitle: string;
    bodyMarkdown: string;
    verificationNote: string;
    importance: number;
  }>(ai, prompt, 22000);

  if (!data || !data.shouldPublish || typeof data.title !== "string" || typeof data.bodyMarkdown !== "string") {
    return null;
  }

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
    title: data.title,
    subtitle: data.subtitle,
    bodyMarkdown: data.bodyMarkdown,
    wordCount: countWords(data.bodyMarkdown),
    verificationStatus: "repo_update",
    verificationNote: `Último avance verificado: ${latestActivityFormatted}. ${
      data.verificationNote ||
      `Consultado en la API oficial de ${config.platform === "github" ? "GitHub" : "Forgejo"}.`
    }`,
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
  usedSourceIndices?: number[];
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
            `  [sourceIndex ${sIdx}] (${s.isOfficial ? "OFICIAL" : "MEDIO"}) ${s.sourceName} | Fecha: ${s.pubDate}\n  Título: ${s.title}\n  URL: ${s.url}\n  Contenido extraído:\n  ${s.articleText.slice(0, 2600)}`
        )
        .join("\n\n");
      return `=== PAQUETE ${idx} (tema: "${b.topicQuery}") ===\n${srcs}`;
    })
    .join("\n\n");

  const maxArticles = section.slug === "politica" ? 1 : Math.min(2, nonEmptyBundles.length);

  let sectionDepthRules = "";
  if (section.slug === "hardware-pc") {
    sectionDepthRules = `NIVEL HARDWARE AVANZADO (PROHIBIDO tono de principiante):
- Exige datos técnicos duros extraídos de las fuentes: nodo (nm TSMC), arquitectura, CUs/SMs/núcleos, VRAM/bus/ancho de banda, relojes (MHz/GHz), TDP/TBP, diferencias porcentuales en rasterización, Ray Tracing, Path Tracing, DLSS/FSR, latencia (ms), frametimes y precios MSRP.
- No expliques conceptos básicos como qué es una GPU o qué es la RAM. Ve directo al análisis técnico con cifras reales.`;
  } else if (section.slug === "ia-moviles") {
    sectionDepthRules = `NIVEL DATOS DUROS DE IA Y HARDWARE MÓVIL:
- En noticias de modelos de IA, NUNCA digas solo "supera/desafía a OpenAI/Claude". Extrae e incluye las cifras concretas de las fuentes: puntuaciones y porcentajes exactos por categoría (SWE-bench, GPQA Diamond, AIME, MMMU, MMLU-Pro, LiveCodeBench, Arena Elo), precios por 1M de tokens (input/output), velocidad (tokens/s) y ventana de contexto. Si las fuentes no publican un porcentaje concreto, dilo explícitamente en lugar de rellenar con adjetivos vacíos.
- En móviles: SoC, proceso de fabricación, NPU TOPS, batería (mAh/Wh), carga (W), brillo (nits), sensores y precios.`;
  } else if (section.slug === "bolsa") {
    sectionDepthRules = `BOLSA CON CIFRAS REALES Y EXPLICACIÓN CLARA:
- Incluye variaciones porcentuales concretas (%), niveles de cierre de índices (IBEX 35, Nasdaq, S&P 500) y acciones clave (NVIDIA, AMD, TSMC, Apple) que figuren en las fuentes, pero explica qué significa cada indicador financiero en lenguaje llano.`;
  } else {
    sectionDepthRules = `PROFUNDIDAD Y DATOS CONCRETOS:
- Prioriza cifras reales, fechas concretas, versiones, especificaciones y hechos contrastados frente a frases genéricas o paja introductoria.`;
  }

  const prompt = `Eres redactor jefe técnico de un periódico digital personalizado en español. Fecha actual en España: ${todaySpain}.
Sección: ${section.name} (sectionSlug: "${section.slug}").
Enfoque editorial: ${section.editorialFocus}

Intereses activos del lector en esta sección:
${activeInSection || "Los indicados en el enfoque editorial."}

Temas bloqueados (PROHIBIDO escribir sobre ellos):
${mutedList || "Ninguno."}

Últimas peticiones del lector:
${recentFeedback.join("\n") || "Ninguna."}

Titulares recientes ya publicados (evita repetirlos):
${recentTitles.slice(0, 15).join("\n") || "Ninguno."}

${sectionDepthRules}

REGLA ESTRICTA DE ACTUALIDAD:
- Solo puedes publicar noticias cuya fuente sea realmente de esta semana (según las fechas indicadas en cada fuente arriba).
- Si un paquete contiene únicamente algo antiguo, un evento pasado hace semanas/meses (ej. un tráiler viejo tratado como nuevo) o no aporta novedades reales recientes, DESCARTA ese paquete y no generes artículo para él (devuelve "articles": [] si ninguno sirve).

FUENTES REALES VERIFICADAS HOY (usa EXCLUSIVAMENTE datos presentes en estas fuentes):
${bundlesText}

Devuelve SOLO JSON válido con esta estructura:
{
  "articles": [
    {
      "bundleIndex": 0,
      "usedSourceIndices": [0],
      "sectionSlug": "${section.slug}",
      "title": "Titular directo y con gancho factual",
      "subtitle": "Subtítulo con dato clave y fecha",
      "bodyMarkdown": "Artículo denso en datos (350 a 900 palabras según importancia; usa subtítulos ##, listas con cifras y párrafos claros)",
      "verificationStatus": "official" | "corroborated" | "rumor",
      "verificationNote": "1 frase citando fuentes contrastadas y sus fechas",
      "importance": 7
    }
  ]
}

IMPORTANTE sobre usedSourceIndices: indica SOLO los números [sourceIndex] de las fuentes que tratan EXACTAMENTE de esta noticia (así nunca mezclamos la foto o enlace de otra noticia distinta del mismo paquete).
Máximo ${maxArticles} artículo(s). NO inventes números ni URLs, ni metas imágenes dentro de bodyMarkdown.`;

  const result = await generateJsonWithGemini<{ articles: DraftFromBundle[] }>(
    ai,
    prompt,
    30000
  );

  if (!result?.articles || !Array.isArray(result.articles)) return [];

  const out: Array<Omit<Article, "id" | "editionId" | "publishedAt">> = [];
  for (const draft of result.articles.slice(0, maxArticles)) {
    if (!draft || typeof draft.title !== "string" || typeof draft.bodyMarkdown !== "string" || !draft.bodyMarkdown.trim()) {
      continue;
    }
    const bundle = nonEmptyBundles[draft.bundleIndex] ?? nonEmptyBundles[0];
    if (!bundle) continue;
    const wordCount = countWords(draft.bodyMarkdown);
    const media = buildArticleMediaFromBundle(
      bundle,
      Array.isArray(draft.usedSourceIndices) ? draft.usedSourceIndices : [0],
      wordCount
    );
    out.push({
      sectionSlug: section.slug,
      sectionName: section.name,
      title: draft.title,
      subtitle: typeof draft.subtitle === "string" ? draft.subtitle : "",
      bodyMarkdown: draft.bodyMarkdown,
      wordCount,
      verificationStatus: draft.verificationStatus || "corroborated",
      verificationNote: typeof draft.verificationNote === "string" ? draft.verificationNote : "",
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

  console.log("[MiPeriódico] Revisando 6 repositorios vigilados + AnyPS5...");
  const { reports, anyps5Percent } = await inspectAllTrackedRepos(checkpoints);

  // Track which repoKeys were already covered in the latest saved edition so we don't repeat them endlessly,
  // while STILL publishing any repo with activity in the last 72h if it wasn't in the latest edition (e.g. Lichii build-410).
  const latestEditionId = recentEditions[0]?.id;
  const latestEditionRepoKeys = new Set<string>();
  if (latestEditionId) {
    const { articles: latestArts } = await getEditionWithArticles(latestEditionId);
    for (const a of latestArts) {
      if (a.repoKey) latestEditionRepoKeys.add(a.repoKey);
    }
  }

  const nowMs = Date.now();
  const repoArticles = (
    await Promise.all(
      reports.map(async (report) => {
        const latestActivityTs = Date.parse(
          report.latestRelease?.publishedAt || report.meaningfulCommits[0]?.date || ""
        );
        const isRecent72h =
          Number.isFinite(latestActivityTs) && nowMs - latestActivityTs <= 72 * 3600 * 1000;
        const missingInLatestEdition = !latestEditionRepoKeys.has(report.config.repoKey);
        const shouldReport =
          report.hasMeaningfulUpdate || (isRecent72h && missingInLatestEdition);

        const art = shouldReport ? await buildRepoArticle(ai, report) : null;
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

  const customActiveBySection = new Map<string, string[]>();
  for (const p of prefs) {
    if (p.status === "active" && !p.id.startsWith("seed-")) {
      const arr = customActiveBySection.get(p.sectionSlug) ?? [];
      arr.push(p.label);
      customActiveBySection.set(p.sectionSlug, arr);
    }
  }

  const activeSectionSlugs = new Set(
    prefs.filter((p) => p.status === "active").map((p) => p.sectionSlug)
  );

  const sectionMap = new Map(SECTIONS.map((s) => [s.slug, s]));
  const plansToRun = SECTION_SEARCH_PLANS.filter((p) =>
    activeSectionSlugs.has(p.sectionSlug)
  );

  console.log(`[MiPeriódico] Buscando fuentes reales frescas para ${plansToRun.length} secciones...`);
  const webArticlesNested = await Promise.all(
    plansToRun.map(async (plan) => {
      const sec = sectionMap.get(plan.sectionSlug);
      if (!sec) return [];
      const customLabels = customActiveBySection.get(plan.sectionSlug) ?? [];
      const queries: SectionSearchPlan["queries"] = [
        ...plan.queries,
        ...customLabels.slice(0, 2).map((lbl) => ({ q: lbl, mkt: "es-ES" as const, maxAgeDays: 5 })),
      ];
      const bundles = await Promise.all(
        queries.map((qObj) =>
          gatherVerifiedNewsForQuery(qObj.q, {
            mkt: qObj.mkt,
            extraRssUrls: qObj.extraRssUrls,
            includeYouTube: qObj.includeYouTube,
            youtubeQuery: qObj.youtubeQuery,
            maxAgeDays: qObj.maxAgeDays,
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

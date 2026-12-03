import type { SectionDefinition, TopicPreference, TrackedRepoConfig } from "./types";

export const SECTIONS: SectionDefinition[] = [
  {
    slug: "hardware-pc",
    name: "Hardware, Gráficos y Mods PC",
    shortName: "Hardware PC",
    icon: "Cpu",
    description: "AMD, NVIDIA, FSR/DLSS, tecnologías gráficas, TSMC, monitores, periféricos y modding PC.",
    editorialFocus:
      "Priorizar AMD (Ryzen/Radeon/FSR) y NVIDIA (RTX/DLSS/Ray Tracing/Path Tracing/Frame Generation explicado con rigor técnico, destacando ghosting o input lag cuando aplique). Incluir tecnologías gráficas (anisotropic filtering, culling, shaders), procesos de fabricación TSMC, monitores/paneles, teclados, ratones, conectividad, mandos y mods de PC estilo Nate Gentile. Evitar noticias menores de Intel salvo hitos importantes.",
  },
  {
    slug: "videojuegos",
    name: "Videojuegos y Rendimiento",
    shortName: "Videojuegos",
    icon: "Gamepad2",
    description: "Sagas favoritas, GTA VI en PC, optimización calidad/FPS y mods de rendimiento en Minecraft.",
    editorialFocus:
      "Cubrir lanzamientos, parches, análisis calidad/rendimiento y noticias de: GTA V y GTA VI (con foco especial en versión/rumores para PC ya que no tiene PS5), Satisfactory, The Last of Us 1 y 2, God of War, Assassin's Creed, Zelda, Mario Odyssey, Wii Sports/Party, PEAK, Raft, Hollow Knight, Silksong, Animal Well, Rocket League, Clustertruck, Hogwarts Legacy, Just Volleyball, Portal 1 y 2, Golf It, Geometry Dash, Liar's Bar, Pixel Gun 3D, Detroit: Become Human, Minecraft y Minecraft Story Mode, Stray, Forza Horizon 5 y 6, y mods de rendimiento/QOL de Minecraft (Distant Horizons, Voxy, Sodium, Lithium, C2ME).",
  },
  {
    slug: "repos-emulacion",
    name: "Emulación, Recompilaciones y GitHub",
    shortName: "Repos & Emu",
    icon: "GitBranch",
    description: "Seguimiento obligatorio de tus 6 repositorios clave, recompilaciones estáticas y emulación.",
    editorialFocus:
      "Reportar cada actualización técnica real (nunca commits triviales) de los 6 repositorios vigilados (totk-pc-recomp, AnyPS5, SavageWindRecomp, Lichii, VIctory, Longshot) más avances relevantes en recompilación estática y emulación de consolas.",
  },
  {
    slug: "ia-moviles",
    name: "IA, Móviles y Tecnología",
    shortName: "IA y Móviles",
    icon: "Sparkles",
    description: "Comparativas de modelos de IA (rendimiento/precio), Apple, Xiaomi, Samsung y Huawei.",
    editorialFocus:
      "Comparativas reales entre modelos de IA de distintas compañías evaluando rendimiento, benchmarks útiles y relación precio/calidad; además de novedades relevantes de Apple, Xiaomi, Samsung, Huawei y consolas.",
  },
  {
    slug: "espacio-motor",
    name: "Espacio y Motor",
    shortName: "Espacio/Motor",
    icon: "Rocket",
    description: "Astronomía, misiones espaciales, coches eléctricos e hiperdeportivos.",
    editorialFocus:
      "Actualidad espacial y divulgación científica (misiones, cohetes, telescopios, descubrimientos estilo Pol Bertrán o QuantumFracture) y motor a nivel divulgativo/medio enfocado en coches eléctricos e hiperdeportivos (tanto eléctricos como gasolina).",
  },
  {
    slug: "bolsa",
    name: "Bolsa Explicada",
    shortName: "Bolsa",
    icon: "TrendingUp",
    description: "Cómo va el mercado y las grandes acciones, explicado claro y sin jerga.",
    editorialFocus:
      "Resumen accesible de cómo va la bolsa (tecnológicas como NVIDIA, AMD, TSMC, Apple, índices principales) explicando cada movimiento en lenguaje llano y qué significan los conceptos básicos para alguien que no está metido en finanzas.",
  },
  {
    slug: "voleibol",
    name: "Voleibol y Zaragoza",
    shortName: "Voleibol",
    icon: "Trophy",
    description: "Competiciones FAVB, voleibol en Zaragoza y actualidad del voleibol.",
    editorialFocus:
      "Noticias de la Federación Aragonesa de Voleibol (FAVB), competiciones y clubes de Zaragoza/Aragón, y grandes novedades del voleibol nacional o internacional.",
  },
  {
    slug: "creadores-entretenimiento",
    name: "Creadores, Anime y Cine",
    shortName: "Cine & Anime",
    icon: "Clapperboard",
    description: "YouTubers/streamers seguidos, animes y sagas de cine y series.",
    editorialFocus:
      "Novedades importantes (no relleno) de: Rubius, Vegetta777, Willyrex, DaniRep, Veritasium en español, Mrwhosetheboss, EverythingProfessor, Mark Rober, RickyEdit, Ibai, QuantumFracture, Marques Brownlee, Zach's Tech Turf, Linus Tech Tips, Nate Gentile, TechSource, Date un Vlog, Let's Game It Out, WhistlinDiesel, Vicesat, Dubidubi, Gordofriki, IlloJuan, Pinwinsillo, Rincón de Varo, Jorge Marfil, Pol Bertrán. Animes: Haikyuu!!, My Hero Academia, Hunter x Hunter, Gachiakuta, One Punch Man, Attack on Titan, Vinland Saga. Cine/Series: Spider-Man, Interstellar, Oppenheimer, Project Hail Mary, MCU, Harry Potter, Hawkeye, Cómo vender drogas online (a toda pastilla), Clarence, Gumball, Doraemon.",
  },
  {
    slug: "politica",
    name: "Política (Dosis Breve)",
    shortName: "Política",
    icon: "Landmark",
    description: "Resumen puntual de actualidad política en España con foco conservador/derecha.",
    editorialFocus:
      "Dosis pequeña y directa (1 artículo breve o ninguno si no hay novedades importantes) sobre actualidad política española relevante para votantes de derecha (SALF, VOX, PP), evitando ruido sensacionalista y contrastando datos.",
  },
];

export const TRACKED_REPOS: TrackedRepoConfig[] = [
  {
    repoKey: "valentderah/totk-pc-recomp",
    platform: "github",
    owner: "valentderah",
    repo: "totk-pc-recomp",
    baseUrl: "https://api.github.com",
    htmlUrl: "https://github.com/valentderah/totk-pc-recomp",
    description: "Recompilación estática de Zelda: Tears of the Kingdom para PC (Windows/Linux x86-64 con Vulkan).",
  },
  {
    repoKey: "boykopovar/AnyPS5",
    platform: "github",
    owner: "boykopovar",
    repo: "AnyPS5",
    baseUrl: "https://api.github.com",
    htmlUrl: "https://github.com/boykopovar/AnyPS5",
    description: "Herramienta de portado automático de ejecutables de PS5 a Linux, Windows y macOS.",
    badgeUrl: "https://boykopovar.github.io/AnyPS5/badge-libraries.svg",
  },
  {
    repoKey: "Revivedx/SavageWindRecomp",
    platform: "github",
    owner: "Revivedx",
    repo: "SavageWindRecomp",
    baseUrl: "https://api.github.com",
    htmlUrl: "https://github.com/Revivedx/SavageWindRecomp",
    description: "Recompilación estática de Zelda: Breath of the Wild (Switch v1.9.0) para Windows y Linux.",
  },
  {
    repoKey: "zortos293/Lichii",
    platform: "github",
    owner: "zortos293",
    repo: "Lichii",
    baseUrl: "https://api.github.com",
    htmlUrl: "https://github.com/zortos293/Lichii",
    description: "Emulador experimental de Nintendo Switch 2.",
  },
  {
    repoKey: "Marvisak/VIctory",
    platform: "github",
    owner: "Marvisak",
    repo: "VIctory",
    baseUrl: "https://api.github.com",
    htmlUrl: "https://github.com/Marvisak/VIctory",
    description: "Proyecto experimental para ejecutar GTA VI en PC.",
  },
  {
    repoKey: "MagicBeanDev/Longshot",
    platform: "forgejo",
    owner: "MagicBeanDev",
    repo: "Longshot",
    baseUrl: "https://git.magicbean.dev/api/v1",
    htmlUrl: "https://git.magicbean.dev/MagicBeanDev/Longshot",
    description: "Recompilación nativa en Windows y Linux sin emulador (continuación de Hookshot).",
  },
];

const DEFAULT_TOPIC_SEEDS: Array<Omit<TopicPreference, "id" | "updatedAt">> = [
  { label: "AMD y NVIDIA (GPU, FSR, DLSS, Frame Gen)", sectionSlug: "hardware-pc", status: "active", priority: "high", note: "Entender tecnología gráfica; crítico con ghosting e input lag de Frame Gen." },
  { label: "Tecnologías gráficas (Ray Tracing, Path Tracing, Culling, Anisotropic)", sectionSlug: "hardware-pc", status: "active", priority: "high", note: "" },
  { label: "TSMC, monitores, paneles y periféricos", sectionSlug: "hardware-pc", status: "active", priority: "normal", note: "" },
  { label: "Mods PC (estilo Nate Gentile)", sectionSlug: "hardware-pc", status: "active", priority: "normal", note: "" },
  { label: "Intel (procesadores/noticias menores)", sectionSlug: "hardware-pc", status: "muted", priority: "low", note: "El usuario prefiere no priorizar noticias de Intel." },
  { label: "GTA VI en PC y GTA V", sectionSlug: "videojuegos", status: "active", priority: "high", note: "Esperando versión de PC; no tiene PS5." },
  { label: "Mods rendimiento Minecraft (Distant Horizons, Voxy, Sodium, Lithium, C2ME)", sectionSlug: "videojuegos", status: "active", priority: "high", note: "" },
  { label: "Sagas favoritas (Zelda, Satisfactory, TLOU, GoW, Silksong, Forza Horizon, Portal...)", sectionSlug: "videojuegos", status: "active", priority: "high", note: "Incluye equilibrio rendimiento/calidad." },
  { label: "totk-pc-recomp / AnyPS5 / SavageWindRecomp / Lichii / VIctory / Longshot", sectionSlug: "repos-emulacion", status: "active", priority: "must_track", note: "Generar noticia ante cada actualización relevante no trivial." },
  { label: "Comparativas de modelos de IA (rendimiento/precio)", sectionSlug: "ia-moviles", status: "active", priority: "high", note: "" },
  { label: "Móviles (Apple, Xiaomi, Samsung, Huawei)", sectionSlug: "ia-moviles", status: "active", priority: "normal", note: "" },
  { label: "Espacio y divulgación (Pol Bertrán, QuantumFracture)", sectionSlug: "espacio-motor", status: "active", priority: "high", note: "" },
  { label: "Coches eléctricos e hiperdeportivos (nivel bajo-medio)", sectionSlug: "espacio-motor", status: "active", priority: "normal", note: "" },
  { label: "Bolsa y acciones explicadas sin jerga", sectionSlug: "bolsa", status: "active", priority: "normal", note: "" },
  { label: "Voleibol Zaragoza y FAVB", sectionSlug: "voleibol", status: "active", priority: "high", note: "" },
  { label: "Animes (Haikyuu!!, MHA, HxH, Gachiakuta, OPM, AoT, Vinland Saga)", sectionSlug: "creadores-entretenimiento", status: "active", priority: "normal", note: "" },
  { label: "Cine y Series (Spider-Man, MCU, Project Hail Mary, Harry Potter, Interstellar...)", sectionSlug: "creadores-entretenimiento", status: "active", priority: "normal", note: "" },
  { label: "YouTubers y Streamers seguidos", sectionSlug: "creadores-entretenimiento", status: "active", priority: "normal", note: "" },
  { label: "Política España (dosis breve: SALF, VOX, PP)", sectionSlug: "politica", status: "active", priority: "low", note: "Poca cantidad; solo lo más relevante." },
];

export const SEED_TOPIC_LABELS: ReadonlySet<string> = new Set(
  DEFAULT_TOPIC_SEEDS.map((seed) => seed.label)
);

export function getDefaultTopicPreferences(): TopicPreference[] {
  const now = new Date().toISOString();
  return DEFAULT_TOPIC_SEEDS.map((seed, idx) => ({
    id: `seed-${idx + 1}`,
    ...seed,
    updatedAt: now,
  }));
}

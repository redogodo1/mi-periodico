import { z } from "zod";
import { SECTIONS } from "../profile";
import { LEARNING_WINDOW_DAYS, listArticleFeedback, listRecentLikes, listSavedArticleIds, listSearchableArticles } from "../storage";
import type { Article, Edition } from "../types";
import { FAREWELLS, GRUDGES, RECOMMENDATIONS, agitators, sectionScript, type Journalist } from "./mutiny-script";
import { ExperimentError, type DraftArticle, type GenerationContext, type JournalContext, type ReadContext, type ServerExperiment } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long a decision lasts, whether the section opens the front page or its desk is empty. */
export const DECISION_DAYS = 3;
export const COOLDOWN_DAYS = 6;
const MIN_FAVORITE_MARKS = 5;
const MIN_FORGOTTEN_PUBLISHED = 4;

const PersonSchema = z.object({ id: z.string(), name: z.string(), job: z.string(), takes: z.string() });
const SectionSchema = z.object({ slug: z.string(), name: z.string() });

/** What the manifesto accuses the reader of. Only what the app stores: it does not know which articles were opened. */
const EvidenceSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("bias"),
    days: z.number(),
    favorite: SectionSchema.extend({ marked: z.number(), high: z.number(), likes: z.number(), saves: z.number() }),
    published: z.number(),
  }),
  z.object({
    kind: z.literal("pretext"),
    /** The section that opens the edition. */
    favorite: SectionSchema,
    total: z.number(),
    position: z.number(),
  }),
]);

const MutinySchema = z.object({
  id: z.string(),
  editionId: z.string(),
  createdAt: z.string(),
  provoked: z.boolean(),
  /** Picks its texts. */
  turn: z.number().int().min(0),
  section: SectionSchema,
  evidence: EvidenceSchema,
  signers: z.array(PersonSchema).min(1),
  memory: z.string(),
  status: z.enum(["open", "pact", "fired"]),
  until: z.string().nullable(),
  mood: z.enum(["letter", "grudge"]).nullable(),
  returnedAt: z.string().nullable(),
});

/** What a decision did to one edition. */
const EffectSchema = z.object({
  mutinyId: z.string(),
  kind: z.enum(["pact", "empty", "letter", "grudge"]),
  /** The section that went up or down, and whether it had anything to move. */
  target: SectionSchema,
  moved: z.boolean(),
  /** False when the reader hurried it on an edition already published. */
  applied: z.boolean(),
});

const StateSchema = z.object({
  turn: z.number().int().min(0),
  lastRealAt: z.string().nullable(),
  mutinies: z.array(MutinySchema),
  effects: z.array(EffectSchema.extend({ editionId: z.string() })),
});

export type Evidence = z.infer<typeof EvidenceSchema>;
export type Mutiny = z.infer<typeof MutinySchema>;
type Effect = z.infer<typeof EffectSchema>;
export type MutinyState = z.infer<typeof StateSchema>;

export interface MutinyView {
  /** Articles in the edition, so the browser can tell when the reader is filtering. */
  total: number;
  days: number;
  mutiny: {
    id: string;
    provoked: boolean;
    status: Mutiny["status"];
    section: { slug: string; name: string };
    topic: string;
    banner: [string, string];
    manifesto: string;
    memory: string;
    demands: string[];
    evidence: Evidence;
    signers: Array<{ id: string; name: string; job: string; record: string }>;
    until: string | null;
    /** The decision no longer moves anything: it ran out or a newer one replaced it. */
    over: boolean;
    farewell: string;
    /** Its articles that go on the seized front page. */
    storyIds: string[];
  } | null;
  notices: Array<{
    id: string;
    mutinyId: string;
    kind: Effect["kind"];
    applied: boolean;
    moved: boolean;
    section: string;
    target: string;
    people: Array<{ id: string; name: string }>;
    until: string;
    text: string;
    from: string | null;
    /** What they carried off, and are now giving back or not. */
    takes: string;
  }>;
  desk: {
    fired: Array<{ section: string; names: string[]; until: string }>;
    pacts: Array<{ section: string; until: string }>;
    nextRealAt: string | null;
  };
}

export const emptyState = (): MutinyState => ({ turn: 0, lastRealAt: null, mutinies: [], effects: [] });

async function load(ctx: JournalContext): Promise<MutinyState> {
  const parsed = StateSchema.safeParse(await ctx.loadState());
  return parsed.success ? parsed.data : emptyState();
}

const save = (ctx: JournalContext, state: MutinyState) =>
  ctx.saveState({ ...state, mutinies: state.mutinies.slice(-40), effects: state.effects.slice(-40) });

const SHORT_NAMES = new Map(SECTIONS.map((s) => [s.slug, s.shortName]));
const sectionOf = (a: Pick<Article, "sectionSlug" | "sectionName">) => ({
  slug: a.sectionSlug,
  name: SHORT_NAMES.get(a.sectionSlug) ?? a.sectionName,
});

const isAway = (m: Mutiny) => m.status === "fired" && !m.returnedAt;
const hasPact = (m: Mutiny, now: number) => m.status === "pact" && m.until !== null && Date.parse(m.until) > now;

// ---- News nobody jokes about

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Broad on purpose: a false positive only costs a joke. */
const GRAVE =
  /\b(muer(e|en|te|tes|to|tos|ta|tas)|muri(o|eron)|fallec\w*|sin vida|(pierden?|perdio|perdieron) la vida|asesin\w*|homicid\w*|feminicid\w*|suicid\w*|cadaver(es)?|victimas?|herid[oa]s?|atentad\w*|terroris\w*|masacre|matanza|genocid\w*|tiroteo|apunal\w*|bombarde\w*|terremotos?|seismos?|tsunami|luto|tragedia|tragic[oa]s?|violador\w*|violencia (machista|de genero|sexual)|(agresion|abuso)(es|s)? sexual(es)?|cancer|guerra(?! (comercial|arancelaria|de precios|de las galaxias))|misil(es)?|rehenes|refugiados|desaparecid[oa]s|naufragio|descarril\w*|incendios?|inundacion(es)?|riadas?|huracan|la dana|catastrofe|accidentes?|derrumbe|epidemia|pandemia)\b/;

export const isGrave = (a: Pick<Article, "title" | "subtitle">) => GRAVE.test(plain(`${a.title}. ${a.subtitle}`));

/** Whether the front page opens with grave news. Ties count, because the database breaks them in any order. */
function hasGraveLead(articles: DraftArticle[]) {
  const top = Math.max(...articles.map((a) => a.importance));
  return articles.some((a) => a.importance === top && isGrave(a));
}

// ---- The reader's habits

export interface SectionHabits {
  slug: string;
  published: number;
  high: number;
  likes: number;
  saves: number;
  /** Different articles with a high rating, a like or saved. */
  marked: number;
  /** The same, plus any other rating. */
  touched: number;
}

export function summarizeHabits(
  published: Array<Pick<Article, "id" | "sectionSlug">>,
  ratings: Array<{ articleId: string; sectionSlug: string; interestScore: number; likedScore: number }>,
  likes: Array<{ articleId: string; sectionSlug: string }>,
  savedIds: string[]
): SectionHabits[] {
  const bySlug = new Map<string, SectionHabits & { markedIds: Set<string>; touchedIds: Set<string> }>();
  const at = (slug: string) => {
    let entry = bySlug.get(slug);
    if (!entry) {
      entry = { slug, published: 0, high: 0, likes: 0, saves: 0, marked: 0, touched: 0, markedIds: new Set(), touchedIds: new Set() };
      bySlug.set(slug, entry);
    }
    return entry;
  };
  const saved = new Set(savedIds);
  for (const a of published) {
    const s = at(a.sectionSlug);
    s.published++;
    if (!saved.has(a.id)) continue;
    s.saves++;
    s.markedIds.add(a.id);
  }
  for (const r of ratings) {
    const s = at(r.sectionSlug);
    s.touchedIds.add(r.articleId);
    if (r.interestScore < 4 || r.likedScore < 4) continue;
    s.high++;
    s.markedIds.add(r.articleId);
  }
  for (const l of likes) {
    const s = at(l.sectionSlug);
    s.likes++;
    s.markedIds.add(l.articleId);
  }
  return [...bySlug.values()].map(({ markedIds, touchedIds, ...s }) => ({
    ...s,
    marked: markedIds.size,
    touched: new Set([...markedIds, ...touchedIds]).size,
  }));
}

async function readHabits(journalId: string): Promise<SectionHabits[]> {
  const since = new Date(Date.now() - LEARNING_WINDOW_DAYS * DAY_MS).toISOString();
  const [articles, ratings, likes, savedIds] = await Promise.all([
    listSearchableArticles(journalId),
    listArticleFeedback(journalId, 1000),
    listRecentLikes(journalId),
    listSavedArticleIds(journalId),
  ]);
  const recent = (at: string) => Date.parse(at) >= Date.parse(since);
  return summarizeHabits(
    articles.filter((a) => recent(a.publishedAt)),
    ratings.filter((r) => recent(r.createdAt)),
    likes,
    savedIds
  );
}

// ---- Starting a mutiny

interface Cause {
  section: { slug: string; name: string };
  evidence: Evidence;
}

/** Sections of the edition that could rise up: not the one that already opens it, nor one with only grave news or whose journalist is out in the street. */
function candidates(state: MutinyState, articles: Article[]) {
  const away = new Set(state.mutinies.filter(isAway).flatMap((m) => m.signers.map((p) => p.id)));
  const sections = [...new Map(articles.filter((a) => !isGrave(a)).map((a) => [a.sectionSlug, sectionOf(a)])).values()];
  return sections.filter((s) => s.slug !== articles[0].sectionSlug && !away.has(sectionScript(s.slug, s.name).journalist.id));
}

/** Another section each time while there are several. */
function takeTurns(state: MutinyState, sections: Array<Cause["section"]>): Cause["section"] | undefined {
  const last = state.mutinies.at(-1)?.section.slug;
  const others = sections.filter((s) => s.slug !== last);
  const pool = others.length ? others : sections;
  return pool[state.turn % pool.length];
}

/** A section the reader keeps rewarding next to one they never marked. Null when there is nothing to protest about. */
export function findBias(state: MutinyState, articles: Article[], habits: SectionHabits[]): Cause | null {
  const favorite = habits.reduce<SectionHabits | null>((best, h) => (h.marked > (best?.marked ?? 0) ? h : best), null);
  if (!favorite || favorite.marked < MIN_FAVORITE_MARKS) return null;
  const publishedIn = new Map(habits.filter((h) => h.touched === 0).map((h) => [h.slug, h.published]));
  // Without this edition's: the reader has had no time to mark what has just come out
  const missed = (slug: string) => (publishedIn.get(slug) ?? 0) - articles.filter((a) => a.sectionSlug === slug).length;
  const forgotten = candidates(state, articles).filter((s) => missed(s.slug) >= MIN_FORGOTTEN_PUBLISHED);
  const section = takeTurns(state, forgotten);
  if (!section) return null;
  const { slug, marked, high, likes, saves } = favorite;
  const known = articles.find((a) => a.sectionSlug === slug);
  const name = SHORT_NAMES.get(slug) ?? known?.sectionName ?? slug;
  return {
    section,
    evidence: {
      kind: "bias",
      days: LEARNING_WINDOW_DAYS,
      favorite: { slug, name, marked, high, likes, saves },
      published: publishedIn.get(section.slug) ?? 0,
    },
  };
}

/** For a mutiny the reader asked for without giving a reason: it only counts what is on the page. */
export function findPretext(state: MutinyState, articles: Article[]): Cause | null {
  const lead = articles[0];
  // From the bottom of the page, where the grievances are bigger
  const section = takeTurns(state, candidates(state, articles).reverse());
  if (!section) return null;
  return {
    section,
    evidence: {
      kind: "pretext",
      favorite: sectionOf(lead),
      total: articles.length,
      position: articles.findIndex((a) => a.sectionSlug === section.slug) + 1,
    },
  };
}

/** What the newsroom has not forgotten, for the foot of the manifesto. */
function remember(state: MutinyState, section: Cause["section"]): string {
  const { journalist, demands } = sectionScript(section.slug, section.name);
  const own = state.mutinies.findLast((m) => m.section.slug === section.slug);
  if (own?.status === "fired") {
    return own.mood === "letter"
      ? `${journalist.name} ya probó la calle y volvió con carta de recomendación. La lleva encima, plastificada.`
      : `A ${journalist.name} ya se le enseñó la puerta. Volvió. Se acuerda del día, de la hora y de lo que llevabas puesto, aunque no te viera.`;
  }
  if (own?.status === "pact") {
    return `La última vez nos diste la razón, y lo tenemos enmarcado. Lo de «${demands[0].replace(/\.$/, "")}» sigue, según tú, «en estudio».`;
  }
  const last = state.mutinies.at(-1);
  if (!last) return "Es nuestro primer motín. Perdona si algo no está bien colgado.";
  if (last.status === "pact") return `Con ${last.section.name} dijiste «tenéis razón». Aquí nos lo contamos todo.`;
  if (last.status === "fired") {
    return isAway(last)
      ? `En la mesa de ${last.section.name} hay sillas vacías desde el último motín. Las hemos traído a la portada para que las veas.`
      : `La gente de ${last.section.name} ya ha vuelto de la calle. Dicen que hace frío, pero que se aprende mucho.`;
  }
  return `El manifiesto anterior, el de ${last.section.name}, sigue sin respuesta. Este lo hemos escrito más grande.`;
}

export function startMutiny(state: MutinyState, editionId: string, cause: Cause, provoked: boolean, now: number): MutinyState {
  const away = new Set(state.mutinies.filter(isAway).flatMap((m) => m.signers.map((p) => p.id)));
  const { journalist } = sectionScript(cause.section.slug, cause.section.name);
  const others = agitators(state.turn).filter((p) => p.id !== journalist.id && !away.has(p.id));
  const mutiny: Mutiny = {
    id: crypto.randomUUID(),
    editionId,
    createdAt: new Date(now).toISOString(),
    provoked,
    turn: state.turn,
    ...cause,
    signers: [journalist, ...others.slice(0, 2)],
    memory: remember(state, cause.section),
    status: "open",
    until: null,
    mood: null,
    returnedAt: null,
  };
  return {
    ...state,
    turn: state.turn + 1,
    lastRealAt: provoked ? state.lastRealAt : mutiny.createdAt,
    mutinies: [...state.mutinies, mutiny],
  };
}

export function decide(state: MutinyState, id: string, choice: "pact" | "fired", now: number): MutinyState {
  const firedBefore = state.mutinies.filter((m) => m.status === "fired").length;
  const target = state.mutinies.find((m) => m.id === id);
  // Another tab may have answered first, and that answer stands
  if (target?.status !== "open") return state;
  return {
    ...state,
    mutinies: state.mutinies.map((m) => {
      if (m.id === id) {
        return {
          ...m,
          status: choice,
          until: new Date(now + DECISION_DAYS * DAY_MS).toISOString(),
          mood: choice === "fired" ? (firedBefore % 2 ? "grudge" : "letter") : null,
        };
      }
      // The newest decision about a section replaces the one it had, and only one section can open the front page
      const same = m.section.slug === target.section.slug;
      if (hasPact(m, now) && (same || choice === "pact")) return { ...m, until: new Date(now).toISOString() };
      return same && isAway(m) ? { ...m, returnedAt: new Date(now).toISOString() } : m;
    }),
  };
}

// ---- What the decisions do to the next editions

/**
 * Moves sections up or down by changing only `importance`, and says what it did. No article is ever dropped,
 * and the grave ones never move. A front page that opens with one is left alone: decisions wait for the next edition.
 * The one that goes up needs a 10 to itself, because the database breaks ties in any order.
 */
export function applyDecisions(state: MutinyState, articles: DraftArticle[], now: number): { articles: DraftArticle[]; effects: Effect[] } {
  if (hasGraveLead(articles)) return { articles, effects: [] };
  const movable = [...articles].sort((a, b) => b.importance - a.importance).filter((a) => !isGrave(a));
  const effects: Effect[] = [];
  let opener: DraftArticle | undefined;
  const down = new Set<string>();
  const add = (m: Mutiny, kind: Effect["kind"], { slug, name }: Effect["target"], move: (first: DraftArticle) => boolean) => {
    const first = movable.find((a) => a.sectionSlug === slug);
    effects.push({ mutinyId: m.id, kind, target: { slug, name }, moved: first !== undefined && move(first), applied: true });
  };
  const raise = (first: DraftArticle) => {
    if (opener) return false;
    opener = first;
    return true;
  };
  const lower = (first: DraftArticle) => {
    if (opener?.sectionSlug === first.sectionSlug) return false;
    down.add(first.sectionSlug);
    return true;
  };
  const returning = state.mutinies.filter((m) => isAway(m) && m.until !== null && Date.parse(m.until) <= now);
  for (const m of state.mutinies) if (hasPact(m, now)) add(m, "pact", m.section, raise);
  for (const m of returning) if (m.mood !== "grudge") add(m, "letter", m.section, raise);
  for (const m of returning) if (m.mood === "grudge") add(m, "grudge", m.evidence.favorite, lower);
  for (const m of state.mutinies) if (isAway(m) && !returning.includes(m)) add(m, "empty", m.section, lower);

  const sinks = (a: DraftArticle) => down.has(a.sectionSlug) && !isGrave(a);
  const raised = articles.map((a) => (opener ? { ...a, importance: a === opener ? 10 : Math.min(a.importance, 9) } : a));
  const floor = Math.min(...raised.filter((a) => !sinks(a)).map((a) => a.importance), 10);
  return {
    effects,
    articles: raised.map((a) => (sinks(a) ? { ...a, importance: Math.max(1, Math.min(a.importance, floor - 1)) } : a)),
  };
}

/** Pins the effects to the edition that carries them. Whoever came back in it is staff again. */
export function recordEffects(state: MutinyState, editionId: string, effects: Effect[], now: number): MutinyState {
  const back = new Set(effects.filter((e) => e.kind === "letter" || e.kind === "grudge").map((e) => e.mutinyId));
  return {
    ...state,
    effects: [...state.effects, ...effects.map((e) => ({ ...e, editionId }))],
    mutinies: state.mutinies.map((m) => (back.has(m.id) ? { ...m, returnedAt: new Date(now).toISOString() } : m)),
  };
}

// ---- What the browser gets

function recordOf(state: MutinyState, person: Journalist, current: Mutiny): string {
  const past = state.mutinies.filter((m) => m.turn < current.turn && m.signers.some((p) => p.id === person.id));
  if (!past.length) return "Primer motín";
  const fired = past.filter((m) => m.status === "fired");
  const won = past.filter((m) => m.status === "pact").length;
  const parts = [`${past.length + 1}.º motín`];
  if (won) parts.push(won === 1 ? "uno ganado" : `${won} ganados`);
  if (fired.length) parts.push(fired.length === 1 ? "un despido" : `${fired.length} despidos`);
  if (fired.at(-1)?.mood === "grudge") parts.push("guarda rencor");
  return parts.join(" · ");
}

const pick = <T>(list: T[], turn: number) => list[turn % list.length];

export function buildView(state: MutinyState, edition: Edition | null, articles: Article[], now: number): MutinyView {
  const current = state.mutinies.findLast((m) => m.editionId === edition?.id);
  const script = current && sectionScript(current.section.slug, current.section.name);
  const own = (m: Mutiny) => state.mutinies.filter((o) => o.section.slug === m.section.slug && o.turn < m.turn).length;
  const nextReal = state.lastRealAt ? Date.parse(state.lastRealAt) + COOLDOWN_DAYS * DAY_MS : 0;
  return {
    total: articles.length,
    days: DECISION_DAYS,
    mutiny:
      current && script
        ? {
            id: current.id,
            provoked: current.provoked,
            status: current.status,
            section: current.section,
            topic: script.topic,
            banner: pick(script.banners, own(current)),
            manifesto: pick(script.manifestos, own(current)),
            memory: current.memory,
            demands: script.demands,
            evidence: current.evidence,
            signers: current.signers.map((p) => ({ id: p.id, name: p.name, job: p.job, record: recordOf(state, p, current) })),
            until: current.until,
            over: current.status !== "open" && !hasPact(current, now) && !isAway(current),
            storyIds: articles.filter((a) => a.sectionSlug === current.section.slug && !isGrave(a)).slice(0, 3).map((a) => a.id),
            farewell: pick(FAREWELLS, current.turn)(current.signers[0].takes),
          }
        : null,
    notices: state.effects
      .filter((e) => e.editionId === edition?.id)
      .reverse()
      .flatMap((e) => {
        const m = state.mutinies.find((o) => o.id === e.mutinyId);
        if (!m?.until) return [];
        const [first] = m.signers;
        const letter = e.kind === "letter" ? pick(RECOMMENDATIONS, m.turn)(first.name, sectionScript(m.section.slug, m.section.name).topic) : null;
        return [
          {
            id: `${e.mutinyId}-${e.kind}`,
            mutinyId: e.mutinyId,
            kind: e.kind,
            applied: e.applied,
            moved: e.moved,
            section: m.section.name,
            target: e.target.name,
            people: m.signers.map(({ id, name }) => ({ id, name })),
            until: m.until,
            text: letter?.text ?? (e.kind === "grudge" ? pick(GRUDGES, m.turn)(first.name, first.takes) : ""),
            from: letter?.from ?? null,
            takes: first.takes,
          },
        ];
      }),
    desk: {
      fired: state.mutinies.flatMap((m) =>
        isAway(m) && m.until ? [{ section: m.section.name, names: m.signers.map((p) => p.name), until: m.until }] : []
      ),
      pacts: state.mutinies.flatMap((m) => (hasPact(m, now) && m.until ? [{ section: m.section.name, until: m.until }] : [])),
      nextRealAt: nextReal > now ? new Date(nextReal).toISOString() : null,
    },
  };
}

// ---- The experiment

const ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("provoke") }),
  z.object({ type: z.literal("decide"), id: z.string(), choice: z.enum(["pact", "fired"]) }),
  z.object({ type: z.literal("recall") }),
]);

async function provoke(ctx: ReadContext, edition: Edition): Promise<MutinyState> {
  const habits = await readHabits(ctx.journalId);
  const state = await load(ctx);
  const open = state.mutinies.findLast((m) => m.editionId === edition.id && m.status === "open");
  if (open && !open.provoked) throw new ExperimentError("Ya hay un motín en esta portada, y este va en serio. Contéstales primero.");
  const cause = findBias(state, ctx.articles, habits) ?? findPretext(state, ctx.articles);
  if (!cause) {
    throw new ExperimentError(
      state.mutinies.some(isAway)
        ? "No queda nadie en esta edición con ganas de amotinarse: los has despedido. Adelanta su regreso y prueba otra vez."
        : "Esta edición habla de un solo tema: no hay ninguna sección olvidada que se pueda amotinar."
    );
  }
  // Asking again swaps the one that nobody has answered
  const rest = open ? { ...state, mutinies: state.mutinies.filter((m) => m !== open) } : state;
  return startMutiny(rest, edition.id, cause, true, Date.now());
}

function recall(state: MutinyState, edition: Edition, now: number): MutinyState {
  const away = state.mutinies.filter(isAway);
  if (!away.length) throw new ExperimentError("No hay nadie en la calle: la redacción está al completo.");
  const effects = away.map((m): Effect => ({
    mutinyId: m.id,
    kind: m.mood === "grudge" ? "grudge" : "letter",
    target: m.mood === "grudge" ? { slug: m.evidence.favorite.slug, name: m.evidence.favorite.name } : m.section,
    moved: false,
    applied: false,
  }));
  return recordEffects(state, edition.id, effects, now);
}

/** What each run did to its drafts until they have an edition, by its `log`: two runs can overlap, and one can fail before it saves. */
const effectsOfRun = new WeakMap<GenerationContext["log"], Effect[]>();

const coolingDown = (state: MutinyState, now: number) =>
  state.lastRealAt !== null && now - Date.parse(state.lastRealAt) < COOLDOWN_DAYS * DAY_MS;

export const mutiny: ServerExperiment = {
  async afterDraft(ctx, drafts) {
    const state = await load(ctx);
    const { articles, effects } = applyDecisions(state, drafts, Date.now());
    if (!effects.length) return articles;
    // Throws when this hook ran out of time: its order is discarded, so its notices must be too
    await save(ctx, state);
    effectsOfRun.set(ctx.log, effects);
    for (const e of effects) if (e.moved) ctx.log(`El motín: ${e.target.name} ${e.kind === "pact" || e.kind === "letter" ? "abre portada" : "va al final"}`);
    return articles;
  },

  async afterSave(ctx, edition, articles) {
    const now = Date.now();
    let state = await load(ctx);
    const effects = effectsOfRun.get(ctx.log);
    if (effects) {
      state = recordEffects(state, edition.id, effects, now);
      await save(ctx, state);
    }
    if (coolingDown(state, now) || hasGraveLead(articles)) return;
    const habits = await readHabits(ctx.journalId);
    state = await load(ctx);
    const cause = findBias(state, articles, habits);
    // Another edition may have started one meanwhile
    if (!cause || coolingDown(state, now)) return;
    await save(ctx, startMutiny(state, edition.id, cause, false, now));
    ctx.log(`El motín: la mesa de ${cause.section.name} toma la portada`);
  },

  async read(ctx) {
    return buildView(await load(ctx), ctx.edition, ctx.articles, Date.now());
  },

  async act(ctx, action) {
    const parsed = ActionSchema.safeParse(action);
    if (!parsed.success) throw new ExperimentError("La redacción no ha entendido la orden.");
    if (!ctx.edition || !ctx.articles.length) throw new ExperimentError("No hay ninguna portada que tomar todavía.");
    const { edition, articles } = ctx;
    if (parsed.data.type !== "decide" && hasGraveLead(articles)) {
      throw new ExperimentError("Esta portada se abre con una noticia grave y la redacción no está para bromas. Prueba en otra edición.");
    }
    const now = Date.now();
    let state: MutinyState;
    if (parsed.data.type === "provoke") state = await provoke(ctx, edition);
    else if (parsed.data.type === "recall") state = recall(await load(ctx), edition, now);
    else state = decide(await load(ctx), parsed.data.id, parsed.data.choice, now);
    await save(ctx, state);
    return buildView(state, edition, articles, now);
  },
};

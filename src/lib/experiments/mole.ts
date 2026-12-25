import { randomUUID } from "node:crypto";
import { z } from "zod";
import { scheduledPublishAt } from "../publish-time";
import type { Article, Edition } from "../types";
import { applyPatch, findTargets, isSuspect, listFigures, seal, webSources, type Target } from "./mole-figures";
import { CHAPTERS, NO_TARGET_LINES, QUIET_LINES } from "./mole-story";
import { ExperimentError, type JournalContext, type ReadContext, type ServerExperiment } from "./types";

const MAX_TRIES = 3;
const LINEUP_SIZE = 5;
const MIN_LINEUP = 3;
const MIN_DAYS_BETWEEN = 7;
const HOUR_MS = 3_600_000;
const TEST_MS = 2 * HOUR_MS;
/** How long a correction also shows on the editions that came after. */
const CORRECTION_MS = 24 * HOUR_MS;
/** Of each kind, so many tests cannot push out the real game that starts the weekly wait. */
const KEPT_GAMES = 6;

const SourceSchema = z.object({ title: z.string(), url: z.string() });
const AccusationSchema = z.object({
  articleId: z.string(),
  title: z.string(),
  at: z.number(),
  figure: z.string(),
  /** "close" is the right article with the wrong figure. */
  verdict: z.enum(["absolved", "close", "guilty"]),
});

// The article in the database is never touched: the lie lives only here, next to the truth it replaces
const GameSchema = z.object({
  id: z.string(),
  test: z.boolean(),
  chapter: z.number().int().min(0),
  editionId: z.string(),
  editionDate: z.string(),
  articleId: z.string(),
  articleTitle: z.string(),
  sources: z.array(SourceSchema),
  at: z.number().int().min(0),
  original: z.string().min(1),
  fake: z.string().min(1),
  unit: z.string(),
  before: z.string(),
  after: z.string(),
  lineup: z.array(z.string()),
  openedAt: z.number(),
  closesAt: z.number(),
  closedAt: z.number().nullable(),
  result: z.enum(["caught", "outOfTries", "surrendered", "expired"]).nullable(),
  accusations: z.array(AccusationSchema),
});
const StateSchema = z.object({
  games: z.array(GameSchema),
  caught: z.number().int(),
  escaped: z.number().int(),
  streak: z.number().int(),
  /** Tests follow the story on their own, so they do not skip chapters of the real one. */
  tests: z.number().int(),
});

type Game = z.infer<typeof GameSchema>;
export type MoleState = z.infer<typeof StateSchema>;
type Result = NonNullable<Game["result"]>;

const ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("infiltrate") }),
  z.object({ type: z.literal("accuse"), gameId: z.string(), articleId: z.string(), at: z.number().int().min(0) }),
  z.object({ type: z.literal("surrender"), gameId: z.string() }),
  /** The game ran out of time with the page open. */
  z.object({ type: z.literal("settle") }),
]);

export interface MoleOpenGame {
  id: string;
  test: boolean;
  closesAt: number;
  chapter: { number: number; title: string; note: string; gossip: string };
  triesLeft: number;
  lineup: { id: string; title: string; section: string }[];
  accusations: z.infer<typeof AccusationSchema>[];
  /** The swap, scrambled with the id of its article. */
  sealed: string;
}

export interface MoleCorrection {
  id: string;
  test: boolean;
  result: Result;
  articleId: string;
  articleTitle: string;
  /** Whether its article is in the edition on screen, so it can be opened. */
  onScreen: boolean;
  editionDate: string;
  before: string;
  original: string;
  fake: string;
  unit: string;
  after: string;
  sources: z.infer<typeof SourceSchema>[];
  /** What the mole says as it leaves. */
  farewell: string;
}

export interface MoleView {
  open: MoleOpenGame | null;
  /** The mole is loose, but in another edition. */
  elsewhere: { editionDate: string; test: boolean } | null;
  corrections: MoleCorrection[];
  score: { caught: number; escaped: number; streak: number };
  quietLine: string;
  /** First day the weekly mole may come back, or null when it may come any morning. */
  nextDate: string | null;
}

const EMPTY: MoleState = { games: [], caught: 0, escaped: 0, streak: 0, tests: 0 };

async function load(ctx: JournalContext): Promise<MoleState> {
  const parsed = StateSchema.safeParse(await ctx.loadState());
  return parsed.success ? parsed.data : structuredClone(EMPTY);
}

function close(state: MoleState, game: Game, result: Result, at: number) {
  game.result = result;
  game.closedAt = at;
  if (game.test) return;
  if (result === "caught") {
    state.caught += 1;
    state.streak += 1;
  } else {
    state.escaped += 1;
    state.streak = 0;
  }
}

/** Closes what ran out of time. `read` repeats it on every load without saving, and the next action keeps it. */
export function settle(state: MoleState, now: number): MoleState {
  for (const game of state.games) {
    if (!game.result && now >= game.closesAt) close(state, game, "expired", game.closesAt);
  }
  return state;
}

const DAY_MS = 24 * HOUR_MS;
const dayAfter = (date: string, days: number) => new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
const lastRealDate = (state: MoleState) => state.games.filter((g) => !g.test).map((g) => g.editionDate).sort().pop() ?? null;

function shuffled<T>(items: T[], random: () => number): T[] {
  return items.map((item) => [random(), item] as const).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
}

/** So "**35 fps**" in one article matches "35 FPS" in another. */
const squash = (text: string) => text.replace(/[*\s]/g, "").toLowerCase();

/** Picks the lie and the line-up of an edition. Null when no article is fit, or there are too few to hide among. */
export function pickMole(
  articles: Article[],
  used: Pick<Target, "articleId" | "at">[] = [],
  random: () => number = Math.random
): { target: Target; lineup: string[] } | null {
  const suspects = articles.filter(isSuspect);
  if (suspects.length < MIN_LINEUP) return null;
  const targets = suspects.flatMap((article) =>
    findTargets(article, random).filter(
      // The same figure in another article would unmask the mole without opening a source
      (t) => !articles.some((other) => other.id !== article.id && squash([other.title, other.subtitle, other.bodyMarkdown].join("\n")).includes(squash(t.original + t.unit)))
    )
  );
  const fresh = targets.filter((t) => !used.some((u) => u.articleId === t.articleId && u.at === t.at));
  const pool = fresh.length ? fresh : targets;
  if (!pool.length) return null;
  // First the article and then its figure, so one full of figures is not the usual suspect
  const guilty = shuffled([...new Set(pool.map((t) => t.articleId))], random)[0];
  const target = shuffled(pool.filter((t) => t.articleId === guilty), random)[0];
  const others = shuffled(suspects.filter((a) => a.id !== guilty), random).slice(0, LINEUP_SIZE - 1);
  const ids = new Set([guilty, ...others.map((a) => a.id)]);
  return { target, lineup: suspects.filter((a) => ids.has(a.id)).map((a) => a.id) };
}

function openGame(state: MoleState, edition: Edition, articles: Article[], test: boolean, now: number, closesAt: number): boolean {
  const pick = pickMole(articles, state.games);
  if (!pick) return false;
  const article = articles.find((a) => a.id === pick.target.articleId)!;
  const { articleId, at, original, fake, unit, before, after } = pick.target;
  const game: Game = {
    id: randomUUID(),
    test,
    chapter: (test ? state.tests : state.caught + state.escaped) % CHAPTERS.length,
    editionId: edition.id,
    editionDate: edition.editionDate,
    articleId,
    articleTitle: article.title,
    sources: webSources(article).slice(0, 3).map(({ title, url }) => ({ title, url })),
    at, original, fake, unit, before, after,
    lineup: pick.lineup,
    openedAt: now,
    closesAt,
    closedAt: null,
    result: null,
    accusations: [],
  };
  if (test) state.tests += 1;
  // One game at a time. A test left half way ends here, so its lie gets a correction too
  for (const g of state.games) if (!g.result) close(state, g, "expired", now);
  const kept = [...state.games, game];
  state.games = [...kept.filter((g) => !g.test).slice(-KEPT_GAMES), ...kept.filter((g) => g.test).slice(-KEPT_GAMES)];
  return true;
}

const toCorrection = (g: Game, editionId: string): MoleCorrection => ({
  id: g.id,
  test: g.test,
  result: g.result!,
  articleId: g.articleId,
  articleTitle: g.articleTitle,
  onScreen: g.editionId === editionId,
  editionDate: g.editionDate,
  before: g.before,
  original: g.original,
  fake: g.fake,
  unit: g.unit,
  after: g.after,
  sources: g.sources,
  farewell: CHAPTERS[g.chapter % CHAPTERS.length][g.result === "caught" ? "caught" : "escaped"],
});

function view(state: MoleState, edition: Edition | null, articles: Article[], now: number): MoleView {
  const running = state.games.find((g) => !g.result);
  const guilty = running && articles.find((a) => a.id === running.articleId);
  let open: MoleOpenGame | null = null;
  // Without its article, or with another text in it, there is no lie to announce
  if (running && edition?.id === running.editionId && guilty?.bodyMarkdown.startsWith(running.original, running.at)) {
    const { title, note, gossip } = CHAPTERS[running.chapter % CHAPTERS.length];
    open = {
      id: running.id,
      test: running.test,
      closesAt: running.closesAt,
      chapter: { number: running.chapter + 1, title, note, gossip },
      triesLeft: MAX_TRIES - running.accusations.length,
      lineup: articles.filter((a) => running.lineup.includes(a.id)).map((a) => ({ id: a.id, title: a.title, section: a.sectionName })),
      accusations: running.accusations,
      sealed: seal(running, running.articleId),
    };
  }

  const latest = (games: Game[]) => games.at(-1);
  const closed = state.games.filter((g) => g.result);
  const corrections = [
    // A real one stays with its edition, and both follow the reader for a day
    latest(closed.filter((g) => !g.test && (g.editionId === edition?.id || now - g.closedAt! < CORRECTION_MS))),
    latest(closed.filter((g) => g.test && now - g.closedAt! < CORRECTION_MS)),
  ].filter((g) => g !== undefined);

  const last = lastRealDate(state);
  const next = last && dayAfter(last, MIN_DAYS_BETWEEN);
  const day = edition ? Math.floor(Date.parse(edition.editionDate) / DAY_MS) + (edition.slot === "evening" ? 3 : 0) : 0;
  return {
    open,
    elsewhere: running && !open && running.editionId !== edition?.id ? { editionDate: running.editionDate, test: running.test } : null,
    corrections: corrections.map((g) => toCorrection(g, edition?.id ?? "")),
    score: { caught: state.caught, escaped: state.escaped, streak: state.streak },
    quietLine: QUIET_LINES[day % QUIET_LINES.length],
    nextDate: next && Date.parse(next) > now ? next : null,
  };
}

function act({ edition, articles }: ReadContext, state: MoleState, raw: unknown, now: number) {
  const parsed = ActionSchema.safeParse(raw);
  if (!parsed.success) throw new ExperimentError("El topo no entiende esa orden.");
  const action = parsed.data;
  const running = state.games.find((g) => !g.result);

  if (action.type === "settle") return;
  if (action.type === "infiltrate") {
    if (!edition) throw new ExperimentError("No hay edición en la que esconderse. El topo espera.");
    if (running && !running.test) throw new ExperimentError("Ya hay un topo de verdad dentro. Caben muchos túneles, pero solo un topo.");
    if (!openGame(state, edition, articles, true, now, now + TEST_MS)) {
      throw new ExperimentError(`${NO_TARGET_LINES[Math.floor(Math.random() * NO_TARGET_LINES.length)]} Prueba con otra edición.`);
    }
    return;
  }

  // An old tab, or time ran out between the click and here: the answer already shows how it ended
  if (!running || running.id !== action.gameId || running.editionId !== edition?.id) return;
  if (action.type === "surrender") return close(state, running, "surrendered", now);

  const article = articles.find((a) => a.id === action.articleId && running.lineup.includes(a.id));
  if (!article) throw new ExperimentError("Esa noticia no está entre las sospechosas.");
  const isGuilty = article.id === running.articleId;
  const drawn = isGuilty ? applyPatch(article.bodyMarkdown, running) : article.bodyMarkdown;
  const figure = listFigures(drawn).find((f) => f.at === action.at);
  if (!figure) throw new ExperimentError("Señala una cifra de la noticia.");
  if (running.accusations.some((a) => a.articleId === article.id && a.at === figure.at)) {
    throw new ExperimentError("Esa cifra ya la interrogaste. Es inocente.");
  }
  const verdict = !isGuilty ? "absolved" : figure.at === running.at ? "guilty" : "close";
  running.accusations.push({ articleId: article.id, title: article.title, at: figure.at, figure: `${figure.text} ${figure.unit}`, verdict });
  if (verdict === "guilty") close(state, running, "caught", now);
  else if (running.accusations.length >= MAX_TRIES) close(state, running, "outOfTries", now);
}

export const mole: ServerExperiment = {
  async afterSave(ctx, edition, articles) {
    // Only in the morning, so there is a day to hunt it before the evening edition
    if (edition.slot !== "morning") return;
    const now = Date.now();
    const state = settle(await load(ctx), now);
    const last = lastRealDate(state);
    if (last && Date.parse(edition.editionDate) < Date.parse(dayAfter(last, MIN_DAYS_BETWEEN))) return;
    const closesAt = scheduledPublishAt("evening", edition.editionDate).getTime();
    if (closesAt - now < TEST_MS) return;
    if (!openGame(state, edition, articles, false, now, closesAt)) {
      ctx.log("El topo: ninguna noticia servía para esconder un dato, edición limpia");
      return;
    }
    await ctx.saveState(state);
    ctx.log("El topo: infiltrado en una noticia, con aviso en portada hasta las 18:40");
  },
  async read(ctx) {
    const now = Date.now();
    return view(settle(await load(ctx), now), ctx.edition, ctx.articles, now);
  },
  async act(ctx, action) {
    const now = Date.now();
    const state = settle(await load(ctx), now);
    act(ctx, state, action, now);
    await ctx.saveState(state);
    return view(state, ctx.edition, ctx.articles, now);
  },
};

import { z } from "zod";
import { getEditionWithArticles, listEditions } from "../storage";
import type { Article, Edition } from "../types";
import { SHAPE_IDS, pickLook, type Look, type ShapeData } from "./shape-rules";
import { ExperimentError, type JournalContext, type ReadContext, type ServerExperiment } from "./types";

const EDITIONS = 14;
const MAX_STORED = 40;

const LookSchema = z.enum([...SHAPE_IDS, "classic"]);
const LooksSchema = z.record(z.string(), LookSchema).catch({});
const StateSchema = z.object({ settled: LooksSchema, tried: LooksSchema }).catch({ settled: {}, tried: {} });
const ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("settle") }),
  z.object({ type: z.literal("try"), look: LookSchema.nullable() }),
]);
type State = z.infer<typeof StateSchema>;

const loadState = async (ctx: JournalContext): Promise<State> => StateSchema.parse(await ctx.loadState());
const newest = (looks: Record<string, Look>) => Object.fromEntries(Object.entries(looks).slice(-MAX_STORED));

/**
 * The looks from this edition back to the last stored one. An edition can't repeat the look of the one
 * before, so they depend on each other; storing them keeps each edition's look when old ones are deleted.
 */
async function resolveLooks(journalId: string, edition: Edition, articles: Article[], settled: State["settled"]) {
  const editions = await listEditions(journalId, EDITIONS);
  const from = editions.findIndex((e) => e.id === edition.id);
  if (from < 0) return { [edition.id]: pickLook(articles, []) };
  const until = editions.findIndex((e, i) => i >= from && settled[e.id]);
  const open = editions.slice(from, until < 0 ? undefined : until);
  const contents = await Promise.all(
    open.map((e) => (e.id === edition.id ? articles : getEditionWithArticles(journalId, e.id).then((r) => r.articles)))
  );
  const looks: Record<string, Look> = {};
  const recent = until < 0 ? [] : editions.slice(until, until + 2).flatMap((e) => settled[e.id] ?? []);
  for (let i = open.length - 1; i >= 0; i--) {
    looks[open[i].id] = pickLook(contents[i], recent);
    recent.unshift(looks[open[i].id]);
  }
  return looks;
}

async function describe(ctx: ReadContext, state: State): Promise<ShapeData | null> {
  const { edition, articles } = ctx;
  if (!edition) return null;
  const settled = state.settled[edition.id];
  return {
    editionId: edition.id,
    total: articles.length,
    auto: settled ?? (await resolveLooks(ctx.journalId, edition, articles, state.settled))[edition.id],
    tried: state.tried[edition.id] ?? null,
    unsettled: !settled,
  };
}

async function settle(ctx: JournalContext, state: State, edition: Edition, articles: Article[]): Promise<State> {
  const looks = await resolveLooks(ctx.journalId, edition, articles, state.settled);
  const next = { ...state, settled: newest({ ...state.settled, ...looks }) };
  await ctx.saveState(next);
  return next;
}

export const shape: ServerExperiment = {
  async afterSave(ctx, edition, articles) {
    await settle(ctx, await loadState(ctx), edition, articles);
  },

  async read(ctx) {
    return describe(ctx, await loadState(ctx));
  },

  async act(ctx, action) {
    const parsed = ActionSchema.safeParse(action);
    if (!parsed.success) throw new ExperimentError("No entiendo esa forma.");
    if (!ctx.edition) throw new ExperimentError("Todavía no hay ninguna edición a la que cambiarle la forma.");
    const state = await loadState(ctx);
    if (parsed.data.type === "settle") {
      return describe(ctx, state.settled[ctx.edition.id] ? state : await settle(ctx, state, ctx.edition, ctx.articles));
    }
    const { [ctx.edition.id]: _, ...others } = state.tried;
    const next = { ...state, tried: parsed.data.look ? newest({ ...others, [ctx.edition.id]: parsed.data.look }) : others };
    await ctx.saveState(next);
    return describe(ctx, next);
  },
};

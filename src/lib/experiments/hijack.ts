import { z } from "zod";
import { getJournal } from "../storage";
import type { Article, Edition } from "../types";
import { finesFor, gangHijack } from "./hijack-gang";
import { LIMITS, MAX_TRIES, PAPERS, SCENES, type HijackView, type Target } from "./hijack-shared";
import {
  answerHijack, cleanLine, endHijack, normalizeAnswer, PickSchema, readState, showsAftermath, startHijack,
  type Hijack, type HijackPlan, type HijackState,
} from "./hijack-state";
import { listTargets, takeFrontPage } from "./hijack-target";
import { ExperimentError, type ReadContext, type ServerExperiment } from "./types";

const line = (max: number, min = 1) => z.string().max(max * 2).transform(cleanLine).pipe(z.string().min(min).max(max));

const ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("look") }),
  z.object({ type: z.literal("rehearse") }),
  // They name the hijack, so an old tab cannot spend the tries of a newer one
  z.object({ type: z.literal("answer"), id: z.string(), text: line(LIMITS.answer * 2) }),
  z.object({ type: z.literal("pay"), id: z.string(), fine: z.number().int().min(0).max(2) }),
  z.object({ type: z.literal("police"), id: z.string() }),
  z.object({ type: z.literal("dismiss"), id: z.string() }),
  z.object({
    type: z.literal("hijack"),
    victimId: z.string().max(64),
    headline: line(LIMITS.headline, 3),
    note: line(LIMITS.note, 0),
    pick: PickSchema,
    scene: z.enum(SCENES),
    paper: z.enum(PAPERS),
    question: line(LIMITS.question, 3),
    answer: line(LIMITS.answer),
  }),
]);

/** A rehearsal is about the edition it started on. A real one holds the newest and those that come after. */
function covers(hijack: Hijack, edition: Edition | null): boolean {
  if (!edition) return false;
  return edition.id === hijack.editionId || (!hijack.rehearsal && Date.parse(edition.createdAt) > hijack.at);
}

export function pinnedArticle(pick: Hijack["pick"], articles: Article[]): Article | null {
  const least = articles.at(-1) ?? null;
  if (pick.kind === "section") return articles.findLast((a) => a.sectionSlug === pick.slug) ?? least;
  if (pick.kind === "shortest") return articles.reduce((a, b) => (b.wordCount < a.wordCount ? b : a), articles[0]) ?? null;
  return least;
}

async function view(ctx: ReadContext, state: HijackState, now: number): Promise<HijackView> {
  const { current, last } = state;
  const self: Target = {
    id: ctx.journalId,
    name: "Tu propia portada",
    self: true,
    status: current && !current.rehearsal ? "busy" : "free",
    leftMs: 0,
    report: null,
  };
  return {
    captive: current && covers(current, ctx.edition)
      ? {
          id: current.id,
          byName: current.byName,
          rehearsal: current.rehearsal,
          headline: current.headline,
          note: current.note,
          pinnedId: pinnedArticle(current.pick, ctx.articles)?.id ?? null,
          scene: current.scene,
          paper: current.paper,
          question: current.question,
          leftMs: current.endsAt - now,
          triesLeft: MAX_TRIES - current.misses,
          fines: finesFor(current.id),
        }
      : null,
    aftermath: !current && last && showsAftermath(state, now)
      ? { id: last.id, by: last.by, byName: last.byName, rehearsal: last.rehearsal, outcome: last.outcome, confession: last.confession }
      : null,
    targets: [...(await listTargets(ctx.journalId, now)), self],
  };
}

function rehearse(state: HijackState, plan: Omit<HijackPlan, "by" | "rehearsal" | "editionId">, edition: Edition | null, now: number) {
  if (state.current && !state.current.rehearsal) {
    throw new ExperimentError("Nada de ensayos: tu portada está secuestrada de verdad.");
  }
  if (!edition) throw new ExperimentError("Sin edición no hay portada que secuestrar.");
  return startHijack(state, { ...plan, by: null, rehearsal: true, editionId: edition.id }, now);
}

export const hijack: ServerExperiment = {
  async read(ctx) {
    const now = Date.now();
    return view(ctx, readState(await ctx.loadState(), now), now);
  },

  async act(ctx, input) {
    const parsed = ActionSchema.safeParse(input);
    if (!parsed.success) throw new ExperimentError("A esa nota le falta algo, o le sobran letras.");
    const action = parsed.data;
    const now = Date.now();
    let state = readState(await ctx.loadState(), now);

    if (action.type === "look") return view(ctx, state, now);
    if (action.type === "rehearse") {
      const gang = gangHijack(state.rehearsals, ctx.articles);
      if (!gang) throw new ExperimentError("La banda no encuentra nada que secuestrar en esta edición.");
      state = { ...rehearse(state, gang, ctx.edition, now), rehearsals: state.rehearsals + 1 };
    } else if (action.type === "hijack") {
      const { type: _, victimId, answer, ...demands } = action;
      if (!normalizeAnswer(answer)) throw new ExperimentError("La respuesta necesita al menos una letra o un número.");
      const plan = { ...demands, answers: [answer] };
      if (victimId !== ctx.journalId) {
        await takeFrontPage(ctx.journalId, victimId, plan, now);
        return view(ctx, state, now);
      }
      const byName = (await getJournal(ctx.journalId))?.name ?? "Tu propio periódico";
      state = rehearse(state, { ...plan, byName }, ctx.edition, now);
    } else if (action.type === "dismiss") {
      if (state.last?.id === action.id) state = { ...state, last: { ...state.last, dismissed: true } };
    } else if (state.current?.id === action.id) {
      if (action.type === "answer") state = answerHijack(state, action.text, now);
      if (action.type === "pay") state = endHijack(state, "paid", now, finesFor(action.id)[action.fine]);
      if (action.type === "police") state = endHijack(state, "police", now);
    }

    await ctx.saveState(state);
    return view(ctx, state, now);
  },
};

import { z } from "zod";
import { HIJACK_HOURS, MAX_TRIES, REHEARSAL_MINUTES, REST_DAYS, SCENES, type Outcome } from "./hijack-shared";

const HOUR_MS = 3_600_000;
export const REST_MS = REST_DAYS * 24 * HOUR_MS;
/** How long the notice of a finished hijack stays, unless the reader closes it. */
const AFTERMATH_MS = 24 * HOUR_MS;

const HijackSchema = z.object({
  id: z.string(),
  /** The journal that did it. Null for the made-up gang. */
  by: z.string().nullable(),
  byName: z.string(),
  rehearsal: z.boolean(),
  at: z.number(),
  endsAt: z.number(),
  /** The newest edition at that moment. A real hijack also covers the ones that come later. */
  editionId: z.string().nullable(),
  headline: z.string(),
  note: z.string(),
  /** The section of the article that goes on top, or "". Chosen blind: nobody sees the headlines of another reader. */
  pick: z.string(),
  scene: z.enum(SCENES),
  question: z.string(),
  /** Never leaves the server. */
  answers: z.array(z.string()).min(1),
  misses: z.number().int().min(0).max(MAX_TRIES),
}).refine((h) => h.endsAt - h.at <= HIJACK_HOURS * HOUR_MS);
export type Hijack = z.infer<typeof HijackSchema>;

const EndedSchema = z.object({
  id: z.string(),
  by: z.string().nullable(),
  byName: z.string(),
  rehearsal: z.boolean(),
  outcome: z.enum(["answered", "paid", "police", "expired"]),
  confession: z.string().nullable(),
  endedAt: z.number(),
  dismissed: z.boolean(),
});

const StateSchema = z.object({
  /** The hijack this front page is under. */
  current: HijackSchema.nullable().catch(null),
  last: EndedSchema.nullable().catch(null),
  /** Real hijacks of the last days, for the rest between two by the same reader. */
  visits: z.array(z.object({ by: z.string(), at: z.number() })).catch([]),
  /** Notes of the gang already seen, so each rehearsal brings another one. */
  rehearsals: z.number().int().nonnegative().catch(0),
});
export type HijackState = z.infer<typeof StateSchema>;

/** Reads a stored state, ending the hijack whose time ran out while nobody was looking. */
export function readState(raw: unknown, now: number): HijackState {
  const state = StateSchema.safeParse(raw ?? {}).data ?? { current: null, last: null, visits: [], rehearsals: 0 };
  state.visits = state.visits.filter((v) => v.at > now - REST_MS);
  if (state.current && state.current.endsAt <= now) return endHijack(state, "expired", state.current.endsAt);
  return state;
}

export function endHijack(state: HijackState, outcome: Outcome, now: number, confession: string | null = null): HijackState {
  if (!state.current) return state;
  const { id, by, byName, rehearsal } = state.current;
  return { ...state, current: null, last: { id, by, byName, rehearsal, outcome, confession, endedAt: now, dismissed: false } };
}

export const showsAftermath = ({ last }: HijackState, now: number) =>
  last !== null && !last.dismissed && last.endedAt > now - AFTERMATH_MS;

/** When `by` may take this front page again, or 0 if already. */
export function restsUntil(state: HijackState, by: string): number {
  return Math.max(0, ...state.visits.filter((v) => v.by === by).map((v) => v.at + REST_MS));
}

export type HijackPlan = Pick<
  Hijack,
  "by" | "byName" | "rehearsal" | "editionId" | "headline" | "note" | "pick" | "scene" | "question" | "answers"
>;

export function startHijack(state: HijackState, plan: HijackPlan, now: number): HijackState {
  const lasts = plan.rehearsal ? REHEARSAL_MINUTES * 60_000 : HIJACK_HOURS * HOUR_MS;
  return {
    ...state,
    current: { ...plan, id: crypto.randomUUID(), at: now, endsAt: now + lasts, misses: 0 },
    visits: plan.by && !plan.rehearsal ? [...state.visits, { by: plan.by, at: now }] : state.visits,
  };
}

/** Ignores case, accents, punctuation, spaces and a leading article: "El Gato." and "gato" are the same. */
export function normalizeAnswer(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^(el|la|los|las|un|una|unos|unas) (?=.)/, "")
    .replaceAll(" ", "");
}

export function answerHijack(state: HijackState, text: string, now: number): HijackState {
  const { current } = state;
  if (!current || current.misses >= MAX_TRIES) return state;
  const given = normalizeAnswer(text);
  if (current.answers.some((a) => normalizeAnswer(a) === given)) return endHijack(state, "answered", now);
  return { ...state, current: { ...current, misses: current.misses + 1 } };
}

/** One line of plain text. Control and direction marks could make another reader's text look like ours, and piled up accents cover it. */
export const cleanLine = (text: string) =>
  text.normalize("NFC").replace(/(\p{M}{2})\p{M}+/gu, "$1").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").replace(/\s+/g, " ").trim();

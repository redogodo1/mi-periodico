import crypto from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { getEnabledExperiments, getExperimentState, getJournal, saveExperimentState } from "../storage";
import { gatherVerifiedNewsForQuery, normalizeSourceUrl } from "../web-search";
import { isReadyExperiment } from "./catalog";
import { giftPrompt, issueFromDraft, issueFromHeadlines, MIN_STORIES, type GiftOrder, type TopicSource } from "./gift-issue";
import { GIFT_HOURS, GIFT_LIMITS, GIFT_PATH, type GiftIssue, type GiftView } from "./gift-rules";
import { createGiftToken, hashGiftToken, readGiftToken, sameHash } from "./gift-token";
import { ExperimentError, type JournalContext, type ServerExperiment } from "./types";

const DAY_MS = 24 * 3_600_000;
/** `act` gets 45 s. The search ends early enough for Gemini, and Gemini early enough to save. */
const SEARCH_MS = 17_000;
const WRITE_MS = 40_000;
/** After this, a run that never reported back does not block the next one. */
const LOCK_MS = 60_000;
/** Longer than a request takes from reading the state to saving it. */
const SETTLE_MS = 800;
const SOURCES_PER_TOPIC = 4;
const BUSY = "Ya hay un ejemplar en la rotativa. Espera a que salga.";

const IssueSchema = z.object({
  recipient: z.string(),
  topics: z.array(z.string()),
  dedication: z.string(),
  stories: z.array(
    z.object({
      topic: z.string(),
      title: z.string(),
      body: z.string(),
      image: z.url({ protocol: /^https$/ }).nullable().catch(null),
      sources: z.array(z.object({ name: z.string(), url: z.url({ protocol: /^https?$/ }), date: z.string() })),
    })
  ),
  horoscope: z.string(),
  correction: z.string(),
  missing: z.array(z.string()),
  written: z.boolean(),
});
const GiftSchema = z.object({
  id: z.string(),
  tokenHash: z.string(),
  createdAt: z.number(),
  expiresAt: z.number(),
  issue: IssueSchema,
});
type Gift = z.infer<typeof GiftSchema>;

export interface GiftState {
  /** When each gift of the last day was made. Outlives the gift, so withdrawing one does not give another. */
  made: number[];
  workingSince: number | null;
  gifts: Gift[];
}

const StateSchema = z.object({
  made: z.array(z.number()).catch([]),
  workingSince: z.number().nullable().catch(null),
  gifts: z.array(z.unknown()).catch([]),
});

/** The state without what expired or cannot be read. `stale` says that the stored one still holds some of it. */
export function sweepState(raw: unknown, now: number): { state: GiftState; stale: boolean } {
  const parsed = StateSchema.safeParse(raw);
  if (!parsed.success) return { state: { made: [], workingSince: null, gifts: [] }, stale: false };
  const { made, workingSince, gifts } = parsed.data;
  const alive = gifts.flatMap((g) => GiftSchema.safeParse(g).data ?? []).filter((g) => g.expiresAt > now);
  return {
    state: {
      made: made.filter((at) => at > now - DAY_MS),
      workingSince: workingSince && workingSince > now - LOCK_MS ? workingSince : null,
      gifts: alive,
    },
    stale: alive.length < gifts.length,
  };
}

function toView({ gifts, made }: GiftState, link?: GiftView["link"]): GiftView {
  const left = Math.max(GIFT_LIMITS.perDay - made.length, 0);
  return {
    gifts: gifts.map(({ id, issue, expiresAt }) => ({
      id, expiresAt, recipient: issue.recipient, lead: issue.stories[0]?.title ?? "", stories: issue.stories.length,
    })),
    left,
    nextAt: left ? null : Math.min(...made) + DAY_MS,
    link,
  };
}

/** One line without control characters or the marks that reverse the direction of a text. */
const oneLine = (text: string) =>
  text.normalize("NFC").replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, " ").replace(/\s+/g, " ").trim();

const ActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("create"),
    recipient: z.string().max(200),
    topics: z.array(z.string().max(200)).max(10),
    dedication: z.string().max(2000),
  }),
  z.object({ type: z.literal("withdraw"), id: z.string() }),
  z.object({ type: z.literal("relink"), id: z.string() }),
]);

export function checkOrder(input: GiftOrder): GiftOrder {
  const { name, topic, dedication: maxDedication, minTopics, maxTopics } = GIFT_LIMITS;
  const recipient = oneLine(input.recipient);
  const seen = new Set<string>();
  const topics = input.topics.map(oneLine).filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
  const dedication = input.dedication.split(/\r?\n/).map(oneLine).filter(Boolean).slice(0, 4).join("\n");
  if (!/\p{L}/u.test(recipient)) throw new ExperimentError("Dinos para quién es. Con el nombre de pila o un mote basta.");
  if (recipient.length > name) throw new ExperimentError(`El nombre no cabe en la cabecera: ${name} letras como mucho.`);
  if (topics.length < minTopics || topics.length > maxTopics) throw new ExperimentError(`Hacen falta entre ${minTopics} y ${maxTopics} temas distintos.`);
  if (topics.some((t) => t.length > topic || !/[\p{L}\p{N}]/u.test(t))) throw new ExperimentError(`Cada tema, en pocas palabras: ${topic} letras como mucho.`);
  if (!dedication) throw new ExperimentError("Falta la dedicatoria. Es lo que más se va a releer.");
  if (dedication.length > maxDedication) throw new ExperimentError(`La dedicatoria no puede pasar de ${maxDedication} letras.`);
  return { recipient, topics, dedication };
}

/** Resolves to null once `at` arrives. The work goes on, but nobody waits for it. */
function until<T>(at: number, work: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), Math.max(at - Date.now(), 0));
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/** Verified news of every topic that arrives in time. */
async function gather(topics: string[], deadline: number): Promise<TopicSource[]> {
  const found = await Promise.all(
    topics.map(async (topic) => {
      const search = gatherVerifiedNewsForQuery(topic, { maxAgeDays: 10, maxCandidates: 6 }).catch(() => null);
      const bundle = await until(deadline, search);
      return (bundle?.sources ?? []).filter((s) => /^https?:/.test(s.url)).slice(0, SOURCES_PER_TOPIC).map((s) => ({ ...s, topic }));
    })
  );
  return [...new Map(found.flat().map((s) => [normalizeSourceUrl(s.url), s])).values()];
}

const REJECTIONS: Record<string, string> = {
  odio: "Este periódico no se imprime: no hacemos ejemplares que promuevan el odio contra nadie. Cambia los temas o la dedicatoria.",
  menores: "Este periódico no se imprime. No publicamos nada que sexualice a menores.",
  acoso: "Este periódico no se imprime: parece pensado para hacer daño a alguien, y un regalo es otra cosa. Cambia el nombre, los temas o la dedicatoria.",
};

async function writeIssue(ctx: JournalContext, order: GiftOrder, startedAt: number): Promise<GiftIssue | ExperimentError | null> {
  const sources = await gather(order.topics, startedAt + SEARCH_MS);
  if (sources.length < MIN_STORIES) return null;
  const answer = await until(startedAt + WRITE_MS, ctx.askGemini<unknown>(giftPrompt(order, sources)));
  const draft = answer ? issueFromDraft(order, sources, answer) : null;
  if (draft?.kind === "rejected") return new ExperimentError(REJECTIONS[draft.reason] ?? "La redacción no quiere firmar este ejemplar. Cambia los temas o la dedicatoria.");
  return draft?.issue ?? issueFromHeadlines(order, sources);
}

async function create(ctx: JournalContext, input: GiftOrder): Promise<GiftView> {
  const order = checkOrder(input);
  const startedAt = Date.now();
  // Also the name of this run, so two that start in the same millisecond still differ
  const run = startedAt + Math.random();
  const load = async () => sweepState(await ctx.loadState(), Date.now()).state;

  const before = await load();
  if (before.workingSince) throw new ExperimentError(BUSY);
  if (before.made.length >= GIFT_LIMITS.perDay) throw new ExperimentError(`Por hoy no queda papel: son ${GIFT_LIMITS.perDay} regalos cada 24 horas.`);
  await ctx.saveState({ ...before, made: [...before.made, run], workingSince: run } satisfies GiftState);
  // The state has no atomic update: of several requests that all found it free, the last to save goes on
  await sleep(SETTLE_MS);
  if ((await load()).workingSince !== run) throw new ExperimentError(BUSY);

  async function finish({ counts, gift }: { counts: boolean; gift?: Gift }): Promise<GiftState> {
    const now = await load();
    const after: GiftState = {
      made: counts ? now.made : now.made.filter((at) => at !== run),
      workingSince: null,
      gifts: gift ? [gift, ...now.gifts] : now.gifts,
    };
    await ctx.saveState(after);
    return after;
  }

  let issue: GiftIssue | ExperimentError | null;
  try {
    issue = await writeIssue(ctx, order, startedAt);
  } catch (err) {
    await finish({ counts: false });
    throw err;
  }
  if (!issue) {
    await finish({ counts: false });
    throw new ExperimentError("No hemos encontrado noticias recientes y comprobadas de esos temas. Prueba con palabras más corrientes: «tortugas» en vez de «mi tortuga Paca».");
  }
  if (issue instanceof ExperimentError) {
    // It counts: the refusal already cost a Gemini call
    await finish({ counts: true });
    throw issue;
  }
  const token = createGiftToken(ctx.journalId);
  const createdAt = Date.now();
  const gift: Gift = { id: crypto.randomUUID(), tokenHash: hashGiftToken(token), createdAt, expiresAt: createdAt + GIFT_HOURS * 3_600_000, issue };
  return toView(await finish({ counts: true, gift }), { id: gift.id, path: `${GIFT_PATH}/${token}` });
}

export const gift: ServerExperiment = {
  async read(ctx) {
    const { state, stale } = sweepState(await ctx.loadState(), Date.now());
    if (stale) await ctx.saveState(state);
    return toView(state);
  },

  async act(ctx, action) {
    const parsed = ActionSchema.safeParse(action);
    if (!parsed.success) throw new ExperimentError("No hemos entendido el encargo. Recarga la página y prueba otra vez.");
    if (parsed.data.type === "create") return create(ctx, parsed.data);

    const { id, type } = parsed.data;
    const { state } = sweepState(await ctx.loadState(), Date.now());
    if (type === "withdraw") {
      const after = { ...state, gifts: state.gifts.filter((g) => g.id !== id) };
      await ctx.saveState(after);
      return toView(after);
    }
    if (!state.gifts.some((g) => g.id === id)) throw new ExperimentError("Ese ejemplar ya no está en la calle.");
    const token = createGiftToken(ctx.journalId);
    const after = { ...state, gifts: state.gifts.map((g) => (g.id === id ? { ...g, tokenHash: hashGiftToken(token) } : g)) };
    await ctx.saveState(after);
    return toView(after, { id, path: `${GIFT_PATH}/${token}` });
  },
};

/** The copy a link opens, for the public page. Null for any other link, without saying why. */
export async function openGift(token: string, now = Date.now()): Promise<Pick<Gift, "createdAt" | "expiresAt" | "issue"> | null> {
  const journalId = readGiftToken(token);
  if (!journalId) return null;
  const { state, stale } = sweepState(await getExperimentState(journalId, "gift"), now);
  // Also while it is off: this may be the last visit that can erase it
  if (stale) await saveExperimentState(journalId, "gift", state);
  if (!isReadyExperiment("gift") || !(await getEnabledExperiments(journalId)).includes("gift")) return null;
  if (!(await getJournal(journalId))?.isActive) return null;
  const hash = hashGiftToken(token);
  const found = state.gifts.find((g) => sameHash(g.tokenHash, hash));
  return found ? { createdAt: found.createdAt, expiresAt: found.expiresAt, issue: found.issue } : null;
}

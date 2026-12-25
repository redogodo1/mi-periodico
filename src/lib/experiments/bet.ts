import { randomUUID } from "node:crypto";
import { z } from "zod";
import { readCounters } from "../counters";
import { fetchJsonSafe } from "../repo-monitor";
import { getTrackedRepos } from "../storage";
import { bravadoPrompt, fallbackBoast, fallbackLines, PENANCE_PROMISE, WRITER } from "./bet-copy";
import {
  chooseCandidate, claimOf, DAY_MS, formatDay, formatDue, isGoodBet, judgeCounter, judgeRepo, parseCounter, parseState, PENANCES,
  rulesOf, settle, trustOf, urlOf,
  type Bet, type BetRepo, type BetState, type Candidate, type CounterValue, type DatedEvent, type Judgement, type Outcome, type Penance,
  type RepoEvents, type Tally, type Verdict,
} from "./bet-rules";
import { ExperimentError, type JournalContext, type ServerExperiment } from "./types";

const MAX_REPOS = 12;
/** Asked at a time: each repo costs two of the 60 requests an hour GitHub gives without a token. */
const REPOS_PER_ROUND = 4;
const MAX_READINGS = 30;
/** After this, the front page goes back to normal even if the reader never archived the verdict. */
const VERDICT_ON_COVER_MS = 2 * DAY_MS;

export interface BetView {
  id: string;
  claim: string;
  rules: string;
  url: string;
  confidence: number;
  basis: string;
  boast: string;
  promise: string;
  due: string;
  pick: Bet["pick"];
  status: "open" | "due" | "postponed";
}

export interface VerdictView {
  id: string;
  claim: string;
  confidence: number;
  pick: Bet["pick"];
  outcome: Outcome;
  evidence: string;
  url: string;
  resolved: string;
  penance: Penance;
  promise: string;
  lines: string[];
}

export interface BetData {
  writer: typeof WRITER;
  bet: BetView | null;
  /** The one that opens the front page. */
  verdict: VerdictView | null;
  /** The reader is seeing how a verdict looks. Nothing of it is saved. */
  rehearsal: boolean;
  history: VerdictView[];
  tally: Tally;
  trust: string;
}

const viewVerdict = ({ bet, outcome, evidence, resolvedAt, lines }: Verdict): VerdictView => ({
  id: bet.id,
  claim: claimOf(bet),
  confidence: bet.confidence,
  pick: bet.pick,
  outcome,
  evidence,
  url: urlOf(bet.terms),
  resolved: formatDay(resolvedAt),
  penance: bet.penance,
  promise: PENANCE_PROMISE[bet.penance],
  lines,
});

function view(state: BetState, rehearsal?: Verdict): BetData {
  const now = Date.now();
  const { bet, tally } = state;
  const last = state.verdicts[0];
  const onCover = last && !last.archived && now - last.resolvedAt < VERDICT_ON_COVER_MS ? last : null;
  const verdict = rehearsal ?? onCover;
  return {
    writer: WRITER,
    bet: bet && {
      id: bet.id,
      claim: claimOf(bet),
      rules: rulesOf(bet),
      url: urlOf(bet.terms),
      confidence: bet.confidence,
      basis: bet.basis,
      boast: bet.boast,
      promise: PENANCE_PROMISE[bet.penance],
      due: formatDue(bet.dueAt),
      pick: bet.pick,
      status: now < bet.dueAt ? "open" : bet.postponed ? "postponed" : "due",
    },
    verdict: verdict && viewVerdict(verdict),
    rehearsal: Boolean(rehearsal),
    history: state.verdicts.map(viewVerdict),
    tally,
    trust: trustOf(tally),
  };
}

const ReleasesSchema = z.array(
  z.object({ tag_name: z.string(), draft: z.boolean().nullish(), published_at: z.string().nullish(), created_at: z.string().nullish() })
);
const CommitsSchema = z.array(z.object({ sha: z.string(), commit: z.object({ committer: z.object({ date: z.string() }) }) }));

const dated = (events: { name: string; date: string }[]): DatedEvent[] =>
  events.map(({ name, date }) => ({ name, at: Date.parse(date) })).filter((e) => Number.isFinite(e.at));

interface EventPage {
  events: DatedEvent[];
  /** Where the list starts when it is a full page, so there may be older ones. */
  shownFrom: number | null;
}

const startOf = (list: DatedEvent[]) => (list.length ? Math.min(...list.map((e) => e.at)) : null);

const RELEASES_SHOWN = 15;

/** Null when the repo did not answer, or answered something else. */
async function fetchReleases({ platform, baseUrl, owner, repo }: BetRepo): Promise<EventPage | null> {
  const size = `${platform === "github" ? "per_page" : "limit"}=${RELEASES_SHOWN}`;
  const raw = await fetchJsonSafe<unknown>(`${baseUrl}/repos/${owner}/${repo}/releases?${size}`);
  const parsed = ReleasesSchema.safeParse(raw);
  if (!parsed.success) return null;
  const all = dated(
    parsed.data.filter((r) => !r.draft).map((r) => ({ name: r.tag_name.slice(0, 60), date: r.published_at ?? r.created_at ?? "" }))
  );
  return {
    // A rolling tag such as "nightly" moves its date on every build, so its past can't be counted
    events: all.filter((r) => /\d/.test(r.name)),
    shownFrom: parsed.data.length >= RELEASES_SHOWN ? startOf(all) : null,
  };
}

async function fetchCommits({ platform, baseUrl, owner, repo }: BetRepo, during?: Pick<Bet, "createdAt" | "dueAt">): Promise<EventPage | null> {
  const size = platform === "github" ? 100 : 50;
  const query = platform === "github" ? `per_page=${size}` : `limit=${size}&stat=false&verification=false&files=false`;
  const iso = (ms: number) => encodeURIComponent(new Date(ms).toISOString());
  // Codeberg ignores the range and answers with the latest ones: `shownFrom` covers that
  const range = during ? `&since=${iso(during.createdAt)}&until=${iso(during.dueAt)}` : "";
  const parsed = CommitsSchema.safeParse(await fetchJsonSafe<unknown>(`${baseUrl}/repos/${owner}/${repo}/commits?${query}${range}`));
  if (!parsed.success) return null;
  const events = dated(parsed.data.map((c) => ({ name: c.sha, date: c.commit.committer.date })));
  return { events, shownFrom: parsed.data.length >= size ? startOf(events) : null };
}

async function fetchCounters(journalId: string): Promise<CounterValue[]> {
  return (await readCounters(journalId)).map(({ id, label, href, value }) => ({ id, label, url: href, text: value }));
}

async function judge(bet: Bet, counters: CounterValue[], now: number): Promise<Judgement> {
  const { terms } = bet;
  if (terms.kind === "counter") {
    const counter = counters.find((c) => c.id === terms.counterId);
    if (!counter) return { result: "void", evidence: `Has quitado el contador «${terms.label}», así que no hay nada que comprobar.` };
    return judgeCounter(bet, counter.text, now);
  }
  const shown = terms.kind === "release" ? await fetchReleases(terms.repo) : await fetchCommits(terms.repo, bet);
  const events = shown?.events ?? null;
  return judgeRepo(bet, { releases: events, commits: events }, now, shown?.shownFrom);
}

function rememberReadings(state: BetState, counters: CounterValue[], now: number): BetState {
  const readings: BetState["readings"] = {};
  for (const { id, text } of counters) {
    const value = text === null ? undefined : parseCounter(text)?.value;
    const past = state.readings[id] ?? [];
    readings[id] = value === undefined ? past : [...past, { at: now, value }].slice(-MAX_READINGS);
  }
  return { ...state, readings };
}

async function propose(journalId: string, state: BetState, counters: CounterValue[], now: number): Promise<Bet | null> {
  const previous = state.bet ?? state.verdicts[0]?.bet;
  const tracked = (await getTrackedRepos(journalId)).slice(0, MAX_REPOS);
  // Starts where the last bet left off, so every repo gets its turn
  const first = tracked.length ? (state.proposed * REPOS_PER_ROUND) % tracked.length : 0;
  const queue = [...tracked.slice(first), ...tracked.slice(0, first)];
  const repos: RepoEvents[] = [];
  let chosen: Candidate | null;
  do {
    const asked = await Promise.all(
      queue.splice(0, REPOS_PER_ROUND).map(async ({ repoKey, platform, owner, repo, baseUrl, htmlUrl }): Promise<RepoEvents> => {
        const config = { repoKey, platform, owner, repo, baseUrl, htmlUrl };
        const [releases, commits] = await Promise.all([fetchReleases(config), fetchCommits(config)]);
        return { repo: config, releases: releases?.events ?? null, commits: commits?.events ?? null };
      })
    );
    repos.push(...asked);
    chosen = chooseCandidate({ repos, counters, readings: state.readings }, previous?.terms ?? null, now);
  } while (queue.length && !(chosen && isGoodBet(chosen)));
  if (!chosen) return null;
  const { terms, confidence, basis, dueAt } = chosen;
  return {
    id: randomUUID(),
    terms,
    confidence,
    basis,
    createdAt: now,
    dueAt,
    penance: PENANCES[state.proposed % PENANCES.length],
    boast: fallbackBoast(chosen, state.proposed),
    pick: null,
    postponed: false,
  };
}

interface Step {
  state: BetState;
  closed: Verdict | null;
  opened: Bet | null;
}

/** Closes the bet on the table if it can be decided, and puts another one there if it is empty. No Gemini: the caller adds it. */
async function advance({ journalId, loadState, saveState }: JournalContext): Promise<Step> {
  const before = parseState(await loadState());
  const counters = await fetchCounters(journalId);
  const now = Date.now();
  const judgement = before.bet && (await judge(before.bet, counters, now));
  const stays = judgement?.result === "pending" || judgement?.result === "unreachable";
  const next = stays ? null : await propose(journalId, before, counters, now);

  // The reader may have picked a side, or another tab opened a bet, while the sources answered
  let state = parseState(await loadState());
  if (state.bet?.id !== before.bet?.id) return { state, closed: null, opened: null };
  state = rememberReadings(state, counters, now);
  let closed: Verdict | null = null;
  if (state.bet && judgement) {
    if (judgement.result === "unreachable") state.bet = { ...state.bet, postponed: true };
    else if (judgement.result !== "pending") {
      const { bet } = state;
      const { result: outcome, evidence } = judgement;
      closed = { bet, outcome, evidence, resolvedAt: now, lines: fallbackLines(bet, outcome, state.tally.bets), archived: false };
      state = settle(state, closed);
    }
  }
  if (next) state = { ...state, bet: next, proposed: state.proposed + 1 };
  await saveState(state);
  return { state, closed, opened: next };
}

const OUTCOME_LOG: Record<Outcome, string> = { won: "acertó", lost: "falló", void: "nula" };

const BravadoSchema = z.object({
  boast: z.string().trim().min(10).max(220).nullish().catch(null),
  lines: z.array(z.string().trim().min(3).max(400)).min(1).max(6).nullish().catch(null),
});

/** Whether every figure in the text comes from the bets. An invented one would pass for a fact. */
const inventsNoFigures = (text: string, source: string) => {
  const known = new Set(source.match(/\d+/g));
  return (text.match(/\d+/g) ?? []).every((n) => known.has(n));
};

const ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("open") }),
  z.object({ type: z.literal("pick"), betId: z.string(), side: z.enum(["with", "against"]) }),
  z.object({ type: z.literal("check") }),
  z.object({ type: z.literal("archive"), betId: z.string() }),
  z.object({ type: z.literal("rehearse"), outcome: z.enum(["won", "lost"]), after: z.enum(PENANCES).nullable() }),
  z.object({ type: z.literal("endRehearsal") }),
]);

export const bet: ServerExperiment = {
  async afterSave(ctx) {
    const { closed, opened } = await advance(ctx);
    if (closed) ctx.log(`Apuesta de la redacción resuelta: ${OUTCOME_LOG[closed.outcome]}`);
    if (!opened && !closed) return;
    // Everything is saved with the fallback texts by now, so a slow Gemini costs nothing
    const { prompt, facts } = bravadoPrompt(opened, closed);
    const parsed = BravadoSchema.safeParse(await ctx.askGemini<unknown>(prompt));
    if (!parsed.success) return;
    const { boast, lines } = parsed.data;
    const state = parseState(await ctx.loadState());
    if (boast && opened && state.bet?.id === opened.id && inventsNoFigures(boast, facts)) state.bet.boast = boast;
    const last = state.verdicts[0];
    if (lines && closed && closed.outcome !== "void" && last?.bet.id === closed.bet.id && inventsNoFigures(lines.join(" "), facts)) {
      last.lines = lines;
    }
    await ctx.saveState(state);
  },

  async read(ctx) {
    return view(parseState(await ctx.loadState()));
  },

  async act(ctx, raw) {
    const parsed = ActionSchema.safeParse(raw);
    if (!parsed.success) throw new ExperimentError("No he entendido esa jugada.");
    const action = parsed.data;
    const state = parseState(await ctx.loadState());
    const { bet } = state;

    if (action.type === "open") {
      if (bet) return view(state);
      const step = await advance(ctx);
      if (!step.state.bet) {
        throw new ExperimentError("No hay nada comprobable que apostar. Añade un repositorio o un contador en «Preferencias».");
      }
      return view(step.state);
    }
    if (action.type === "pick") {
      if (!bet || bet.id !== action.betId || Date.now() >= bet.dueAt) throw new ExperimentError("Esa apuesta ya está cerrada.");
      if (bet.pick) throw new ExperimentError("Ya elegiste bando. Aquí no se cambia de chaqueta.");
      bet.pick = action.side;
      await ctx.saveState(state);
      return view(state);
    }
    if (action.type === "check") {
      // Nothing due means another tab or the edition got there first: show what came out
      return view(bet && Date.now() >= bet.dueAt ? (await advance(ctx)).state : state);
    }
    if (action.type === "archive") {
      // By id: a newer verdict may have come out while this one was on screen, and it has not been read
      const read = state.verdicts.find((v) => v.bet.id === action.betId);
      if (read && !read.archived) {
        read.archived = true;
        await ctx.saveState(state);
      }
      return view(state);
    }
    if (action.type === "rehearse") {
      if (!bet) throw new ExperimentError("Para ensayar hace falta una apuesta sobre la mesa.");
      // Never saved: it goes back only in this answer, so it can't touch the real score
      const penance = action.after ? PENANCES[(PENANCES.indexOf(action.after) + 1) % PENANCES.length] : bet.penance;
      const rehearsed = { ...bet, penance };
      return view(state, {
        bet: rehearsed,
        outcome: action.outcome,
        resolvedAt: Date.now(),
        evidence: "Resultado elegido por ti para probar. No se ha consultado ninguna fuente.",
        lines: fallbackLines(rehearsed, action.outcome, state.tally.bets),
        archived: false,
      });
    }
    return view(state);
  },
};

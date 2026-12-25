import { z } from "zod";

/** The rules of the bets: what can be bet on, how sure the newsroom is and who won. Pure, so the code decides and tests can check it. */

const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

const RepoSchema = z.object({
  repoKey: z.string(),
  platform: z.enum(["github", "forgejo"]),
  owner: z.string(),
  repo: z.string(),
  baseUrl: z.string(),
  htmlUrl: z.string(),
});
export type BetRepo = z.infer<typeof RepoSchema>;

/** What has to happen, in a form the code can check. */
const TermsSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("release"), repo: RepoSchema }),
  z.object({ kind: z.literal("activity"), repo: RepoSchema, target: z.number() }),
  z.object({
    kind: z.literal("counter"),
    counterId: z.string(),
    label: z.string(),
    url: z.string(),
    target: z.number(),
    percent: z.boolean(),
  }),
]);
export type BetTerms = z.infer<typeof TermsSchema>;

export const PENANCES = ["couplets", "blackboard", "resignation", "classified"] as const;
export type Penance = (typeof PENANCES)[number];

const BetSchema = z.object({
  id: z.string(),
  terms: TermsSchema,
  /** A multiple of 5, from 5 to 95. */
  confidence: z.number(),
  /** Where the confidence comes from, for the reader. */
  basis: z.string(),
  createdAt: z.number(),
  dueAt: z.number(),
  penance: z.enum(PENANCES),
  boast: z.string(),
  pick: z.enum(["with", "against"]).nullable(),
  /** Its source did not answer once the bet was due. */
  postponed: z.boolean(),
});
export type Bet = z.infer<typeof BetSchema>;

const VerdictSchema = z.object({
  bet: BetSchema,
  outcome: z.enum(["won", "lost", "void"]),
  resolvedAt: z.number(),
  evidence: z.string(),
  /** The penance, already done, when the bet was lost. What the writer says when it was won. */
  lines: z.array(z.string()),
  archived: z.boolean(),
});
export type Verdict = z.infer<typeof VerdictSchema>;
export type Outcome = Verdict["outcome"];

const EMPTY_TALLY = { bets: 0, won: 0, confidenceSum: 0, picks: 0, picksRight: 0 };
const TallySchema = z.object({
  bets: z.number(),
  won: z.number(),
  confidenceSum: z.number(),
  picks: z.number(),
  picksRight: z.number(),
});
export type Tally = z.infer<typeof TallySchema>;

const ReadingSchema = z.object({ at: z.number(), value: z.number() });
export type Reading = z.infer<typeof ReadingSchema>;

// Each field recovers on its own, so a bet written by other code never costs the score
const StateSchema = z.object({
  proposed: z.number().catch(0),
  bet: BetSchema.nullable().catch(null),
  /** Newest first. */
  verdicts: z.array(VerdictSchema).catch([]),
  tally: TallySchema.catch(EMPTY_TALLY),
  readings: z.record(z.string(), z.array(ReadingSchema)).catch({}),
});
export type BetState = z.infer<typeof StateSchema>;

export const parseState = (raw: unknown): BetState => StateSchema.parse(raw && typeof raw === "object" ? raw : {});

export interface DatedEvent {
  at: number;
  name: string;
}
export interface RepoEvents {
  repo: BetRepo;
  /** Null when the source did not answer, which is not the same as an empty list. */
  releases: DatedEvent[] | null;
  commits: DatedEvent[] | null;
}
export interface CounterValue {
  id: string;
  label: string;
  url: string;
  text: string | null;
}

const number = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
const oneDecimal = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
const madrid = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", ...options });
const weekday = madrid({ weekday: "long" });
const dayOfMonth = madrid({ day: "numeric" });
const dayAndMonth = madrid({ day: "numeric", month: "long" });
const madridDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" });
const madridHour = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hourCycle: "h23" });

/** "viernes 25" */
export const formatDue = (at: number) => `${weekday.format(at)} ${dayOfMonth.format(at)}`;
export const formatDay = (at: number) => dayAndMonth.format(at);

/** 00:00 in Madrid, `days` calendar days after `now`. */
export function madridMidnight(now: number, days: number): number {
  const [y, m, d] = madridDate.format(now).split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d + days);
  const summer = utc - 2 * HOUR_MS;
  return madridHour.format(summer) === "00" ? summer : utc - HOUR_MS;
}

export const subjectOf = (terms: BetTerms) => (terms.kind === "counter" ? terms.label : terms.repo.repo);
export const urlOf = (terms: BetTerms) =>
  terms.kind === "counter" ? terms.url : `${terms.repo.htmlUrl}/${terms.kind === "release" ? "releases" : "commits"}`;
const subjectKey = (terms: BetTerms) => (terms.kind === "counter" ? terms.counterId : terms.repo.repoKey);
const amount = (value: number, percent: boolean) => `${number.format(value)}${percent ? " %" : ""}`;

export function claimOf({ terms, dueAt }: Pick<Bet, "terms" | "dueAt">): string {
  const due = `antes del ${formatDue(dueAt)}`;
  if (terms.kind === "release") return `${terms.repo.repo} publicará una versión nueva ${due}`;
  if (terms.kind === "activity") return `${terms.repo.repo} sumará al menos ${terms.target} commits ${due}`;
  return `El contador «${terms.label}» llegará a ${amount(terms.target, terms.percent)} ${due}`;
}

/** The small print: what counts and who checks it. */
export function rulesOf({ terms }: Pick<Bet, "terms">): string {
  if (terms.kind === "release") return "Vale cualquier versión numerada que publique, también las preliminares. El plazo acaba a medianoche, hora de Madrid.";
  if (terms.kind === "activity") return "Valen los commits de la rama principal hechos desde que se firmó la apuesta. El plazo acaba a medianoche, hora de Madrid.";
  return "Se lee en cada edición. Si llega a la cifra antes de tiempo, vale. Si no, decide la primera lectura después del plazo.";
}

/** Reads the number of a counter, or null for money, versions, dates and what is not a number. `step` is the smallest change it can show. */
export function parseCounter(text: string): { value: number; percent: boolean; step: number } | null {
  const match = text.trim().match(/^(\d[\d.,]*)\s?(%|k|K|M)?$/);
  if (!match) return null;
  const percent = match[2] === "%";
  const scale = match[2] === "M" ? 1e6 : match[2] && !percent ? 1e3 : 1;
  const parts = match[1].split(/[.,]/);
  const separators = match[1].match(/[.,]/g) ?? [];
  const last = parts[parts.length - 1];
  const mixed = new Set(separators).size === 2;
  // "1.234" is a thousand and something here, but "12.345 %" and "0.123" are decimals
  const thousands = separators.length > 0 && !mixed && last.length === 3 && !percent && scale === 1 && parts[0] !== "0";
  const hasDecimals = mixed || (separators.length === 1 && !thousands);
  // "1.2.3" and "23.12.2026" are not figures: every group after the first must have three digits
  const groups = hasDecimals ? parts.slice(1, -1) : parts.slice(1);
  if (groups.some((group) => group.length !== 3)) return null;
  const digits = hasDecimals ? `${parts.slice(0, -1).join("")}.${last}` : parts.join("");
  const value = Number(digits) * scale;
  if (!Number.isFinite(value)) return null;
  return { value, percent, step: scale * 10 ** -(hasDecimals ? Math.min(last.length, 2) : 0) };
}

const MARKETS =
  /bolsa|ibex|nasdaq|s&p|dow jones|cotiza|acciones|d[oó]lar|\beuros?\b|eur[ií]bor|precio|price|stock|divisa|forex|bitcoin|\bbtc\b|ethereum|\beth\b|cript|crypto|coin|finance|finanzas|invest|tradingview/i;

const TRAGEDIES =
  /muert|mortal|falleci|v[ií]ctima|herid[oa]s|asesin|homicid|feminicid|suicid|desaparecid|contagi|\bcovid|guerra|refugiad|desahuci|despid|\bparo\b|desemple|death|\bdead\b|killed|casualt|\bwar\b/i;

/** No markets, because the newsroom gives no financial advice even as a joke, and no figure that counts someone's misfortune. */
export const isBettable = ({ label, url }: CounterValue) => ![MARKETS, TRAGEDIES].some((topic) => topic.test(`${label} ${url}`));

/** How often a stretch of `days` had at least `needed` events, sliding it day by day over the recent past. */
export function pastHits(events: DatedEvent[], days: number, needed: number, now: number, lookbackDays: number) {
  if (!events.length) return null;
  const start = Math.max(now - lookbackDays * DAY_MS, Math.min(...events.map((e) => e.at)));
  let total = 0;
  let hits = 0;
  for (let from = start; from + days * DAY_MS <= now; from += DAY_MS) {
    total += 1;
    const inside = events.filter((e) => e.at > from && e.at <= from + days * DAY_MS).length;
    if (inside >= needed) hits += 1;
  }
  return total >= 3 ? { hits, total } : null;
}

/** Said next to the counts, because (hits + 1) / (total + 2) is not the bare ratio the reader would work out. */
const MARGIN = "Redondeo de cinco en cinco y, con pocos tramos, tiro hacia el 50\u00a0%.";
const toConfidence = (probability: number) => Math.min(95, Math.max(5, Math.round(probability * 20) * 5));

export interface Candidate {
  terms: BetTerms;
  confidence: number;
  basis: string;
  dueAt: number;
  /** Nothing is known about its pace, so the confidence is a coin toss. */
  blind?: boolean;
}

function repoCandidates(events: RepoEvents, now: number): Candidate[] {
  const { repo, releases, commits } = events;
  const found: Candidate[] = [];
  for (let k = 2; k <= 6; k++) {
    const dueAt = madridMidnight(now, k);
    const days = (dueAt - now) / DAY_MS;
    const span = `${oneDecimal.format(days)} días`;
    const past = pastHits(releases ?? [], days, 1, now, 90);
    if (past) {
      found.push({
        terms: { kind: "release", repo },
        dueAt,
        confidence: toConfidence((past.hits + 1) / (past.total + 2)),
        basis: `He repasado su pasado reciente en tramos de ${span}: en ${past.hits} de ${past.total} salió alguna versión. ${MARGIN}`,
      });
    }
    for (const target of k <= 4 ? [3, 5, 10, 20] : []) {
      const recent = pastHits(commits ?? [], days, target, now, 28);
      if (!recent) continue;
      found.push({
        terms: { kind: "activity", repo, target },
        dueAt,
        confidence: toConfidence((recent.hits + 1) / (recent.total + 2)),
        basis: `He repasado su pasado reciente en tramos de ${span}: en ${recent.hits} de ${recent.total} hubo ${target} commits o más. ${MARGIN}`,
      });
    }
  }
  if (!releases && !commits) {
    found.push({
      terms: { kind: "activity", repo, target: 3 },
      dueAt: madridMidnight(now, 4),
      confidence: 50,
      basis: "El repositorio no contestaba cuando firmé, así que va a cara o cruz.",
      blind: true,
    });
  }
  return found;
}

function counterCandidates(counter: CounterValue, readings: Reading[], now: number): Candidate[] {
  const parsed = counter.text === null ? null : parseCounter(counter.text);
  if (!parsed || !isBettable(counter)) return [];
  const { value, percent, step } = parsed;
  const roundUp = (gain: number) => Math.max(1, Math.ceil(gain / step - 1e-9)) * step;
  const make = (gain: number, dueAt: number, rest: Pick<Candidate, "confidence" | "basis" | "blind">): Candidate[] => {
    const target = Number((value + gain).toFixed(2));
    if (percent && target > 100) return [];
    return [{
      terms: { kind: "counter", counterId: counter.id, label: counter.label, url: counter.url, target, percent },
      dueAt,
      ...rest,
    }];
  };

  const first = readings.find((r) => now - r.at <= 14 * DAY_MS);
  const elapsed = first ? (now - first.at) / DAY_MS : 0;
  if (!first || elapsed < 1) {
    return make(roundUp(Math.max(step * 3, value * 0.005)), madridMidnight(now, 5), {
      confidence: 50,
      basis: "Todavía no conozco el ritmo de este contador, así que va a cara o cruz.",
      blind: true,
    });
  }
  const pace = (value - first.value) / elapsed;
  if (pace <= 0) return [];
  return [3, 5].flatMap((k) => {
    const dueAt = madridMidnight(now, k);
    const days = (dueAt - now) / DAY_MS;
    const expected = pace * days;
    const gain = roundUp(expected / 2);
    const unit = percent ? " puntos" : "";
    return make(gain, dueAt, {
      confidence: toConfidence(expected / (expected + gain)),
      basis: `Desde el ${formatDay(first.at)} sube ${number.format(pace)}${unit} al día. En ${oneDecimal.format(days)} días serían ${number.format(expected)} y le pido ${number.format(gain)}. Cuanto más le sobra, más me fío. Es un cálculo a ojo.`,
    });
  });
}

/** Good enough to stop asking more repos. */
export const isGoodBet = ({ confidence, blind }: Candidate) => !blind && confidence >= 55 && confidence <= 85;

/** The most entertaining honest bet: neither a sure thing nor a lost cause, and not the same as last time. */
export function chooseCandidate(
  sources: { repos: RepoEvents[]; counters: CounterValue[]; readings: Record<string, Reading[]> },
  previous: BetTerms | null,
  now: number
): Candidate | null {
  const all = [
    ...sources.repos.flatMap((r) => repoCandidates(r, now)),
    ...sources.counters.flatMap((c) => counterCandidates(c, sources.readings[c.id] ?? [], now)),
  ];
  const score = ({ terms, confidence, blind }: Candidate) =>
    -Math.abs(confidence - 70) -
    (blind ? 100 : 0) -
    (confidence < 35 ? 50 : 0) -
    (previous && subjectKey(previous) === subjectKey(terms) ? 40 : 0) -
    (previous?.kind === terms.kind ? 10 : 0) +
    (terms.kind === "release" ? 6 : 0);
  return all.reduce<Candidate | null>((best, c) => (!best || score(c) > score(best) ? c : best), null);
}

export type Judgement =
  | { result: "pending" }
  /** Due, but the source did not answer. */
  | { result: "unreachable" }
  | { result: Outcome; evidence: string };

const GIVE_UP_MS = 7 * DAY_MS;
const LATE_READING_MS = DAY_MS;

const unreachable = (bet: Bet, now: number): Judgement => {
  if (now < bet.dueAt) return { result: "pending" };
  if (now - bet.dueAt < GIVE_UP_MS) return { result: "unreachable" };
  return { result: "void", evidence: "La fuente lleva una semana sin contestar. Nadie gana y nadie paga." };
};

/**
 * Decides a bet on a repo. Its events carry dates, so a late check is as good as one on time, unless the
 * source only shows the latest ones: `shownFrom` is where its list starts when there are older ones left out.
 */
export function judgeRepo(bet: Bet, events: Pick<RepoEvents, "releases" | "commits">, now: number, shownFrom?: number | null): Judgement {
  const { terms } = bet;
  if (terms.kind === "counter") throw new Error("not a repo bet");
  const list = terms.kind === "release" ? events.releases : events.commits;
  if (!list) return unreachable(bet, now);
  const inside = list.filter((e) => e.at > bet.createdAt && e.at < bet.dueAt).sort((a, b) => a.at - b.at);
  const name = terms.repo.repo;
  const outOfSight = shownFrom != null && shownFrom > bet.createdAt;
  const tooBusy = `${name} no ha parado desde entonces y su lista ya no llega hasta aquellos días. Sin pruebas no hay ganador.`;
  if (terms.kind === "release") {
    if (inside.length) return { result: "won", evidence: `${name} publicó ${inside[0].name} el ${formatDue(inside[0].at)}.` };
    if (now < bet.dueAt) return { result: "pending" };
    if (outOfSight) return { result: "void", evidence: tooBusy };
    const tooLate = list.filter((e) => e.at >= bet.dueAt).sort((a, b) => a.at - b.at)[0];
    const last = list.filter((e) => e.at <= bet.createdAt).sort((a, b) => b.at - a.at)[0];
    const tail = tooLate
      ? ` ${tooLate.name} salió el ${formatDue(tooLate.at)}, ya fuera de plazo.`
      : last ? ` La última sigue siendo ${last.name}, del ${formatDay(last.at)}.` : "";
    return { result: "lost", evidence: `En ${name} no consta ninguna versión publicada en el plazo.${tail}` };
  }
  if (inside.length >= terms.target) {
    return { result: "won", evidence: `${name} llegó a los ${terms.target} commits el ${formatDue(inside[terms.target - 1].at)}.` };
  }
  if (now < bet.dueAt) return { result: "pending" };
  if (outOfSight) return { result: "void", evidence: tooBusy };
  const count = inside.length === 0 ? "ningún commit" : inside.length === 1 ? "un solo commit" : `${inside.length} commits`;
  return { result: "lost", evidence: `${name} hizo ${count} en el plazo y hacían falta ${terms.target}.` };
}

/** Decides a bet on a counter, which only says its value now: a high reading long after the deadline proves nothing. */
export function judgeCounter(bet: Bet, text: string | null, now: number): Judgement {
  const { terms } = bet;
  if (terms.kind !== "counter") throw new Error("not a counter bet");
  const parsed = text === null ? null : parseCounter(text);
  if (!parsed || parsed.percent !== terms.percent) return unreachable(bet, now);
  const shown = amount(parsed.value, terms.percent);
  if (parsed.value >= terms.target) {
    if (now - bet.dueAt > LATE_READING_MS) {
      return { result: "void", evidence: `Marca ${shown}, pero no pudimos leerlo a tiempo y no sabemos cuándo llegó.` };
    }
    return { result: "won", evidence: `El contador marca ${shown} y la apuesta era ${amount(terms.target, terms.percent)}.` };
  }
  if (now < bet.dueAt) return { result: "pending" };
  return { result: "lost", evidence: `El contador marca ${shown} y hacía falta ${amount(terms.target, terms.percent)}.` };
}

const MAX_VERDICTS = 10;

/** Moves the bet on the table to the record. A void one stays out of the score. */
export function settle(state: BetState, verdict: Verdict): BetState {
  const { bet, outcome } = verdict;
  const won = outcome === "won";
  const t = state.tally;
  const right = bet.pick === (won ? "with" : "against");
  const tally =
    outcome === "void"
      ? t
      : {
          bets: t.bets + 1,
          won: t.won + (won ? 1 : 0),
          confidenceSum: t.confidenceSum + bet.confidence,
          picks: t.picks + (bet.pick ? 1 : 0),
          picksRight: t.picksRight + (right ? 1 : 0),
        };
  return { ...state, bet: null, tally, verdicts: [verdict, ...state.verdicts].slice(0, MAX_VERDICTS) };
}

/** Whether the writer's percentages can be believed, in one sentence. */
export function trustOf({ bets, won, confidenceSum }: Tally): string {
  if (bets < 3) {
    if (!bets) return "Es su primera apuesta. De momento solo tenemos su palabra.";
    return `${bets === 1 ? "Solo se ha resuelto una apuesta" : "Solo se han resuelto dos apuestas"}. Es pronto para saber si es de fiar.`;
  }
  const said = Math.round(confidenceSum / bets);
  const did = Math.round((won / bets) * 100);
  const facts = `Promete un ${said}\u00a0% de media y acierta el ${did}\u00a0%`;
  if (did <= said - 15) return `Fanfarrón. ${facts}.`;
  if (did >= said + 15) return `De fiar, y encima modesto. ${facts}.`;
  return `De fiar. ${facts}.`;
}

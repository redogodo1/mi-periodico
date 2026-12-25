import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chooseCandidate, claimOf, DAY_MS, isBettable, judgeCounter, judgeRepo, madridMidnight, parseCounter, parseState, pastHits, settle, trustOf,
  type Bet, type BetTerms, type RepoEvents,
} from "./experiments/bet-rules";
import { fallbackLines } from "./experiments/bet-copy";

const NOW = Date.parse("2026-12-23T09:00:00Z");
const repo = { repoKey: "a/b", platform: "github" as const, owner: "a", repo: "b", baseUrl: "https://api.github.com", htmlUrl: "https://github.com/a/b" };
const counterTerms: BetTerms = { kind: "counter", counterId: "c", label: "Progreso", url: "https://example.com", target: 50, percent: true };
const makeBet = (terms: BetTerms, extra: Partial<Bet> = {}): Bet => ({
  id: "1", terms, confidence: 70, basis: "", createdAt: NOW, dueAt: NOW + 3 * DAY_MS, penance: "couplets", boast: "", pick: null, postponed: false, ...extra,
});
const at = (days: number, name = "v2") => ({ at: NOW + days * DAY_MS, name });

test("a release bet is only won by a release inside the deadline", () => {
  const bet = makeBet({ kind: "release", repo });
  const judge = (events: ReturnType<typeof at>[] | null, days: number) =>
    judgeRepo(bet, { releases: events, commits: null }, NOW + days * DAY_MS).result;
  assert.equal(judge([at(-1)], 1), "pending");
  assert.equal(judge([at(1), at(-1)], 1.5), "won");
  assert.equal(judge([at(-1)], 3.1), "lost");
  assert.equal(judge([at(3.05)], 3.1), "lost");
  assert.equal(judge([], 3.1), "lost");
});

test("a source that does not answer never wins or loses a bet", () => {
  const release = makeBet({ kind: "release", repo });
  const silent = { releases: null, commits: null };
  assert.equal(judgeRepo(release, silent, NOW + DAY_MS).result, "pending");
  assert.equal(judgeRepo(release, silent, NOW + 4 * DAY_MS).result, "unreachable");
  assert.equal(judgeRepo(release, silent, NOW + 11 * DAY_MS).result, "void");
  assert.equal(judgeCounter(makeBet(counterTerms), null, NOW + 4 * DAY_MS).result, "unreachable");
});

test("a release minutes after the deadline is said to be late, not hidden", () => {
  const late = { at: NOW + 3 * DAY_MS + 60_000, name: "v3" };
  const judged = judgeRepo(makeBet({ kind: "release", repo }), { releases: [late, at(-9)], commits: null }, NOW + 3.3 * DAY_MS);
  assert.ok(judged.result === "lost" && /v3 salió .* fuera de plazo/.test(judged.evidence) && !judged.evidence.includes("sigue siendo"));
});

test("a list that no longer reaches the deadline can't lose a bet", () => {
  const nightly = Array.from({ length: 15 }, (_, i) => at(5 - i / 12));
  const judge = (shownFrom: number | null) =>
    judgeRepo(makeBet({ kind: "release", repo }), { releases: nightly, commits: null }, NOW + 5 * DAY_MS, shownFrom).result;
  assert.equal(judge(NOW + 3.8 * DAY_MS), "void");
  assert.equal(judge(NOW - DAY_MS), "lost");
});

test("an activity bet counts the commits since it was signed", () => {
  const bet = makeBet({ kind: "activity", repo, target: 2 });
  const judge = (commits: ReturnType<typeof at>[], days: number) => judgeRepo(bet, { releases: null, commits }, NOW + days * DAY_MS).result;
  assert.equal(judge([at(-1), at(1)], 2), "pending");
  assert.equal(judge([at(-1), at(1)], 4), "lost");
  assert.equal(judge([at(2), at(1)], 2.5), "won");
});

test("a counter read long after the deadline can't win", () => {
  const bet = makeBet(counterTerms);
  assert.equal(judgeCounter(bet, "50,1%", NOW + DAY_MS).result, "won");
  assert.equal(judgeCounter(bet, "49%", NOW + DAY_MS).result, "pending");
  assert.equal(judgeCounter(bet, "49%", NOW + 3.2 * DAY_MS).result, "lost");
  assert.equal(judgeCounter(bet, "51%", NOW + 5 * DAY_MS).result, "void");
});

test("counters parse in both notations and money is refused", () => {
  assert.equal(parseCounter("1.234")?.value, 1234);
  assert.equal(parseCounter("1,234.5")?.value, 1234.5);
  assert.equal(parseCounter("44,3 %")?.value, 44.3);
  assert.equal(parseCounter("12.345%")?.value, 12.345);
  assert.equal(parseCounter("1.5k")?.value, 1500);
  assert.equal(parseCounter("1.234.567")?.value, 1234567);
  assert.equal(parseCounter("1.5k")?.step, 100);
  for (const text of ["$12", "12€", "€ 5", "n/a", "1.2.3", "23.12.2026"]) assert.equal(parseCounter(text), null);
  const counter = { id: "x", text: "10", url: "https://example.com" };
  for (const label of ["Bitcoin", "Dólar", "Muertes en carretera", "Víctimas"]) assert.equal(isBettable({ ...counter, label }), false);
  assert.equal(isBettable({ ...counter, label: "Estrellas" }), true);
});

test("deadlines fall at midnight in Madrid, also across a clock change", () => {
  assert.equal(new Date(madridMidnight(NOW, 2)).toISOString(), "2026-12-24T23:00:00.000Z");
  const beforeSpring = Date.parse("2027-03-27T12:00:00Z");
  assert.equal(new Date(madridMidnight(beforeSpring, 1)).toISOString(), "2027-03-27T23:00:00.000Z");
  assert.equal(new Date(madridMidnight(beforeSpring, 2)).toISOString(), "2027-03-28T22:00:00.000Z");
});

test("the confidence follows the pace of the repo", () => {
  const every = (days: number) => Array.from({ length: 15 }, (_, i) => at(-0.5 - i * days));
  const rate = (events: ReturnType<typeof at>[]) => {
    const past = pastHits(events, 3, 1, NOW, 90);
    assert.ok(past);
    return past.hits / past.total;
  };
  assert.equal(rate(every(1)), 1);
  assert.ok(rate(every(6)) > 0.3 && rate(every(6)) < 0.7);
  assert.equal(pastHits([], 3, 1, NOW, 90), null);
});

test("it prefers a bet with a known pace, and a silent repo gets a coin toss", () => {
  const silent: RepoEvents = { repo: { ...repo, repoKey: "s/s", repo: "s" }, releases: null, commits: null };
  const busy: RepoEvents = { repo, releases: Array.from({ length: 15 }, (_, i) => at(-1 - i * 4)), commits: [] };
  const choose = (repos: RepoEvents[]) => chooseCandidate({ repos, counters: [], readings: {} }, null, NOW);
  const known = choose([silent, busy]);
  assert.equal(known?.terms.kind, "release");
  assert.ok(known.confidence >= 50 && known.confidence <= 95);
  assert.equal(choose([silent])?.confidence, 50);
  assert.equal(choose([]), null);
});

test("a counter bet asks for a figure above the current one, from its own readings", () => {
  const counters = [{ id: "c", label: "Progreso", url: "https://example.com", text: "44.0%" }];
  const chosen = chooseCandidate({ repos: [], counters, readings: { c: [{ at: NOW - 10 * DAY_MS, value: 40 }] } }, null, NOW);
  assert.ok(chosen?.terms.kind === "counter" && chosen.terms.target > 44 && !chosen.blind);
  const full = [{ ...counters[0], text: "100%" }];
  assert.equal(chooseCandidate({ repos: [], counters: full, readings: {} }, null, NOW), null);
});

test("the score adds both sides, leaves void bets out and survives broken state", () => {
  const closed = (outcome: "won" | "lost" | "void", pick: Bet["pick"]) => ({
    bet: makeBet(counterTerms, { pick }), outcome, resolvedAt: NOW, evidence: "", lines: [], archived: false,
  });
  let state = parseState(null);
  for (const verdict of [closed("won", "with"), closed("lost", "against"), closed("lost", null), closed("void", "with")]) state = settle(state, verdict);
  assert.deepEqual(state.tally, { bets: 3, won: 1, confidenceSum: 210, picks: 2, picksRight: 2 });
  assert.match(trustOf(state.tally), /^Fanfarrón/);
  assert.deepEqual(parseState({ tally: state.tally, bet: { id: 3 } }).tally, state.tally);
});

test("every penance has its text, with nothing left to fill in", () => {
  for (const penance of ["couplets", "blackboard", "resignation", "classified"] as const) {
    const lines = fallbackLines(makeBet({ kind: "release", repo }, { penance }), "lost", 0);
    assert.ok(lines.length > 0 && !lines.join().includes("{"));
  }
  assert.match(claimOf(makeBet(counterTerms)), /llegará a 50 % antes del/);
});

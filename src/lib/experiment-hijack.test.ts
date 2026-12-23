import assert from "node:assert/strict";
import { test } from "node:test";
import { askMissingNumber, askMissingWord, askSectionCount, finesFor, gangHijack } from "./experiments/hijack-gang";
import { MAX_TRIES, REST_DAYS } from "./experiments/hijack-shared";
import { answerHijack, cleanLine, normalizeAnswer, readState, restsUntil, startHijack, type HijackPlan } from "./experiments/hijack-state";
import type { Article } from "./types";

const NOW = Date.UTC(2026, 0, 2);
const plan: HijackPlan = {
  by: "ana", byName: "Diario A", rehearsal: false, editionId: "e1", headline: "Tenemos tu portada", note: "",
  pick: { kind: "last" }, scene: "cat", paper: "kraft", question: "¿Qué se rompió?", answers: ["El jarrón"],
};
const article = (id: string, title: string, bodyMarkdown = "", sectionName = "Espacio") =>
  ({ id, title, bodyMarkdown, sectionName, sectionSlug: "s", wordCount: 100 }) as Article;

test("an answer matches without case, accents, punctuation or article", () => {
  for (const text of ["jarron", " EL JARRÓN. ", "¡jarrón!"]) assert.equal(normalizeAnswer(text), normalizeAnswer("El jarrón"));
  assert.notEqual(normalizeAnswer("jarra"), normalizeAnswer("El jarrón"));
  assert.equal(normalizeAnswer("65.2"), normalizeAnswer("65,2 %"));
  assert.equal(normalizeAnswer("La"), "la");
});

test("the tries run out, and then not even the right answer works", () => {
  let state = startHijack(readState(null, NOW), plan, NOW);
  for (let i = 0; i < MAX_TRIES; i++) state = answerHijack(state, "taza", NOW);
  assert.equal(state.current?.misses, MAX_TRIES);
  assert.ok(answerHijack(state, "jarrón", NOW).current);
  const won = answerHijack(startHijack(readState(null, NOW), plan, NOW), "Jarron", NOW);
  assert.equal(won.current, null);
  assert.equal(won.last?.outcome, "answered");
  assert.ok(!JSON.stringify(won).includes("jarrón"));
});

test("a hijack ends by itself, and its author has to rest", () => {
  const started = JSON.parse(JSON.stringify(startHijack(readState(null, NOW), plan, NOW)));
  const nextDay = readState(started, NOW + 24 * 3_600_000);
  assert.equal(nextDay.current, null);
  assert.equal(nextDay.last?.outcome, "expired");
  assert.ok(restsUntil(nextDay, "ana") > NOW + 24 * 3_600_000);
  assert.equal(restsUntil(nextDay, "leo"), 0);
  assert.equal(restsUntil(readState(started, NOW + REST_DAYS * 24 * 3_600_000), "ana"), 0);
});

test("a state nobody recognizes is an empty one", () => {
  for (const raw of [null, "x", 3, [], { current: { id: 1 }, visits: "no" }]) {
    const state = readState(raw, NOW);
    assert.equal(state.current, null);
    assert.deepEqual(state.visits, []);
  }
});

test("text of another reader is one plain line", () => {
  assert.equal(cleanLine("  hola\n\u202Eadios\u0000 "), "hola adios");
});

test("the gang asks what the edition can answer", () => {
  const articles = [article("a", "El telescopio detecta helio", "Hay poco. La galaxia Hebe está a 13.300 millones de años luz de aquí."), article("b", "Otra")];
  assert.deepEqual(askMissingWord([articles[0]])?.answers, ["telescopio"]);
  assert.deepEqual(askMissingNumber(articles)?.answers, ["13.300"]);
  assert.ok(!askMissingNumber(articles)?.question.includes("13.300"));
  assert.deepEqual(askSectionCount(articles)?.answers, ["2", "dos"]);
  assert.equal(gangHijack(0, []), null);
  for (let n = 0; n < 12; n++) assert.ok(gangHijack(n, articles)?.answers.length);
  assert.equal(new Set(finesFor("abc")).size, 3);
});

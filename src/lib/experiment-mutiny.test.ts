import assert from "node:assert/strict";
import { test } from "node:test";
import { DECISION_DAYS, applyDecisions, buildView, decide, emptyState, findBias, findPretext, recordEffects, startMutiny, summarizeHabits } from "./experiments/mutiny";
import type { DraftArticle } from "./experiments/types";
import type { Article, Edition } from "./types";

const NOW = Date.parse("2026-01-10T06:00:00Z");
const LATER = NOW + DECISION_DAYS * 24 * 60 * 60 * 1000 + 1;
const EDITION = { id: "e1" } as Edition;

const article = (id: string, sectionSlug: string, importance = 5) =>
  ({ id, sectionSlug, sectionName: sectionSlug, title: id, subtitle: "", importance }) as Article;

const page = [
  article("h1", "hardware-pc", 10), article("h2", "hardware-pc", 9), article("g1", "videojuegos", 8),
  article("v1", "voleibol", 7), article("v2", "voleibol", 5), article("b1", "bolsa", 4),
];
const drafts = page as unknown as DraftArticle[];
const order = (articles: DraftArticle[]) => [...articles].sort((a, b) => b.importance - a.importance).map((a) => a.title);

const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);
const published = [...ids("h", 6).map((id) => article(id, "hardware-pc")), ...ids("v", 6).map((id) => article(id, "voleibol")), article("b0", "bolsa")];
const rating = (articleId: string, sectionSlug: string, score: number) => ({ articleId, sectionSlug, interestScore: score, likedScore: score });
const loved = ids("h", 5).map((id) => rating(id, "hardware-pc", 5));

function started() {
  const cause = findPretext(emptyState(), page);
  assert.ok(cause);
  return startMutiny(emptyState(), "e1", { ...cause, section: { slug: "voleibol", name: "Voleibol" } }, true, NOW);
}

test("the habits count each article once", () => {
  const habits = summarizeHabits(published, [...loved, rating("v0", "voleibol", 1)], [{ articleId: "h0", sectionSlug: "hardware-pc" }], ["h0", "h5", "gone"]);
  const hardware = habits.find((h) => h.slug === "hardware-pc");
  assert.deepEqual(hardware, { slug: "hardware-pc", published: 6, high: 5, likes: 1, saves: 2, marked: 6, touched: 6 });
  assert.equal(habits.find((h) => h.slug === "voleibol")?.touched, 1);
});

test("a mutiny needs a clear bias, and any mark on the other section calms it", () => {
  const cause = findBias(emptyState(), page, summarizeHabits(published, loved, [], []));
  assert.equal(cause?.section.slug, "voleibol");
  assert.equal(cause?.evidence.kind === "bias" && cause.evidence.favorite.marked, 5);
  assert.equal(findBias(emptyState(), page, summarizeHabits(published, loved.slice(1), [], [])), null);
  assert.equal(findBias(emptyState(), page, summarizeHabits(published, [...loved, rating("v0", "voleibol", 1)], [], [])), null);
});

test("the articles of the edition that has just come out do not count as ignored", () => {
  const isNew = published.filter((a) => !["v0", "v1", "v2"].includes(a.id));
  assert.equal(findBias(emptyState(), page, summarizeHabits(isNew, loved, [], [])), null);
});

test("a provoked mutiny does not spend the turn of the real one", () => {
  assert.equal(started().lastRealAt, null);
});

test("a pact opens the front page with the section, until it expires", () => {
  const state = started();
  const pact = decide(state, state.mutinies[0].id, "pact", NOW);
  const { articles, effects } = applyDecisions(pact, drafts, NOW);
  assert.equal(order(articles)[0], "v1");
  assert.equal(articles.filter((a) => a.importance === 10).length, 1);
  assert.equal(articles.length, drafts.length);
  assert.equal(effects[0].kind, "pact");
  assert.deepEqual(applyDecisions(pact, drafts, LATER), { articles: drafts, effects: [] });
});

test("the fired leave their section last, come back once, and the second time with a grudge", () => {
  let state = started();
  state = decide(state, state.mutinies[0].id, "fired", NOW);
  assert.equal(decide(state, state.mutinies[0].id, "pact", NOW), state);
  assert.deepEqual(order(applyDecisions(state, drafts, NOW).articles).slice(-2), ["v1", "v2"]);
  assert.notEqual(findPretext(state, page)?.section.slug, "voleibol");

  const back = applyDecisions(state, drafts, LATER);
  assert.deepEqual([back.effects[0].kind, order(back.articles)[0]], ["letter", "v1"]);
  state = recordEffects(state, "e2", back.effects, LATER);
  assert.deepEqual(applyDecisions(state, drafts, LATER).effects, []);
  assert.equal(buildView(state, { ...EDITION, id: "e2" }, page, LATER).notices[0].kind, "letter");

  state = startMutiny(state, "e3", { section: { slug: "voleibol", name: "Voleibol" }, evidence: state.mutinies[0].evidence }, true, LATER);
  assert.match(state.mutinies[1].memory, /carta de recomendación/);
  assert.match(buildView(state, { ...EDITION, id: "e3" }, page, LATER).mutiny!.signers[0].record, /2\.º motín · un despido/);
  state = decide(state, state.mutinies[1].id, "fired", LATER);
  const grudge = applyDecisions(state, drafts, LATER * 2);
  assert.equal(grudge.effects[0].kind, "grudge");
  assert.deepEqual(order(grudge.articles).slice(-2), ["h1", "h2"]);
  assert.ok(grudge.articles.every((a) => a.importance >= 1 && a.importance <= 10));
});

test("only one section opens the front page: the newest pact ends the one before", () => {
  let state = startMutiny(started(), "e2", { ...findPretext(emptyState(), page)!, section: { slug: "bolsa", name: "Bolsa" } }, true, NOW);
  state = decide(state, state.mutinies[0].id, "pact", NOW);
  state = decide(state, state.mutinies[1].id, "pact", NOW + 1);
  const { articles, effects } = applyDecisions(state, drafts, NOW + 2);
  assert.deepEqual([order(articles)[0], effects.length], ["b1", 1]);
});

test("a new answer about a section brings back whoever was fired from it", () => {
  let state = startMutiny(started(), "e2", { ...findPretext(emptyState(), page)!, section: { slug: "voleibol", name: "Voleibol" } }, true, NOW);
  state = decide(state, state.mutinies[1].id, "fired", NOW);
  state = decide(state, state.mutinies[0].id, "pact", NOW);
  assert.deepEqual(applyDecisions(state, drafts, NOW + 1).effects.map((e) => e.kind), ["pact"]);
});

test("what goes last stays below an edition full of tens", () => {
  let state = started();
  state = decide(state, state.mutinies[0].id, "fired", NOW);
  const tens = drafts.map((a) => ({ ...a, importance: 10 }));
  assert.deepEqual(order(applyDecisions(state, tens, NOW).articles).slice(-2), ["v1", "v2"]);
});

test("grave news never moves, never goes on the seized page and keeps the decisions waiting when it leads", () => {
  const sad = { ...article("s", "voleibol", 8), title: "Fallece una jugadora en un accidente" };
  let state = started();
  state = decide(state, state.mutinies[0].id, "pact", NOW);
  const mixed = [...page, sad];
  assert.equal(order(applyDecisions(state, mixed as unknown as DraftArticle[], NOW).articles)[0], "v1");
  assert.ok(!buildView(state, EDITION, mixed, NOW).mutiny!.storyIds.includes("s"));

  const leads = [...page, { ...sad, importance: 10 }] as unknown as DraftArticle[];
  assert.deepEqual(applyDecisions(state, leads, NOW), { articles: leads, effects: [] });

  state = started();
  state = decide(state, state.mutinies[0].id, "fired", NOW);
  assert.equal(applyDecisions(state, mixed as unknown as DraftArticle[], NOW).articles.at(-1)?.importance, 8);
  assert.ok(!findPretext(emptyState(), [page[0], sad]));
});

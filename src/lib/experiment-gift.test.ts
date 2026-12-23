import "./test-local-store";
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkOrder, gift, openGift, sweepState, type GiftState } from "./experiments/gift";
import { clip, issueFromDraft, issueFromHeadlines, mentionsTopic, type TopicSource } from "./experiments/gift-issue";
import { makeWordSearch, puzzleWords } from "./experiments/gift-puzzle";
import { mastheadFor, type GiftView } from "./experiments/gift-rules";
import { createGiftToken, hashGiftToken, readGiftToken } from "./experiments/gift-token";
import type { ReadContext } from "./experiments/types";
import { FIRST_JOURNAL_ID } from "./journal";
import { getExperimentState, saveEnabledExperiments, saveExperimentState } from "./storage";

const HOUR = 3_600_000;
const order = { recipient: "Marta", topics: ["Tortugas", "Pan"], dedication: "Para ti" };
const source = (topic: string, n: number): TopicSource => ({
  topic, title: `Noticia de ${topic} ${n}`, url: `https://medio.test/${topic}/${n}`, sourceName: "Medio", pubDate: "22 dic 2026",
  snippet: `Un extracto sobre ${topic}.`, articleText: "", verifiedImages: n === 2 ? ["https://medio.test/foto.jpg"] : ["http://medio.test/insegura.jpg"],
});
const sources = [source("Tortugas", 1), source("Tortugas", 2), source("Pan", 1)];
const issue = issueFromHeadlines(order, sources)!;

async function shelve(expiresAt: number) {
  const token = createGiftToken(FIRST_JOURNAL_ID);
  const state: GiftState = {
    made: [Date.now()], workingSince: null,
    gifts: [{ id: "g1", tokenHash: hashGiftToken(token), createdAt: Date.now(), expiresAt, issue }],
  };
  await saveExperimentState(FIRST_JOURNAL_ID, "gift", state);
  return token;
}

const ctx = {
  journalId: FIRST_JOURNAL_ID, edition: null, articles: [],
  loadState: () => getExperimentState(FIRST_JOURNAL_ID, "gift"),
  saveState: (value: unknown) => saveExperimentState(FIRST_JOURNAL_ID, "gift", value),
  askGemini: async () => null,
} as ReadContext;

test("a token hides its journal and only opens untouched and with the same secret", () => {
  const token = createGiftToken(FIRST_JOURNAL_ID);
  assert.equal(readGiftToken(token), FIRST_JOURNAL_ID);
  assert.ok(!Buffer.from(token, "base64url").toString("hex").includes(FIRST_JOURNAL_ID.replaceAll("-", "")));
  assert.notEqual(token, createGiftToken(FIRST_JOURNAL_ID));
  for (const i of [0, 30, 45, 70]) {
    assert.equal(readGiftToken(token.slice(0, i) + (token[i] === "A" ? "B" : "A") + token.slice(i + 1)), null);
  }
  for (const bad of ["", "muestra", token.slice(1), `${token}A`]) assert.equal(readGiftToken(bad), null);
  process.env.SESSION_SECRET = "another";
  assert.equal(readGiftToken(token), null);
  delete process.env.SESSION_SECRET;
});

test("a link opens until it expires, is replaced, withdrawn or the experiment is off", async () => {
  await saveEnabledExperiments(FIRST_JOURNAL_ID, ["gift"]);
  const token = await shelve(Date.now() + HOUR);
  assert.equal((await openGift(token))?.issue.recipient, "Marta");
  assert.equal(await openGift(createGiftToken(FIRST_JOURNAL_ID)), null, "a genuine token of no gift");

  await saveEnabledExperiments(FIRST_JOURNAL_ID, []);
  assert.equal(await openGift(token), null);
  await saveEnabledExperiments(FIRST_JOURNAL_ID, ["gift"]);

  const relinked = (await gift.act!(ctx, { type: "relink", id: "g1" })) as GiftView;
  assert.equal(await openGift(token), null);
  const fresh = relinked.link!.path.split("/").pop()!;
  assert.ok(await openGift(fresh));

  const withdrawn = (await gift.act!(ctx, { type: "withdraw", id: "g1" })) as GiftView;
  assert.deepEqual([withdrawn.gifts.length, withdrawn.left], [0, 2]);
  assert.equal(await openGift(fresh), null);
  assert.ok(!JSON.stringify(await ctx.loadState()).includes("Marta"));
});

test("the visit after the expiry erases the copy, also with the experiment off", async () => {
  const token = await shelve(Date.now() - 1);
  await saveEnabledExperiments(FIRST_JOURNAL_ID, []);
  assert.equal(await openGift(token), null);
  assert.ok(!JSON.stringify(await ctx.loadState()).includes("Marta"));
});

test("the browser of the giver never gets the hash or the content", async () => {
  await shelve(Date.now() + HOUR);
  const view = JSON.stringify(await gift.read!(ctx));
  assert.ok(!/tokenHash|dedication|Para ti/.test(view));
});

test("one at a time and three a day", async () => {
  const now = Date.now();
  const create = { type: "create", ...order };
  await ctx.saveState({ made: [now], workingSince: now, gifts: [] });
  await assert.rejects(async () => gift.act!(ctx, create), /rotativa/);
  await ctx.saveState({ made: [now, now, now], workingSince: now - 2 * 60_000, gifts: [] });
  await assert.rejects(async () => gift.act!(ctx, create), /no queda papel/);
});

test("of two orders at once only one is printed, and one without news leaves no trace", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("", { status: 500 }));
  await ctx.saveState({ made: [], workingSince: null, gifts: [] });
  const create = async () => gift.act!(ctx, { type: "create", ...order }).then(() => "", (err: Error) => err.message);
  const answers = (await Promise.all([create(), create()])).sort();
  assert.match(answers[0], /No hemos encontrado/);
  assert.match(answers[1], /rotativa/);
  assert.deepEqual(await ctx.loadState(), { made: [], workingSince: null, gifts: [] });
});

test("a run that dies stops blocking after a minute", () => {
  const now = Date.now();
  const at = (age: number) => sweepState({ made: [], workingSince: now - age, gifts: [] }, now).state.workingSince;
  assert.ok(at(50_000));
  assert.equal(at(61_000), null);
});

test("a broken state reads as an empty one", () => {
  for (const raw of [null, 7, "x", { gifts: "no" }, { gifts: [{ id: 1 }], made: null }]) {
    assert.deepEqual(sweepState(raw, Date.now()).state, { made: [], workingSince: null, gifts: [] });
  }
});

test("the order is cleaned and checked", () => {
  const clean = checkOrder({ recipient: " Mar\u202Eta\n", topics: ["Pan", " pan ", "", "Tortugas"], dedication: "Uno\n\n\ndos" });
  assert.deepEqual(clean, { recipient: "Mar ta", topics: ["Pan", "Tortugas"], dedication: "Uno\ndos" });
  assert.throws(() => checkOrder({ ...order, topics: ["Pan", "PAN"] }), /entre 2 y 4/);
  assert.throws(() => checkOrder({ ...order, recipient: "…" }), /para quién/);
  assert.throws(() => checkOrder({ ...order, dedication: " " }), /dedicatoria/);
});

test("a draft keeps only stories with a real source", () => {
  const body = "Un texto con la longitud suficiente para contar como noticia.";
  const result = issueFromDraft(order, sources, {
    articles: [
      { topic: "tortugas", title: "**Una**", body, sources: [1, 1] },
      { topic: "Pan", title: "Sin fuente", body, sources: [99] },
      { topic: "Inventado", title: "Dos", body, sources: [2] },
      "basura",
    ],
  });
  assert.equal(result?.kind, "issue");
  if (result?.kind !== "issue") return;
  assert.deepEqual(result.issue.stories.map((s) => [s.topic, s.title, s.sources.length]), [["Tortugas", "Una", 1], ["Pan", "Dos", 1]]);
  assert.deepEqual(result.issue.stories.map((s) => s.image), ["https://medio.test/foto.jpg", null], "only https pictures");
  assert.ok(result.issue.horoscope);
  assert.equal(issueFromDraft(order, sources, { articles: [] }), null);
  assert.deepEqual(issueFromDraft(order, sources, { rejected: "acoso" }), { kind: "rejected", reason: "acoso" });
  assert.equal(issueFromDraft(order, sources, { rejected: "null", articles: [] }), null);
});

test("without Gemini each topic gets its turn, and unrelated news are left out", () => {
  assert.equal(issue.written, false);
  assert.ok(issue.stories[0].image);
  assert.deepEqual(new Set(issue.stories.map((s) => s.topic)), new Set(order.topics));
  assert.equal(issueFromHeadlines({ ...order, topics: ["Ajedrez", "Pan"] }, sources), null);
  assert.ok(mentionsTopic("IA", "La IA avanza") && !mentionsTopic("IA", "Suecia avanza"));
  assert.ok(mentionsTopic("Tortugas marinas", "Una tortuga"));
});

test("texts are cut at a sentence or a word", () => {
  assert.equal(clip("Una frase entera. Otra que no cabe", 25), "Una frase entera.");
  assert.equal(clip("palabras largas seguidas", 18), "palabras largas…");
  assert.equal(clip("**C# 14** y `#MeToo`", 50), "C# 14 y #MeToo");
});

test("the puzzle hides every word and is always the same for the same copy", () => {
  const words = puzzleWords("Begoña", ["Pan de pueblo", "F1", "Trenes nocturnos"]);
  assert.deepEqual(words, ["BEGOÑA", "PUEBLO", "NOCTURNOS"]);
  const puzzle = makeWordSearch(words, "seed");
  assert.deepEqual(puzzle, makeWordSearch(words, "seed"));
  assert.deepEqual(puzzle.words, words);
  const at = (r: number, c: number) => puzzle.grid[r]?.[c];
  for (const word of words) {
    const found = puzzle.grid.some((row, r) => row.some((_, c) =>
      [[0, 1], [1, 0], [1, 1], [-1, 1]].some(([dr, dc]) => [...word].every((l, i) => at(r + dr * i, c + dc * i) === l))));
    assert.ok(found, word);
  }
});

test("the masthead contracts the article", () => {
  assert.equal(mastheadFor("el abuelo"), "El Diario del abuelo");
  assert.equal(mastheadFor("Elena"), "El Diario de Elena");
});

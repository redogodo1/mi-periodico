import assert from "node:assert/strict";
import { test } from "node:test";
import { CAST, CHARACTER_IDS, FICUS } from "./experiments/director-cast";
import {
  INTERIM_EDITIONS, applyLine, die, elect, isGrave, isTragedy, newReign, newState, parseState, publish, reserveWriting, view, type Reactions, type World,
} from "./experiments/director-state";
import { director } from "./experiments/director";
import type { ReadContext } from "./experiments/types";
import type { Article, Edition, EditionSlot } from "./types";

const NOW = new Date("2026-03-01T06:30:00Z");
const NONE: Reactions = { likes: [], ratings: [] };
const half = () => 0.5;

const edition = (id: string, slot: EditionSlot = "morning"): Edition => ({ id, slot, editionDate: "2026-03-01", title: "", summary: "", createdAt: NOW.toISOString() });
const article = (id: string, extra: Partial<Article> = {}): Article => ({
  id, editionId: "e", sectionSlug: "videojuegos", sectionName: "Videojuegos", title: `Noticia ${id}`, subtitle: "", bodyMarkdown: "x", wordCount: 250,
  verificationStatus: "corroborated", verificationNote: "", coverImageUrl: "", inlineImages: [], youtubeVideos: [],
  sourceLinks: [{ title: "", url: "https://example.com", isOfficial: false }], importance: 7, publishedAt: NOW.toISOString(), ...extra,
});
const news = ["a", "b", "c", "d"].map((id) => article(id));
const mourning = [...news, article("t", { sectionSlug: "politica", title: "Un terremoto deja decenas de muertos" })];

const world = (): World => ({ reign: newReign("evaristo", NOW, half), vacancy: null, fallen: [], records: [] });
function age(w: World, editions: number, slot: EditionSlot = "morning", articles = news) {
  for (let i = 0; i < editions; i++) publish(w, edition(`${slot}${w.records.length}-${w.reign?.age}-${i}`, slot), articles, null, NONE, NOW, half);
}

test("every director has editorials for any edition, and never repeats a note", () => {
  for (const id of CHARACTER_IDS) {
    for (let i = 0; i < 20; i++) {
      const { piece, notes } = reserveWriting(id, edition(`x${i}`), news);
      assert.ok(piece.title && piece.body.length);
      assert.ok(!/undefined|NaN/.test(piece.body.join()));
      assert.equal(new Set(notes.map((n) => n.articleId)).size, notes.length);
    }
  }
});

test("the line moves one point at most and never sinks a grave article", () => {
  const list = [
    article("r", { verificationStatus: "rumor" }),
    article("g", { verificationStatus: "rumor", title: "Fallece una actriz" }),
    article("s", { sourceLinks: [...news[0].sourceLinks, ...news[0].sourceLinks], importance: 10 }),
  ];
  const by = Object.fromEntries(applyLine("evaristo", list).articles.map((a) => [a.id, a.importance]));
  assert.deepEqual(by, { r: 6, g: 7, s: 10 });
});

test("grave words are told from the everyday ones", () => {
  assert.ok(isTragedy(mourning[4]));
  assert.ok(!isGrave(article("k", { title: "Cómo ser secuestrado en un juego" })));
  assert.ok(isGrave({ title: "Muere a los 90 años un actor", subtitle: "" }));
  for (const title of ["Mueren doce personas en un accidente", "Murió ayer", "Un muerto en la carretera", "Un vecino asesinó a otro"]) {
    assert.ok(isGrave({ title, subtitle: "" }), title);
  }
  for (const title of ["Un accidente deja doce fallecidos", "Hallan un cadáver", "Un ataque causa 20 heridos"]) assert.ok(isTragedy({ title, subtitle: "" }), title);
  for (const title of ["Una violación de datos afecta a un banco", "Víctimas de phishing recuperan su dinero", "Secuestro de cuentas"]) {
    assert.ok(!isGrave({ title, subtitle: "" }), title);
  }
  assert.ok(!isGrave({ title: "La guerra de precios de las tarjetas", subtitle: "Amortiguado el golpe" }));
});

test("a tragedy silences the director and puts his death off", () => {
  const w = world();
  w.reign!.age = w.reign!.lifespan + 20;
  assert.equal(publish(w, edition("t"), mourning, null, NONE, NOW, half), null);
  assert.ok(w.reign);
  assert.equal(w.records[0].notes.length, 0);
  assert.equal(w.records[0].omen, null);
  age(w, 1);
  assert.equal(w.reign, null);
});

test("only scheduled editions age him, and all of them count", () => {
  const w = world();
  age(w, 100, "manual");
  assert.equal(w.reign!.age, 0);
  assert.equal(w.reign!.tally.editions, 100);
  age(w, w.reign!.lifespan - 1);
  assert.ok(w.reign);
  age(w, 1);
  assert.equal(w.fallen[0].articles, w.fallen[0].editions * news.length);
  assert.equal(w.vacancy!.candidates.length, 3);
  assert.ok(!w.vacancy!.candidates.includes("evaristo"));
});

test("the same edition is not counted twice", () => {
  const w = world();
  for (let i = 0; i < 2; i++) publish(w, edition("same"), news, null, NONE, NOW, half);
  assert.equal(w.reign!.tally.editions, 1);
});

test("without votes the plant rules and then the newsroom chooses", () => {
  const w = world();
  die(w, edition("death"), null, NONE, NOW, half);
  const { candidates } = w.vacancy!;
  age(w, INTERIM_EDITIONS - 1);
  assert.equal(w.records[0].by, "ficus");
  assert.deepEqual(w.records[0].piece.body, FICUS.statements[INTERIM_EDITIONS - 2]);
  age(w, 1);
  assert.ok(candidates.includes(w.reign!.id));
  assert.equal(w.records[0].arrival, "newsroom");
  const reopened = view({ live: w, rehearsal: null, pending: null }, edition("death"), news).scene;
  assert.ok(reopened?.kind === "death" && reopened.election === null);
});

test("there are always three candidates, and none of the last three directors", () => {
  const w = world();
  for (let i = 0; i < 25; i++) {
    die(w, edition(`d${i}`), null, NONE, NOW, Math.random);
    const recent = w.fallen.slice(-3).map((f) => f.id);
    assert.equal(w.vacancy!.candidates.length, 3);
    assert.ok(w.vacancy!.candidates.every((id) => !recent.includes(id)));
    elect(w, w.vacancy!.candidates[0], "reader", edition(`d${i}`), news, NOW, Math.random);
  }
  assert.equal(new Set(w.fallen.slice(0, 10).map((f) => f.id)).size, 10);
});

test("each omen is told once, in order, and grave days only put them off", () => {
  const w = world();
  w.reign!.lifespan = 1000;
  const told: string[] = [];
  for (let i = 0; i < 200; i++) {
    publish(w, edition(`o${i}`), i % 3 ? mourning : news, null, NONE, NOW, half);
    if (w.records[0].omen) told.push(w.records[0].omen);
    if (w.reign!.age > w.reign!.omens[2] + 30) break;
  }
  const { falseAlarm, omens } = CAST.evaristo;
  assert.deepEqual(told, [falseAlarm, omens.cough, omens.delegates, omens.will]);
});

test("the list another edition left behind is not counted", () => {
  const w = world();
  publish(w, edition("one"), news, { up: ["De otra edición"], down: [] }, NONE, NOW, half);
  assert.equal(w.records[0].moved, null);
  publish(w, edition("two"), news, { up: ["Noticia a"], down: ["Noticia b"] }, NONE, NOW, half);
  assert.equal(w.reign!.tally.moved, 2);
});

test("the newsroom does not swear anybody in on a day of mourning", () => {
  const w = world();
  die(w, edition("death"), null, NONE, NOW, half);
  age(w, INTERIM_EDITIONS + 2, "morning", mourning);
  assert.equal(w.reign, null);
  assert.deepEqual(w.records[0].piece.body, FICUS.sober);
  age(w, 1);
  assert.ok(w.reign);
});

test("an editorial never picks on a death, even when there is nothing else, nor an obituary", () => {
  const sad = article("s", { title: "Fallece una actriz" });
  assert.doesNotMatch(reserveWriting("maximo", edition("x"), [sad]).piece.body.join(), /Fallece/);
  const w = world();
  die(w, edition("d"), null, { ratings: [], likes: [{ sectionSlug: "cine", articleTitle: sad.title, createdAt: "2026-03-02T00:00:00Z" }] }, NOW, half);
  assert.equal(w.fallen[0].likes, 1);
  assert.equal(w.fallen[0].favourite, null);
});

/** The hooks with a state in memory, through JSON as the database does. */
function hooks(articles = news, reply: unknown = null) {
  let saved: string | null = null;
  let calls = 0;
  const ctx: ReadContext = {
    journalId: "j", edition: edition("screen"), articles,
    loadState: async <T>() => (saved ? (JSON.parse(saved) as T) : null),
    saveState: async (value) => { saved = JSON.stringify(value); },
    askGemini: async <T>() => { calls++; return reply as T | null; },
  };
  return { ctx, calls: () => calls, state: () => parseState(JSON.parse(saved!))! };
}
type View = ReturnType<typeof view>;

test("a rehearsal leaves the real director exactly as he was", async () => {
  const { ctx, state } = hooks();
  await director.read!(ctx);
  const before = structuredClone(state().live);
  const dead = (await director.act!(ctx, { type: "rehearse", step: "death" })) as View;
  assert.equal(dead.scene?.kind, "death");
  const candidate = state().rehearsal!.vacancy!.candidates[0];
  const elected = (await director.act!(ctx, { type: "vote", candidate })) as View;
  assert.equal(elected.current, CAST[candidate].name);
  await assert.rejects(director.act!(ctx, { type: "vote", candidate }), /urna/);
  const undone = (await director.act!(ctx, { type: "undo" })) as View;
  assert.equal(undone.rehearsal, false);
  assert.deepEqual(state().live, before);
});

test("the browser never learns when he will die", async () => {
  const { ctx } = hooks();
  assert.doesNotMatch(JSON.stringify(await director.read!(ctx)), /lifespan|falseAlarm|"age"|"omens"/);
});

test("Gemini is asked once per edition, and an invented figure is turned down", async () => {
  const generation = { slot: "morning" as const, log: () => {} };
  const good = { title: "Una columna", body: ["Me gusta."], notes: [{ article: 1, text: "Bien." }, { article: 99, text: "Nada." }] };
  for (const [reply, fresh] of [[good, true], [{ ...good, body: ["Sube un 99 %."] }, false], [{ ...good, body: ["Llega 1 de cada dos."] }, false],
    [{ ...good, body: ["Esto lo lamentará Fulanito."] }, false], [null, false]] as const) {
    const { ctx, calls, state } = hooks(news, reply);
    await director.read!(ctx);
    await director.afterSave!({ ...ctx, ...generation }, edition("new"), news);
    assert.equal(calls(), 1);
    const [record] = state().live.records;
    assert.equal(record.fresh, fresh);
    if (fresh) assert.deepEqual(record.notes, [{ articleId: "b", text: "Bien." }]);
    await assert.rejects(director.act!({ ...ctx, edition: edition("new") }, { type: "write" }));
    assert.equal(calls(), 1);
  }
});

test("a new edition ends the rehearsal, and there is none over a tragedy", async () => {
  const { ctx, state } = hooks();
  await director.read!(ctx);
  await director.act!(ctx, { type: "rehearse", step: "death" });
  await director.afterSave!({ ...ctx, slot: "morning", log: () => {} }, edition("new"), news);
  assert.equal(state().rehearsal, null);
  await assert.rejects(director.act!({ ...ctx, articles: mourning }, { type: "rehearse", step: "death" }), /triste/);
});

test("a date that cannot be drawn is not a state", () => {
  const state = newState("j", null, [], NOW, half);
  state.live.reign!.since = "ayer";
  assert.equal(parseState(state), null);
});

test("a new state is valid without an edition", () => {
  assert.ok(parseState(JSON.parse(JSON.stringify(newState("j", null, [], NOW, half)))));
});

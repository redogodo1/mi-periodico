import assert from "node:assert/strict";
import { test } from "node:test";
import { mole, pickMole, settle, type MoleState, type MoleView } from "./experiments/mole";
import { applyPatch, falsify, findTargets, listFigures, parseNumber, seal, unseal } from "./experiments/mole-figures";
import type { GenerationContext } from "./experiments/types";
import { scheduledPublishAt } from "./publish-time";
import type { Article, Edition } from "./types";

const article = (bodyMarkdown: string, extra: Partial<Article> = {}): Article => ({
  id: "a1",
  editionId: "e1",
  sectionSlug: "espacio-motor",
  sectionName: "Espacio",
  title: "Una sonda llega a su órbita",
  subtitle: "La misión sigue su plan",
  bodyMarkdown,
  wordCount: 100,
  verificationStatus: "corroborated",
  verificationNote: "",
  coverImageUrl: "",
  inlineImages: [],
  youtubeVideos: [],
  sourceLinks: [{ title: "Fuente", url: "https://example.com/a", isOfficial: false }],
  importance: 5,
  publishedAt: "2026-12-22T05:30:00Z",
  ...extra,
});
const GOOD = "La sonda tardará **22 horas** en dar la vuelta al planeta.";

test("a harmless figure with a source is a target", () => {
  const [target] = findTargets(article(GOOD));
  assert.equal(target.original, "22");
  assert.notEqual(target.fake, "22");
  assert.equal(applyPatch(GOOD, target), GOOD.replace("22", target.fake));
});

test("doubtful figures are never targets", () => {
  const none = (body: string, extra?: Partial<Article>) => assert.deepEqual(findTargets(article(body, extra)), [], body);
  none(GOOD, { sectionSlug: "bolsa" });
  none(GOOD, { sectionSlug: "una-seccion-nueva" });
  none(GOOD, { sourceLinks: [] });
  none(GOOD, { verificationStatus: "rumor" });
  none(GOOD, { title: "Una vuelta en 22 horas" });
  none(`${GOOD}\n\n* Periodo: 22 horas`);
  none(`${GOOD}\n\nEn el accidente hubo heridos.`);
  none("La nueva cuesta 300 euros.");
  none("Llega el 22 de diciembre de 2026.");
  none("El despegue es a las 15:00 horas.");
  none("Ya está la versión 27.0 del sistema.");
  none("Se recomienda cargarla durante 12 horas.");
  none("Usa una fuente de 750 W y no la calientes a más de 90 °C.");
  none("Ha crecido un 580% este mes.");
  none("Según Fulano Mengánez, tardará 22 horas.");
  none("Mejora de 35 fps a 60 fps.");
  none("El commit `12 horas` arregla el reloj.");
  none("El juego estará gratis durante 48 horas.");
  none("Los radares saltarán a partir de 132 km/h.");
  none("Dormir 9,5 horas seguidas es lo ideal.");
  none("Despidió al 15% de la plantilla.");
  none("El móvil lleva 12 GB de memoria.");
  none(`${GOOD}\n\nYa está a la venta.`);
  none(GOOD, { sectionSlug: "creadores-entretenimiento" });
  none(GOOD, { subtitle: "El creador de contenido sigue su serie" });
});

test("the lie keeps the magnitude, the decimals and the limits", () => {
  for (const [original, unit] of [["97,2", "%"], ["50", "%"], ["12.63", "%"], ["4.608", "núcleos"], ["22", "horas"], ["100", "idiomas"]]) {
    const value = parseNumber(original);
    for (let i = 0; i < 50; i++) {
      const fake = falsify(original, unit, () => i / 50)!;
      const lie = parseNumber(fake);
      assert.ok(Math.abs(lie - value) / value >= 0.14 && lie < value * 2 && lie > value / 2, `${original} ${fake}`);
      assert.equal(fake.replace(/\d/g, "").length, original.replace(/\d/g, "").length, `${original} ${fake}`);
      if (unit === "%") assert.ok(lie > 0 && lie < 100);
    }
  }
});

test("the lie never contradicts another figure of its kind", () => {
  for (let i = 0; i < 20; i++) {
    const [idiomas] = findTargets(article("Reconoce **54 idiomas** sin conexión.", { title: "Un traductor con más de 50 idiomas" }), () => i / 20);
    assert.ok(parseNumber(idiomas.fake) > 50, idiomas.fake);
    const [fps] = findTargets(article("Alcanza una media de 35 fps.", { title: "El port supera los 30 FPS" }), () => i / 20);
    assert.ok(parseNumber(fps.fake) > 30, fps.fake);
  }
});

test("only the guilty article opens the seal", () => {
  const patch = { at: 30, original: "4.608", fake: "5.850" };
  const sealed = seal(patch, "a1");
  assert.deepEqual(unseal(sealed, "a1"), patch);
  assert.equal(unseal(sealed, "a2"), null);
  assert.equal(unseal("basura!", "a1"), null);
});

test("a text that is not the expected one is left alone", () => {
  assert.equal(applyPatch("Otro texto", { at: 3, original: "22", fake: "31" }), "Otro texto");
});

const others = ["a2", "a3", "a4"].map((id, i) => article(`Pesa ${5 + i} kilos.`, { id }));
const articles = [article(GOOD), ...others];

test("no mole without enough suspects, or when another article tells the same figure", () => {
  assert.equal(pickMole([article(GOOD)]), null);
  assert.equal(pickMole(articles)?.target.articleId, "a1");
  assert.equal(pickMole([...articles, article("Tarda 22 horas.", { id: "a5", sectionSlug: "politica" })]), null);
  assert.equal(pickMole([...articles, article("Nada.", { id: "a5", title: "Tarda 22 HORAS" })]), null);
});

/** Runs the experiment over a state in memory, at a given time. */
function setup(t: { mock: { method: typeof import("node:test").mock.method } }, state: { value: unknown }) {
  let now = 0;
  t.mock.method(Date, "now", () => now);
  const base = {
    journalId: "j",
    loadState: async () => structuredClone(state.value) as never,
    saveState: async (v: unknown) => void (state.value = structuredClone(v)),
    askGemini: async () => null,
  };
  const edition = (editionDate: string, slot: Edition["slot"] = "morning"): Edition => ({
    id: `${editionDate}-${slot}`, slot, editionDate, title: "", summary: "", createdAt: "",
  });
  return {
    setNow: (iso: string) => (now = Date.parse(iso)),
    publish: (date: string, slot?: Edition["slot"]) =>
      mole.afterSave!({ ...base, slot: slot ?? "morning", log() {} } as GenerationContext, edition(date, slot), articles),
    read: (date: string, slot?: Edition["slot"]) => mole.read!({ ...base, edition: edition(date, slot), articles }) as Promise<MoleView>,
    act: (date: string, action: unknown) => mole.act!({ ...base, edition: edition(date), articles }, action) as Promise<MoleView>,
  };
}

test("one real game a week, closed at 18:40 in Madrid, with its correction", async (t) => {
  const state: { value: unknown } = { value: null };
  const game = setup(t, state);
  game.setNow("2026-12-22T05:30:00Z");
  await game.publish("2026-12-22", "evening");
  assert.equal(state.value, null);
  await game.publish("2026-12-22");
  let view = await game.read("2026-12-22");
  assert.equal(view.open?.closesAt, scheduledPublishAt("evening", "2026-12-22").getTime());
  assert.ok(!/"(?:fake|original|at|articleId)"/.test(JSON.stringify(view.open)));
  assert.equal((await game.read("2026-12-21")).open, null);

  game.setNow("2026-12-22T17:40:00Z");
  view = await game.read("2026-12-22", "evening");
  assert.equal(view.open, null);
  assert.equal(view.corrections[0].result, "expired");
  assert.equal(view.corrections[0].original, "22");
  assert.deepEqual(view.score, { caught: 0, escaped: 1, streak: 0 });

  game.setNow("2026-12-28T05:30:00Z");
  // Many tests must not make it forget when the last real one was
  for (let i = 0; i < 20; i++) {
    const { open } = await game.act("2026-12-28", { type: "infiltrate" });
    await game.act("2026-12-28", { type: "surrender", gameId: open!.id });
  }
  await game.publish("2026-12-28");
  assert.equal((await game.read("2026-12-28")).open, null);
  assert.deepEqual((await game.read("2026-12-28")).score, { caught: 0, escaped: 1, streak: 0 });
  game.setNow("2026-12-29T05:30:00Z");
  await game.publish("2026-12-29");
  assert.equal((await game.read("2026-12-29")).open?.test, false);
});

test("the accusations: absolved, close and caught", async (t) => {
  const state: { value: unknown } = { value: null };
  const game = setup(t, state);
  game.setNow("2026-12-22T05:30:00Z");
  await game.publish("2026-12-22");
  const { open } = await game.read("2026-12-22");
  const accuse = (articleId: string, at: number) => game.act("2026-12-22", { type: "accuse", gameId: open!.id, articleId, at });
  const view = await accuse("a2", listFigures(others[0].bodyMarkdown)[0].at);
  assert.equal(view.open?.accusations[0].verdict, "absolved");
  assert.equal(view.open?.triesLeft, 2);
  await assert.rejects(accuse("a2", listFigures(others[0].bodyMarkdown)[0].at));
  await assert.rejects(accuse("a1", 0));
  await assert.rejects(accuse("no-existe", 0));
  await assert.rejects(game.act("2026-12-22", { type: "otra" }));
  const end = await accuse("a1", unseal(open!.sealed, "a1")!.at);
  assert.equal(end.corrections[0].result, "caught");
  assert.deepEqual(end.score, { caught: 1, escaped: 0, streak: 1 });
});

test("a test replaced by another leaves its correction, also in later editions", async (t) => {
  const state: { value: unknown } = { value: null };
  const game = setup(t, state);
  game.setNow("2026-12-22T10:00:00Z");
  await game.act("2026-12-22", { type: "infiltrate" });
  const again = await game.act("2026-12-22", { type: "infiltrate" });
  assert.ok(again.open);
  assert.equal(again.corrections[0].original, "22");
  game.setNow("2026-12-23T05:30:00Z");
  assert.equal((await game.read("2026-12-23")).corrections[0].result, "expired");
});

test("three misses end the game, and an unreadable state starts over", async (t) => {
  const state: { value: unknown } = { value: { games: "roto" } };
  const game = setup(t, state);
  game.setNow("2026-12-22T10:00:00Z");
  const { open } = await game.act("2026-12-22", { type: "infiltrate" });
  let view: MoleView | null = null;
  for (const a of others) {
    view = await game.act("2026-12-22", { type: "accuse", gameId: open!.id, articleId: a.id, at: listFigures(a.bodyMarkdown)[0].at });
  }
  assert.equal(view!.corrections[0].result, "outOfTries");
  assert.deepEqual(view!.score, { caught: 0, escaped: 0, streak: 0 });
  assert.equal(settle(state.value as MoleState, Date.now() + 1e10).escaped, 0);
});

test("says so when no article is fit", async (t) => {
  const { ExperimentError } = await import("./experiments/types");
  const state: { value: unknown } = { value: null };
  const ctx = {
    journalId: "j", loadState: async () => null, saveState: async (v: unknown) => void (state.value = v), askGemini: async () => null,
    edition: { id: "e1", slot: "morning", editionDate: "2026-12-22", title: "", summary: "", createdAt: "" } as Edition,
    articles: others,
  };
  await assert.rejects(mole.act!(ctx, { type: "infiltrate" }), ExperimentError);
  assert.equal(state.value, null);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  changeKind, findFigure, findScore, findTeams, findVersion, isGrim, launchStatus, lookOnScreen, pickLook, rankShapes, treemap,
  type ShapeData,
} from "./experiments/shape-rules";
import type { Article } from "./types";

let next = 0;
const article = (sectionSlug: string, title: string, extra: Partial<Article> = {}): Article => ({
  id: String(++next), editionId: "e", sectionSlug, sectionName: sectionSlug, title, subtitle: "", bodyMarkdown: "", wordCount: 200,
  verificationStatus: "corroborated", verificationNote: "", coverImageUrl: "", inlineImages: [], youtubeVideos: [],
  sourceLinks: [], importance: 8, publishedAt: "2026-12-22T05:30:00Z", ...extra,
});

const release = article("repos-emulacion", "Lichii lanza la v1.2.0", { verificationStatus: "repo_update", importance: 9 });
const launch = article("espacio-motor", "SpaceX aplaza el vuelo de prueba de Starship");
const market = article("bolsa", "El IBEX 35 avanza un 0,71%");
const filler = article("ia-moviles", "Un modelo nuevo");
const day = [release, launch, market, filler];

test("the lead story decides, and the same shape never comes twice in a row while another fits", () => {
  assert.equal(pickLook(day, []), "patch");
  assert.notEqual(pickLook(day, ["patch"]), "patch");
  assert.equal(pickLook([release, filler, filler, filler], ["patch"]), "patch");
});

test("a tragic lead keeps the classic front page", () => {
  const death = article("politica", "Mueren tres personas en un incendio", { importance: 10 });
  assert.equal(pickLook([death, ...day], []), "classic");
  assert.ok(isGrim(article("videojuegos", "Fallece a los 86 años un actor de doblaje")));
  assert.ok(isGrim(article("politica", "La guerra entra en su cuarto año")));
  assert.ok(!isGrim(article("videojuegos", "El modo guerra llega al juego con más muertes")));
  assert.ok(!isGrim(article("bolsa", "La guerra comercial frena a las tecnológicas")));
  for (const title of ["Detenido por matar a su pareja", "Un ataque con drones deja decenas de civiles sin vida", "Se estrella un avión"]) {
    assert.ok(isGrim(article("politica", title)), title);
  }
  // Same importance, any order
  assert.equal(pickLook([...day, article("politica", "Un seísmo sacude la costa", { importance: 9 })], []), "classic");
});

test("a day without big news is a quiet one", () => {
  assert.deepEqual(rankShapes(day.map((a) => ({ ...a, importance: 7 }))).map((r) => r.shape), ["quiet"]);
  assert.equal(pickLook([], []), "classic");
  // Neither a short edition with big news nor a day with deaths is a day when nothing happened
  assert.equal(pickLook([filler], []), "classic");
  assert.equal(pickLook([{ ...filler, importance: 7 }, article("politica", "Mueren dos personas en un incendio", { importance: 5 })], []), "classic");
});

test("a filtered page keeps the shape only when it still makes sense", () => {
  const data: ShapeData = { editionId: "e", total: 10, auto: "patch", tried: null, unsettled: false };
  assert.equal(lookOnScreen(data, [release, release, release, release]), "patch");
  assert.equal(lookOnScreen(data, [filler, filler, filler, filler]), "classic");
  assert.equal(lookOnScreen({ ...data, tried: "match" }, [filler, filler, filler, filler]), "match");
  assert.equal(lookOnScreen({ ...data, tried: "quiet" }, [filler, filler, filler, filler]), "classic");
  assert.equal(lookOnScreen({ ...data, total: 1, auto: "quiet" }, [filler]), "quiet");
});

test("figures are quoted, and the arrow needs a clear verb", () => {
  const figure = (title: string) => findFigure(article("bolsa", title));
  assert.deepEqual(figure("El Ibex avanza un 0,71%"), { text: "0,71 %", trend: "up" });
  assert.deepEqual(figure("Intel reduce las texturas un 73%"), { text: "73 %", trend: "down" });
  assert.deepEqual(figure("La adopción cae del 39% al 12%"), { text: "39 %", trend: null });
  assert.deepEqual(figure("Alcanza un 82,7% de éxito"), { text: "82,7 %", trend: null });
  assert.equal(figure("El IBEX 35 supera los 19.100 puntos")?.text, "19.100 puntos");
  assert.equal(figure("Compra por 620 millones de euros")?.text, "620 millones de euros");
  assert.equal(figure("El Ibex 35 no se mueve"), null);
  for (const title of ["Podría caer un 20% según UBS", "El Ibex no sube un 2%", "El Banco frena la caída de un 5%", "Los beneficios caen un 3% menos de lo previsto"]) {
    assert.equal(figure(title)?.trend, null, title);
  }
});

test("scores and teams come from the title or not at all", () => {
  assert.deepEqual(findScore(article("voleibol", "El Benidorm asalta el liderato de la Superliga al ganar por 3-2")), ["3", "2"]);
  assert.equal(findScore(article("voleibol", "La Copa del Rey 2026-2027 ya tiene sede")), null);
  assert.deepEqual(
    findTeams(article("voleibol", "El Teruel se medirá al Grupo Herce Soria en los cuartos de final")),
    ["Teruel", "Grupo Herce Soria"]
  );
  assert.equal(findTeams(launch), null);
  const volleyball = (title: string) => article("voleibol", title);
  for (const title of [
    "La Copa se jugará del 4-7 de febrero, con cuartos de final", "Partido con parciales de 25-20 y 25-18",
    "Los partidos de la temporada 26-27", "El Guaguas podría ganar por 3-0 la semifinal", "Gana el primer set 25-20 en la Superliga",
  ]) assert.equal(findScore(volleyball(title)), null, title);
  assert.equal(findScore(article("politica", "El partido gana la votación por 20-15")), null);
  for (const title of ["El Teruel se enfrenta a una sanción", "El Guaguas se enfrenta al reto de la Champions", "El Benidorm no jugará contra el Valencia"]) {
    assert.equal(findTeams(volleyball(title)), null, title);
  }
});

test("a mission is held or flown only when its headline says so", () => {
  const status = (title: string) => launchStatus(article("espacio-motor", title));
  assert.equal(launchStatus(launch), "held");
  assert.equal(status("Despega Falcon 9 con 24 satélites"), "flown");
  assert.equal(status("Ariane 6 no despega por el viento"), null);
  assert.equal(status("La NASA suspende el contrato de los astronautas"), null);
  assert.equal(launchStatus(article("hardware-pc", "AMD aplaza el lanzamiento de sus gráficas")), null);
});

test("release versions and kinds of change", () => {
  assert.equal(findVersion(article("x", "totk-pc-recomp lanza la versión v0.5.4-rc2 con soporte")), "v0.5.4-rc2");
  assert.equal(findVersion(article("x", "Longshot estrena la release nightly-1806 con mejoras")), "nightly-1806");
  assert.equal(changeKind(launch), "removed");
  assert.equal(changeKind(release), "added");
});

test("the treemap fills the board without overlaps", () => {
  const tiles = treemap([50, 30, 12, 5, 3], 2.4);
  assert.ok(Math.abs(tiles.reduce((sum, t) => sum + (t.w * t.h) / 100, 0) - 100) < 1e-6);
  for (const t of tiles) assert.ok(t.x >= -1e-9 && t.y >= -1e-9 && t.x + t.w <= 100 + 1e-6 && t.y + t.h <= 100 + 1e-6);
});

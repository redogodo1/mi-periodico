import type { Article } from "../types";

/** The rules of "La forma del día". No server code here: the browser runs them too. */
export const SHAPE_IDS = ["launch", "match", "market", "patch", "quiet"] as const;
export type ShapeId = (typeof SHAPE_IDS)[number];
export type Look = ShapeId | "classic";

export interface ShapeData {
  editionId: string;
  /** Articles in the whole edition, to know when the reader is filtering. */
  total: number;
  auto: Look;
  /** What the reader forced from "Probar una forma". */
  tried: Look | null;
  /** The look is worked out but not stored yet, so every read has to look at the older editions. */
  unsettled: boolean;
}

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const headline = (a: Article) => plain(`${a.title}. ${a.subtitle}`);

// Death and disaster in any section. A false positive only costs a joke, so they are broad.
const GRIM =
  /\b(muere[n]?|murio|murieron|fallec\w+|la muerte de(l)?|sin vida|pierden? la vida|perdio la vida|perdieron la vida|nos deja a los|asesin(a|an|o|ato|atos|ado|ada|ados|adas)|homicidi\w+|feminicidi\w+|suicidi\w+|cadaver(es)?|victimas?( mortal(es)?)?|atentados?|terroris\w+|masacre|matanza|genocidi\w+|tiroteo|apunal\w+|bombarde\w+|terremotos?|seismos?|sismos?|tsunami|luto|obituario|tragedia|tragic[oa]s?|agresion(es)? sexual(es)?|abusos? (sexual(es)?|a (un |una )?menor(es)?)|violencia (machista|de genero)|violador(es)?|violacion(es)? (de (una|un) (menor|mujer|joven)|grupal(es)?|multiple)|pederast\w+|cancer)\b/;
// Everyday words in games, films and markets: they only count in the sections about the real world.
const GRIM_IN_THE_WORLD =
  /\b(guerra(?! (comercial|arancelaria|de (precios|chips|aranceles|las galaxias)))|invasion|misil(es)?|ataques? (ruso|israeli|aereo|armado|con drones|a civiles)s?|soldados|abatid[oa]s?|muert[eo]s?|muertas?|mat(a|an|ar|o)|heridos?|por violacion|ejecutad[oa]s?|naufragi\w+|se estrell\w+|siniestr\w+|descarril\w+|incendios?|inundacion(es)?|riadas?|huracan|borrasca|temporal(?= (de|deja|en|azota|causa|destroz\w+)\b)|la dana|catastrofe|desastres?|accidente|derrumbe|explosion(?! de la (ia|demanda|robotica))|evacuad[oa]s?|desaparecid[oa]s?|rehenes|refugiados|hambruna|epidemia|pandemia|brote de)\b/;
const MAKE_BELIEVE = new Set(["videojuegos", "creadores-entretenimiento", "repos-emulacion", "hardware-pc", "youtube"]);

/** News nobody should joke around with. */
export function isGrim(article: Article): boolean {
  const text = headline(article);
  return GRIM.test(text) || (!MAKE_BELIEVE.has(article.sectionSlug) && GRIM_IN_THE_WORLD.test(text));
}

/** Whether a story too sad for games is as big as the biggest one. Articles of equal importance come in any order. */
const hasGrimLead = (articles: Article[]) => {
  const top = Math.max(...articles.map((a) => a.importance));
  return articles.some((a) => a.importance === top && isGrim(a));
};

const SPACEFLIGHT =
  /\b(starship|falcon (9|heavy)|ariane|artemis|soyuz|vega-c|new glenn|cohetes?|despegues?|lanzadera|astronautas?|en orbita|cabo canaveral|nave espacial|vuelo de prueba)\b/;
const isSpaceflight = (a: Article) => a.sectionSlug === "espacio-motor" && SPACEFLIGHT.test(headline(a));

// Only the sports section: anywhere else "partido", "final" or "se enfrenta" are politics, films and lawsuits
const MATCH =
  /\b(partidos?|cuartos de final|semifinal(es)?|la final|derbi|jornada \d+|superliga|champions|copa del rey|mundial|eurocopa|europeo|se (medira|enfrentara|mide|enfrenta))\b/;
const isMatch = (a: Article) => a.sectionSlug === "voleibol" && MATCH.test(headline(a));

/** The articles that justify a shape, most important first. */
export function shapeTopic(shape: ShapeId, articles: Article[]): Article[] {
  return articles.filter((a) => {
    if (isGrim(a)) return false;
    if (shape === "patch") return a.verificationStatus === "repo_update";
    if (shape === "market") return a.sectionSlug === "bolsa";
    if (shape === "launch") return isSpaceflight(a);
    if (shape === "match") return isMatch(a);
    return false;
  });
}

const MIN_ARTICLES = 4;
const BIG_NEWS = 8;

/** The shapes that suit these articles, best first. Empty means the classic front page. */
export function rankShapes(articles: Article[]): { shape: ShapeId; score: number }[] {
  const lead = articles[0];
  if (!lead || hasGrimLead(articles)) return [];
  // "Nothing much happened" is false on a day with deaths, however small the headline
  if (articles.every((a) => a.importance < BIG_NEWS)) return articles.some(isGrim) ? [] : [{ shape: "quiet", score: 1 }];
  if (articles.length < MIN_ARTICLES) return [];

  return SHAPE_IDS.flatMap((shape) => {
    const topic = shapeTopic(shape, articles);
    const top = Math.max(0, ...topic.map((a) => a.importance));
    if (top < BIG_NEWS) return [];
    const strong =
      shape === "match" ? topic.some((a) => findScore(a)) : shape === "market" ? topic.some((a) => findFigure(a, { subtitle: true })?.trend) : true;
    return [{ shape, score: top + Math.min(2, (topic.length - 1) / 2) + (topic.includes(lead) ? 2 : 0) + (strong ? 1 : 0) }];
  }).sort((a, b) => b.score - a.score);
}

/** `recent` are the looks of the previous editions, newest first. */
export function pickLook(articles: Article[], recent: Look[]): Look {
  const ranked = rankShapes(articles)
    .map(({ shape, score }) => ({ shape, score: score - (recent[1] === shape ? 2 : 0) }))
    .sort((a, b) => b.score - a.score);
  return (ranked.find(({ shape }) => shape !== recent[0]) ?? ranked[0])?.shape ?? "classic";
}

/** What to draw with the articles left on screen after the reader's filters. */
export function lookOnScreen(data: ShapeData, articles: Article[]): Look {
  const look = data.tried ?? data.auto;
  if (look === "classic" || !articles.some((a) => !isGrim(a))) return "classic";
  if (articles.length < data.total) {
    // "Nothing much happened" is said about the day, not about a section
    if (look === "quiet" || articles.length < MIN_ARTICLES) return "classic";
    if (!data.tried && !rankShapes(articles).some(({ shape }) => shape === look)) return "classic";
  }
  if (!data.tried && hasGrimLead(articles)) return "classic";
  return look;
}

/* What each shape reads in the articles. Everything is quoted from them, or left out. */

const RESULT = new RegExp(
  String.raw`\b(gana\w*|gano|vence\w*|vencio|venciendo|vencer|tumb\w+|derrot\w+|imponerse|se impon\w+|se impuso|super(a|o|ar)|cae|cayo|caer|pierden?|perdio|perder|empat\w+|golea\w*|barre\w*|victoria|triunfo|resultado)\b[^.,;:]{0,45}?(?<![\d-])(\d{1,3})[-–](\d{1,3})(?![\d–-])`
);
// Forecasts, sets, series, dates and times are written like results
const NOT_RESULT = /\b(podria\w*|puede\w*|si (gana|vence)|ganaria\w*|quiere\w*|busca\w*|aspira\w*|necesita\w*|parcial(es)?|sets?|eliminatoria|serie|global|balance|sub|temporada|horas?|anos)\b|\d de (ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)/;

/** The result of a match, only when a verb says it is one. */
export function findScore(article: Article): [string, string] | null {
  if (!isMatch(article)) return null;
  for (const line of [article.title, article.subtitle]) {
    const text = plain(line);
    const match = RESULT.exec(text);
    if (match && !NOT_RESULT.test(text)) return [match.at(-2)!, match.at(-1)!];
  }
  return null;
}

// Capitalized words, with the small ones that go between them: "Unicaja Costa de Almería"
const NAME = String.raw`\p{Lu}[\p{L}\d.'’]*(?:[ -](?:(?:de|del|la|las|los) )*[\p{Lu}\d][\p{L}\d.'’]*){0,5}`;
const MEETING = new RegExp(
  String.raw`^(?:(?:El|La|Los|Las) )?(${NAME}) (?:(?:debuta|debutará|juega|jugará) (?:[^,.:;]{0,60} )?(?:frente al?|contra)|se (?:medirá|mide|enfrentará|enfrenta) (?:al?|con|contra))(?: el| la| los| las)? (${NAME})(?=$|[.:]| (?:en|por|este|esta|el|para|tras)\b)`,
  "u"
);
const NOT_A_TEAM = /\b(liga|superliga|copa|champions|mundial|europeo|federacion|gobierno|csd)\b/;

/** The two teams, only when the title says plainly that they meet. */
export function findTeams(article: Article): [string, string] | null {
  const match = isMatch(article) ? MEETING.exec(article.title) : null;
  return match && ![match[1], match[2]].some((name) => NOT_A_TEAM.test(plain(name))) ? [match[1], match[2]] : null;
}

export interface Figure {
  text: string;
  trend: "up" | "down" | null;
}

const NUMBER = String.raw`\d+(?:[.,]\d+)*`;
const FIGURE = new RegExp(
  String.raw`(${NUMBER}\s?%)|(${NUMBER} puntos(?: básicos)?(?! de| clave))|(${NUMBER}(?: mil)?(?: millones| billones)?(?: de)? ?(?:€|\$|euros|dólares))`,
  "i"
);
const UP = /\b(suben?|avanzan?|rebote|crecen?|crecimiento|ganan?|incrementan?|disparan?|aumentan?|repuntan?|alza|subida)\b/;
// "No sube un 2 %", "frena la caída de un 5 %", "podría caer un 20 %"
const NOT_A_MOVE = /\b(no|ni|sin|frena\w*|evita\w*|riesgo|mitad|si|preve\w*|espera\w*|estima\w*|pronostica\w*|podria\w*|puede\w*|menos)\b/;
const DOWN = /\b(caen?|caidas?|bajan?|bajada|reducen?|pierden?|desploman?|retroceden?|recortan?)\b/;

/** The first figure of the title, or of both lines, as written. The arrow only comes with a clear verb right before it. */
export function findFigure(article: Article, { subtitle = false } = {}): Figure | null {
  for (const text of subtitle ? [article.title, article.subtitle] : [article.title]) {
    const match = FIGURE.exec(text);
    if (!match) continue;
    const before = plain(text.slice(Math.max(0, match.index - 45), match.index)).split(/[.;:,]\s/).at(-1) ?? "";
    const after = text.slice(match.index + match[0].length);
    // In "cae del 39 % al 12 %" the figure is the starting point, not the change
    const isChange =
      match[1] && /\b(un|del) $/.test(before) && !NOT_A_MOVE.test(before) && !/^\s+(al?|menos|mas|de lo)\s/.test(plain(after));
    const up = UP.test(before);
    const down = DOWN.test(before);
    return { text: match[0].replace(/\s?%/, " %"), trend: isChange && up !== down ? (up ? "up" : "down") : null };
  }
  return null;
}

export const findVersion = (article: Article): string | null =>
  /\b(?:v\d+(?:\.\d+)+(?:-[\w.]*\w)?|(?:nightly|build)-\d+)/i.exec(article.title)?.[0] ?? null;

export type ChangeKind = "added" | "improved" | "removed" | "changed" | "unconfirmed";

const REMOVED = /\b(aplaz\w+|retras\w+|pospon\w+|cancel\w+|retir\w+|prohib\w+|restring\w+|desmantel\w+|elimin\w+|suspend\w+|cese|caduc\w+)\b/;
const IMPROVED = /\b(correg\w+|corrig\w+|arregl\w+|solucion\w+|pule|optimiz\w+|mejor\w+|refuerz\w+|recuper\w+|rebote|increment\w+|suben?|supera)\b/;
const ADDED = /\b(lanz\w+|estren\w+|present\w+|confirm\w+|desplieg\w+|lleg\w+|aterriz\w+|debut\w+|anunci\w+|desvel\w+|revel\w+|libera|reedita)\b/;

export function changeKind(article: Article): ChangeKind {
  if (article.verificationStatus === "rumor") return "unconfirmed";
  const title = plain(article.title);
  return REMOVED.test(title) ? "removed" : ADDED.test(title) ? "added" : IMPROVED.test(title) ? "improved" : "changed";
}

/** The bullet points of an article, without Markdown marks. */
export function bulletPoints(article: Article, max: number): string[] {
  return [...article.bodyMarkdown.matchAll(/^\s*[*-]\s+(.+)$/gm)]
    .map((m) => m[1].replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*`]/g, "").trim())
    .filter((line) => line.length > 12 && !line.endsWith(":"))
    .slice(0, max)
    .map((line) => (line.length > 170 ? `${line.slice(0, 170).replace(/\s+\S*$/, "")}…` : line));
}

export type LaunchStatus = "held" | "flown" | null;

export function launchStatus(article: Article): LaunchStatus {
  const title = plain(article.title);
  if (!isSpaceflight(article)) return null;
  const held =
    /\b(aplaz|pospon|retras|cancel|suspend)\w* .{0,30}\b(lanzamiento|vuelo|despegue|mision|cuenta atras)\b/.test(title) ||
    /\b(starship|falcon|ariane|artemis|soyuz|vega|cohete|mision|vuelo|lanzamiento|despegue)\b[\w ]{0,20} se (aplaza|pospone|retrasa|cancela|suspende)\b/.test(title);
  const flown =
    /(?<!\bno )\b(despega|despego|ameriza|alcanza la orbita|llega a (la luna|marte|la orbita|la estacion|la iss))\b/.test(title) ||
    /\bcompleta (con exito )?(su|el|la) ([\w-]+ )?(vuelo|mision|prueba)\b/.test(title);
  return held === flown ? null : held ? "held" : "flown";
}

export interface SectionGroup {
  slug: string;
  name: string;
  articles: Article[];
  /** The importance of its articles added up. */
  points: number;
}

export function groupBySection(articles: Article[]): SectionGroup[] {
  const groups = new Map<string, SectionGroup>();
  for (const a of articles) {
    const group = groups.get(a.sectionSlug) ?? { slug: a.sectionSlug, name: a.sectionName, articles: [], points: 0 };
    group.articles.push(a);
    group.points += a.importance;
    groups.set(a.sectionSlug, group);
  }
  return [...groups.values()].sort((a, b) => b.points - a.points);
}

export interface Tile {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A squarified treemap in percentages. `values` must be sorted from largest to smallest. */
export function treemap(values: number[], aspect: number): Tile[] {
  const total = values.reduce((sum, v) => sum + v, 0);
  const areas = values.map((v) => (v / total) * aspect);
  const tiles: Tile[] = [];
  let [x, y, w, h] = [0, 0, aspect, 1];
  let start = 0;
  while (start < areas.length) {
    const side = Math.min(w, h);
    const worst = (row: number[]) => {
      const sum = row.reduce((s, v) => s + v, 0);
      return Math.max(...row.map((v) => Math.max((side * side * v) / (sum * sum), (sum * sum) / (side * side * v))));
    };
    let end = start + 1;
    while (end < areas.length && worst(areas.slice(start, end + 1)) <= worst(areas.slice(start, end))) end++;
    const row = areas.slice(start, end);
    const thickness = row.reduce((s, v) => s + v, 0) / side;
    let offset = 0;
    for (const area of row) {
      const length = area / thickness;
      tiles.push(w >= h ? { x, y: y + offset, w: thickness, h: length } : { x: x + offset, y, w: length, h: thickness });
      offset += length;
    }
    if (w >= h) [x, w] = [x + thickness, w - thickness];
    else [y, h] = [y + thickness, h - thickness];
    start = end;
  }
  return tiles.map((t) => ({ x: (t.x / aspect) * 100, y: t.y * 100, w: (t.w / aspect) * 100, h: t.h * 100 }));
}

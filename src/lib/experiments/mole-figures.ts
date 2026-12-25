import type { Article } from "../types";

/**
 * The rules of the mole: which figure of an article may be swapped and for what.
 * Pure and safe to import from the browser, which applies the swap when it draws the article.
 */

export interface Patch {
  /** Where the figure starts in `bodyMarkdown`. */
  at: number;
  original: string;
  fake: string;
}

export interface Figure {
  at: number;
  /** The digits as written, such as "4.608". */
  text: string;
  /** The word that follows them, to show both together. */
  unit: string;
  before: string;
  after: string;
}

export interface Target extends Patch {
  articleId: string;
  unit: string;
  before: string;
  after: string;
}

// No repos (versions), money, politics, sport, or news about creators, who are people. A new section stays out until someone adds it
const ALLOWED_SECTIONS = new Set(["hardware-pc", "videojuegos", "ia-moviles", "espacio-motor"]);

// No watts, degrees, gigabytes, horsepower or speeds, which someone could follow or buy by, and no years, which are dates
const UNIT =
  /^(?:%|[Ff][Pp][Ss]\b|km(?![\p{L}/])|(?:(?:mil\s+)?millones\s+de\s+|mil\s+)?(?:fotogramas|transistores|núcleos|satélites|idiomas|acentos|años[\s-]luz|kilómetros|metros|toneladas|kilos|horas|minutos|segundos|episodios|capítulos|salas|puntos|parámetros|tokens|píxeles|galaxias|estrellas|planetas|asteroides|jugadores|usuarios|copias|descargas|mapas|misiones|niveles|personajes|escenas|planos|canciones|espectadores|juegos|títulos|tarjetas|chips)(?![\p{L}]))/u;

const DATE = /\d{1,2}\s+(?:de\s+)?(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/gi;
const NUMBER = /(?<![\p{L}\p{N}.,:/#$€£¥×_+-]|\p{N}\s)(?:\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)(?![\p{L}\p{N}:/×_-]|[.,]\d)/gu;

const MONEY = /\beuros?\b|dólar|dolar|[$€£¥]|yuan|yen(?:es)?\b|precio|coste|cuesta|costar|barat|caro\b|cara\b|rebaj|descuento|tarifa|arancel|inversi|inversor|invert|accionista|acciones|bolsa|bursátil|ingres|recaud|taquilla|factur|benefici|pérdidas|financ|salari|sueldo|presupuest|\bventas\b|\bperdi|\bpierd|vendid|\bcobr|comisi|impuest|fiscal|deduc|cripto|bitcoin|token de|memecoin|apuesta|cotiz|cuota de|mercado (?:financiero|bursátil|de valores)/i;
const SERIOUS = /malware|ciberat|hacke|estafa|vulnerabilid|exploit|muert|muri|fallec|mata(?:r|n|do)?\b|asesin|suicid|víctim|herid|accident|explosi|incendi|tragedi|atentad|guerra|militar|ejército|misil|arma(?:s|mento)?\b|ataque|terror|polic|deteni|cárcel|juici|juez|tribunal|\bdemanda(?:r|do|da)?\s+(?:a|al|contra|judicial|colectiva)\b|delito|\blegal|ilegal|acoso|abus|violen|sexual|ansiedad|depresi|psicol|adicci|ayun|dorm|descans|dieta|alcohol|drog|tabac|mortal|peligr|riesg|amenaz|evacu|despid|plantilla|emplead|votant|encuesta|impactar? (?:en|con|contra)|salud|sanitari|médic|medicament|fármac|hospital|pacient|enferm|cáncer|vacun|virus|epidemi|dosis|clínic|diagnós|embaraz|epilep|gobiern|\bministr|\bpresident|\beleccion|electoral|diputad|senad|parlament|congreso|partido polít|política|trump|unión europea|bruselas|sanci|menores de edad|terremoto|huracán|inundaci/i;
// Driving and things on sale rule out the whole article: any of its figures could end in a decision
const PRACTICAL = /\bcoches?\b|\bmotos?\b|vehículo eléctrico|conduc(?:ir|tor)|neumátic|carretera|autopista|autovía|\bradar(?:es)?\b|\bDGT\b|\bamazon\b|a la venta|tienda oficial|ya se puede comprar/i;
// What someone could follow or buy by
const ADVICE = /requisit|requier|recomend|recomien|necesit|mínim|aconsej|compatib|configura(?:r|lo|la|\s)|ajusta(?:r|lo|la|\s)|instal|conect|actualiz|versi[óo]n|v\d|driver|controlador|firmware|parche|límite|limitador|gratis|gratuit|plazo|reclamar|\bcanje|hay que|conviene|\bdebe|\btienen? \d|\bcada\s+\*{0,2}\d|libres|ocupa|garantía|autonomía|batería|\bcargador|recarg|fuente de alimentación|voltaj|temperatur|overclock|paso a paso|tutorial|cómo /i;
// The rest of the sentence would give away or contradict the new figure
const COMPARED = /frente a|respecto|comparad|en lugar de|mitad|doble|tripl|cuádrupl|duplic|tercio|cuarta parte|mayoría|entre\s+(?:el|los|las|un|\*|\d)|\bde\s+\*{0,2}\d[\d.,]*[^.]{0,25}\sa\s+\*{0,2}\d|\b(?:el|la|los|las|su)\s+(?:mayor|menor|más|menos|mejor|peor|máxim|mínim)|récord|\btotal|\bsuma|repartid|equival|es decir|\bpor (?:encima|debajo)|promedi|decir/i;
// Only matter when the sentence has another figure of the same kind
const TREND = /desde|hasta|\bpas(?:a|ó|an)\b|sub[eí]|baj[aóe]|aument|increment\p{L}* de|reduc|ca(?:e|yó|ída)|mejor|supera|escal|sobre|\bde\s+los\b|disponible/iu;
const PERSON = /\b(?:actor|actriz|director|directora|ceo|fundador|fundadora|cofundador|consejero|consejera|presentador|presentadora|cantante|músico|guionista|youtuber|streamer|creador|creadora|autor|autora|escritor|escritora|científico|científica|astronauta|piloto|ingeniero|ingeniera|analista|periodista|desarrollador|desarrolladora|jugador profesional|protagonista|protagonizad\p{L}*|interpretad\p{L}*|años de edad|biografía|declar\p{L}+|afirm\p{L}+|confes\p{L}+|musk|altman|huang|zuckerberg|bezos|jobs|cook|nadella|pichai|nolan|cameron|spielberg|tarantino|scorsese|villeneuve|gunn|feige|kojima|miyamoto|miyazaki|newell|sweeney|houser|carmack|torvalds|hawking|einstein)(?!\p{L})/iu;
const CAPITALISED_PAIR = /(?<![\p{L}\p{N}])(\p{Lu}\p{Ll}{2,})\s+(?:(?:de|del|la|van|von|di)\s+)?(\p{Lu}\p{Ll}{2,})(?![\p{L}\p{N}])/gu;
const NOT_A_PERSON = new Set(
  ("geforce radeon ryzen super xbox series playstation game frame generation steam deck nintendo switch core ultra intel arc snapdragon elite apple watch google pixel samsung galaxy " +
    "gemini claude auto grand theft red dead resident evil dying light epic games rocket league space webb telescopio telescope starship falcon heavy ray path tracing super resolution " +
    "mario kart zelda pokémon star wars marvel studios disney netflix prime video hbo max warner bros harry potter dune vengadores vía láctea tierra marte júpiter saturno luna estados unidos " +
    "reino unido unión nueva zelanda corea sur estación espacial internacional agencia europea sol system bajo parte tier multi streaming multiprocessors dual fan founders edition").split(" ")
);

/** Doubtful counts as a person: "Resident Evil" passes because both the list and the reader know it. */
function mentionsPerson(text: string): boolean {
  if (PERSON.test(text)) return true;
  const plain = text.replace(/[*_`]/g, "");
  return [...plain.matchAll(CAPITALISED_PAIR)].some(
    ([, first, second]) => !NOT_A_PERSON.has(first.toLowerCase()) && !NOT_A_PERSON.has(second.toLowerCase())
  );
}

/** Spanish and English decimals live together in the articles: "4.608" is thousands, "12.63" is not. */
export function parseNumber(text: string): number {
  return Number(/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(text) ? text.replaceAll(".", "").replace(",", ".") : text.replace(",", "."));
}

const inCode = (body: string, at: number) => (body.slice(body.lastIndexOf("\n", at) + 1, at).match(/`/g)?.length ?? 0) % 2 === 1;

const plain = (text: string) => text.replace(/^\s*(?:[-*>]|#{1,3})\s+/, "").replace(/\*\*|[*`]/g, "").replace(/\s+/g, " ");

function sentenceAround(body: string, at: number, end: number): { start: number; end: number } {
  const lineStart = body.lastIndexOf("\n", at) + 1;
  const newline = body.indexOf("\n", end);
  const left = [...body.slice(lineStart, at).matchAll(/[.!?;]["»*)]*\s+/g)].pop();
  const right = /[.!?;]["»*)]*(?=\s|$)/.exec(body.slice(end, newline < 0 ? undefined : newline));
  return {
    start: left ? lineStart + left.index + left[0].length : lineStart,
    end: right ? end + right.index + right[0].length : newline < 0 ? body.length : newline,
  };
}

/** Every figure the reader can point at. Wider than what the mole may touch, so the list gives nothing away. */
export function listFigures(body: string): Figure[] {
  const figures: Figure[] = [];
  for (const { 0: text, index: at } of body.matchAll(NUMBER)) {
    const end = at + text.length;
    const rest = body.slice(end);
    const unit = /^(\*{0,2}\s?)(%|[\p{L}/]+(?:\s+de\s+\p{Ll}+)?)/u.exec(rest);
    if (!unit || inCode(body, at) || /^(?:19|20)\d\d$/.test(text)) continue;
    if (/^(?:de|del|al|a|y|e|o|u|en|con|que|para|por|como|el|la|los|las|un|una|se|su)(?:\s|$)/i.test(unit[2]) || /^\p{Lu}\p{Ll}/u.test(unit[2])) continue;
    const { start, end: stop } = sentenceAround(body, at, end);
    figures.push({
      at,
      text,
      unit: unit[2].replace(/\s+de\s+\p{L}+$/u, (tail) => (/^(?:mil|millones|billones)/.test(unit[2]) ? tail : "")),
      before: plain(body.slice(start, at)).trimStart(),
      after: plain(rest.slice(0, stop - end)).trimEnd(),
    });
  }
  return figures;
}

const WORDS: Record<number, string> = {
  10: "diez|decena", 11: "once", 12: "doce|docena", 15: "quince", 20: "veinte|veintena", 30: "treinta", 40: "cuarenta", 50: "cincuenta|mitad", 100: "cien|centenar|ciento",
};

/** Also with other decimals: a title with "53%" gives away a body that says "53,01%". */
function appearsElsewhere(value: number, article: Pick<Article, "title" | "subtitle" | "verificationNote" | "bodyMarkdown">, at = -1): boolean {
  const other = [article.title, article.subtitle, article.verificationNote, at < 0 ? article.bodyMarkdown : `${article.bodyMarkdown.slice(0, at)}\n${article.bodyMarkdown.slice(at).replace(/^[\d.,]+/, "")}`].join("\n");
  if (WORDS[value] && new RegExp(`(?<!\\p{L})(?:${WORDS[value]})s?(?!\\p{L})`, "iu").test(other)) return true;
  const roundsTo = (exact: number, round: number) =>
    Number.isInteger(round) && (Math.trunc(exact) === round || Math.round(exact) === round);
  return (other.replace(DATE, "").match(/\d+(?:[.,]\d+)*/g) ?? []).some((n) => {
    const seen = parseNumber(n);
    return seen === value || roundsTo(seen, value) || roundsTo(value, seen);
  });
}

/**
 * Whether the lie stays on the same side of every other figure of its kind. "Más de 50 idiomas" in the title
 * unmasks a body that says 35, and "supera los 30 fps" one that says 22.
 */
function keepsOrder(value: number, lie: number, unit: string, article: Article, at: number): boolean {
  const kind = unit.toLowerCase();
  const { title, subtitle, verificationNote, bodyMarkdown } = article;
  const rest = [title, subtitle, verificationNote, bodyMarkdown.slice(0, at), bodyMarkdown.slice(at).replace(/^[\d.,]+/, "")];
  return rest
    .flatMap((text) => [...text.matchAll(NUMBER)].map((m) => ({ n: parseNumber(m[0]), after: text.slice(m.index + m[0].length) })))
    .filter(({ after }) => after.replace(/^\*{0,2}\s?/, "").toLowerCase().startsWith(kind))
    .every(({ n }) => n > value === n > lie && n < value === n < lie);
}

/** A credible lie: same magnitude, same decimals and as round as the truth, at least 15% away from it. */
export function falsify(
  original: string,
  unit: string,
  random: () => number = Math.random,
  fits: (lie: number) => boolean = () => true
): string | null {
  const value = parseNumber(original);
  if (!(value > 0)) return null;
  const thousands = /^\d{1,3}(?:\.\d{3})+/.test(original);
  const decimals = thousands ? (original.split(",")[1]?.length ?? 0) : (/[.,](\d+)$/.exec(original)?.[1].length ?? 0);
  const scale = 10 ** decimals;
  const mantissa = Math.round(value * scale);
  const write = (m: number) => {
    const [whole, fraction] = (m / scale).toFixed(decimals).split(".");
    const grouped = thousands ? whole.replace(/\B(?=(\d{3})+$)/g, ".") : whole;
    return fraction ? `${grouped}${thousands || original.includes(",") ? "," : "."}${fraction}` : grouped;
  };

  let step = 1;
  while (mantissa % (step * 10) === 0) step *= 10;
  if (step > 1 && mantissa / step < 10) step = step === 10 ? 5 : step / 10;
  const percent = unit.startsWith("%");
  const options = [0.58, 0.64, 0.7, 0.76, 0.82, 1.2, 1.27, 1.35, 1.45, 1.6]
    .map((factor) => Math.round((mantissa * factor) / step) * step)
    .filter((m) => m > 0 && Math.abs(m - mantissa) / mantissa >= 0.15)
    .filter((m) => String(Math.trunc(m / scale)).length === String(Math.trunc(value)).length)
    .filter((m) => !percent || m / scale < 100)
    // "10,00" where the truth said "10,63" looks made up
    .filter((m) => !decimals || m % 10 !== 0)
    .filter((m) => fits(m / scale));
  return options.length ? write(options[Math.floor(random() * options.length)]) : null;
}

const isWebSource = (url: string) => /^https?:\/\//.test(url) && !/^https?:\/\/(?:[\w-]+\.)*(?:youtube\.com|youtu\.be)\//.test(url);

export const webSources = (article: Article) => article.sourceLinks.filter((s) => isWebSource(s.url));

/** An article that can stand in the line-up: harmless, with figures and with sources to check them. */
export function isSuspect(article: Article): boolean {
  return (
    ALLOWED_SECTIONS.has(article.sectionSlug) &&
    (article.verificationStatus === "official" || article.verificationStatus === "corroborated") &&
    webSources(article).length > 0 &&
    !SERIOUS.test(`${article.title}\n${article.subtitle}\n${article.bodyMarkdown}`) &&
    !mentionsPerson(article.title) &&
    listFigures(article.bodyMarkdown).length > 0
  );
}

/** The figures of an article the mole may swap, each with its lie. None when in doubt. */
export function findTargets(article: Article, random: () => number = Math.random): Target[] {
  const body = article.bodyMarkdown;
  const heading = `${article.title}\n${article.subtitle}`;
  if (!isSuspect(article) || MONEY.test(heading) || PERSON.test(heading) || PRACTICAL.test(`${heading}\n${body}`)) return [];
  return listFigures(body).flatMap(({ at, text, unit: label, before, after }) => {
    const end = at + text.length;
    const gap = /^\*{0,2}\s?/.exec(body.slice(end))![0].length;
    const unit = UNIT.exec(body.slice(end + gap))?.[0];
    const value = parseNumber(text);
    if (!unit || (unit === "%" && value >= 100) || (Number.isInteger(value) && value < 10)) return [];

    const line = body.slice(body.lastIndexOf("\n", at) + 1, (body.indexOf("\n", end) + 1 || body.length + 1) - 1);
    const { start, end: stop } = sentenceAround(body, at, end);
    const sentence = body.slice(start, stop);
    if (MONEY.test(line) || ADVICE.test(sentence) || COMPARED.test(sentence) || mentionsPerson(sentence)) return [];
    if (TREND.test(sentence) && listFigures(sentence).filter((f) => f.unit === label).length > 1) return [];
    if (appearsElsewhere(value, article, at)) return [];

    const fake = falsify(text, unit, random, (lie) => !appearsElsewhere(lie, article) && keepsOrder(value, lie, unit, article, at));
    if (!fake) return [];
    return [{ articleId: article.id, at, original: text, fake, unit, before, after }];
  });
}

/** The body as the mole leaves it, or as it was if the stored text is not the one expected. */
export function applyPatch(body: string, { at, original, fake }: Patch): string {
  return body.startsWith(original, at) ? body.slice(0, at) + fake + body.slice(at + original.length) : body;
}

function* keystream(key: string): Generator<number, never> {
  let h = 2166136261;
  for (const c of key) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  for (;;) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    yield h & 255;
  }
}

function scramble(bytes: Uint8Array, key: string): Uint8Array {
  const stream = keystream(key);
  return bytes.map((b) => b ^ stream.next().value);
}

const SEAL_MARK = "topo:";

/**
 * Hides the answer from a glance at the page source. Not a secret: the browser has to open it to draw the lie.
 * The guilty article is the key, so nothing in the data says which one it is.
 */
export function seal(patch: Patch, key: string): string {
  const { at, original, fake } = patch;
  return btoa(String.fromCharCode(...scramble(new TextEncoder().encode(SEAL_MARK + JSON.stringify([at, original, fake])), key)));
}

export function unseal(sealed: string, key: string): Patch | null {
  try {
    const text = new TextDecoder().decode(scramble(Uint8Array.from(atob(sealed), (c) => c.charCodeAt(0)), key));
    if (!text.startsWith(SEAL_MARK)) return null;
    const [at, original, fake] = JSON.parse(text.slice(SEAL_MARK.length));
    return { at, original, fake };
  } catch {
    return null;
  }
}

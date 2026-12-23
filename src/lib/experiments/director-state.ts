import { z } from "zod";
import type { Article, ArticleSurveyFeedback, Edition } from "../types";
import type { DraftArticle } from "./types";
import { SECTIONS } from "../profile";
import {
  CAST, CHARACTER_IDS, FICUS, RESPECT, SOBER, TRAITS,
  type Character, type CharacterId, type Facts, type Piece, type Trait,
} from "./director-cast";

/** Scheduled editions the plant runs before the newsroom chooses for a reader who does not vote. */
export const INTERIM_EDITIONS = 4;
/** In scheduled editions, two a day: about three to five weeks. Manual ones never age anybody. */
const MIN_LIFE = 40;
const MAX_LIFE = 68;
/** Covers the 14 days the editions last, with room for manual ones. */
const MAX_RECORDS = 45;
/** How long the death waits because somebody died in the news. A tragedy makes it wait as long as it takes. */
const MAX_DELAY = 6;

const Id = z.enum(CHARACTER_IDS);
const Count = z.number().int().min(0).catch(0);
/** Anything else would throw when it is drawn, on every load. */
const When = z.string().refine((text) => !Number.isNaN(Date.parse(text)));
const NoteSchema = z.object({ articleId: z.string(), text: z.string() });
const PieceSchema = z.object({ title: z.string(), body: z.array(z.string()) });

const TallySchema = z.object({
  editions: Count,
  articles: Count,
  sources: Count,
  /** Articles whose importance the director changed. */
  moved: Count,
  likes: z.record(z.string(), z.number()).catch({}),
  lastLiked: z.string().nullable().catch(null),
});

const ReignSchema = z.object({
  id: Id,
  since: When,
  /** Scheduled editions closed so far. */
  age: Count,
  lifespan: z.number(),
  /** Ages at which the omens start: cough, delegates, will. Drawn per reign, so they do not give the day away. */
  omens: z.tuple([z.number(), z.number(), z.number()]),
  falseAlarm: z.number(),
  likesSeen: When,
  tally: TallySchema,
});
export type Reign = z.infer<typeof ReignSchema>;

const FallenSchema = z.object({
  id: Id,
  since: When,
  until: When,
  editions: Count,
  articles: Count,
  sources: Count,
  moved: Count,
  likes: Count,
  ratings: Count,
  /** One of the best rated articles, or a liked one when none was rated 4 or more. Never a grave one. */
  favourite: z.object({ title: z.string(), rated: z.boolean() }).nullable().catch(null),
  topSection: z.string().nullable().catch(null),
});
export type Fallen = z.infer<typeof FallenSchema>;

const RecordSchema = z.object({
  editionId: z.string(),
  by: Id.or(z.literal("ficus")),
  piece: PieceSchema,
  notes: z.array(NoteSchema).catch([]),
  /** Written for this edition by Gemini. The others come from the drawer. */
  fresh: z.boolean().catch(false),
  /** Gemini was asked already: it gets one call per edition. */
  asked: z.boolean().catch(false),
  omen: z.string().nullable().catch(null),
  /** Titles this director moved up and down. Null when the edition was closed without them. */
  moved: z.object({ up: z.array(z.string()), down: z.array(z.string()) }).nullable().catch(null),
  arrival: z.enum(["reader", "newsroom"]).nullable().catch(null),
  /** Index in `fallen` of who died closing this edition. It keeps the obituary for good. */
  death: z.number().int().min(0).nullable().catch(null),
});
type EditionRecord = z.infer<typeof RecordSchema>;

const VacancySchema = z.object({
  candidates: z.array(Id).min(1),
  /** Scheduled editions without a director so far. */
  interim: Count,
});

const WorldSchema = z.object({
  reign: ReignSchema.nullable(),
  vacancy: VacancySchema.nullable(),
  fallen: z.array(FallenSchema).catch([]),
  records: z.array(RecordSchema).catch([]),
});
export type World = z.infer<typeof WorldSchema>;

const StateSchema = z.object({
  live: WorldSchema.refine((w) => w.reign || (w.vacancy && w.fallen.length)),
  /** A copy the reader plays with from the settings. Dropping it brings the real director back untouched. */
  rehearsal: WorldSchema.nullable().catch(null),
  /** What `afterDraft` moved, until `afterSave` knows which edition it was. */
  pending: z.object({ up: z.array(z.string()), down: z.array(z.string()) }).nullable().catch(null),
});
export type State = z.infer<typeof StateSchema>;

export const parseState = (raw: unknown): State | null => StateSchema.safeParse(raw).data ?? null;

export type Rng = () => number;
const between = (rng: Rng, min: number, max: number) => min + rng() * (max - min);

/** Same text for the same edition on every load, without storing it. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
const pick = <T>(list: readonly T[], seed: string): T => list[hash(seed) % list.length];

// ---------- What is in the news ----------

type Readable = Pick<Article, "title" | "subtitle"> & { sectionSlug?: string };
// Wide on purpose: a false alarm costs a joke, a miss makes one about somebody's death.
// No \b, which takes the accented letters for the end of a word.
const words = (list: string) => new RegExp(`(?<!\\p{L})(?:${list})(?!\\p{L})`, "iu");
const TRAGEDY = words(
  "atentad\\p{L}*|v[ií]ctimas?|muert[oa]s|mueren|murieron|fallecid[oa]s|cad[aá]ver\\p{L}*|herid[oa]s|mortal(?:es)?|inundaciones|abusos? sexual\\p{L}*|masacres?|matanzas?|bombarde\\p{L}*|terremotos?|feminicidi\\p{L}*|asesin\\p{L}*|tiroteos?|genocidi\\p{L}*|tragedias?|naufragios?|suicid\\p{L}*|violaci[oó]n|violaciones|secuestr\\p{L}*"
);
const DEATH = words("fallec\\p{L}*|mata|matan|mat[oó]|mataron|muere|muert[oea]|muertes|muri[oó]|esquelas?|luto|funeral\\p{L}*|p[oó]stum\\p{L}*");

/** The same words about something nobody dies of. */
const HARMLESS = /(?:violaci(?:ón|ones) (?:de|del) (?:datos|seguridad|privacidad|patentes?|contrato|normas?|reglamento|derechos de autor)|v[ií]ctimas? de (?:phishing|estafas?|fraudes?|ransomware)|bombardeo de (?:anuncios|notificaciones|ofertas)|secuestros? de (?:cuentas?|sesi[oó]n|sesiones|datos)|mortal kombat)(?!\p{L})/giu;

const textOf = (a: Readable) => `${a.title} ${a.subtitle}`.replace(HARMLESS, "");
/** People are kidnapped in games every day. There the words do not silence a whole edition. */
const isPlay = (a: Readable) => /videojuegos|youtube|repo/.test(a.sectionSlug ?? "");
export const isTragedy = (a: Readable) => !isPlay(a) && TRAGEDY.test(textOf(a));
export const isGrave = (a: Readable) => isTragedy(a) || DEATH.test(textOf(a));
/** Not to be joked about, in case it is grave. */
export const isTouchy = (a: Readable) => isGrave(a) || TRAGEDY.test(textOf(a));

// ---------- The editorial line ----------

const likes = (c: Character, a: Parameters<(typeof TRAITS)[Trait]["test"]>[0]) => c.up.some((t) => TRAITS[t].test(a));
const dislikes = (c: Character, a: Parameters<(typeof TRAITS)[Trait]["test"]>[0]) => c.down.some((t) => TRAITS[t].test(a));

/** One point at most, and a grave article never loses it to somebody's whims. */
export function applyLine<T extends DraftArticle | Article>(id: CharacterId, articles: T[]) {
  const up: string[] = [];
  const down: string[] = [];
  const changed = articles.map((a) => {
    const step = likes(CAST[id], a) ? 1 : dislikes(CAST[id], a) && !isTouchy(a) ? -1 : 0;
    const importance = Math.min(10, Math.max(1, a.importance + step));
    if (importance > a.importance) up.push(a.title);
    if (importance < a.importance) down.push(a.title);
    return { ...a, importance };
  });
  return { articles: changed.sort((a, b) => b.importance - a.importance), moved: { up, down } };
}

// ---------- Texts from the drawer ----------

function factsOf(id: CharacterId, articles: Article[]): Facts {
  const sections = new Map<string, number>();
  for (const a of articles) sections.set(a.sectionName, (sections.get(a.sectionName) ?? 0) + 1);
  const [topSection, topCount] = [...sections].sort((a, b) => b[1] - a[1])[0];
  const light = articles.filter((a) => !isTouchy(a));
  const hook = light.find((a) => likes(CAST[id], a)) ?? light[0];
  return {
    articles: articles.length,
    sections: sections.size,
    sources: articles.reduce((n, a) => n + a.sourceLinks.length, 0),
    rumors: articles.filter((a) => a.verificationStatus === "rumor").length,
    words: articles.reduce((n, a) => n + a.wordCount, 0),
    topSection,
    topCount,
    hook: hook.title,
  };
}

/** Up to three notes on different articles, none on a grave one, and each remark used once. */
function reserveNotes(id: CharacterId, articles: Article[], seed: string) {
  const c = CAST[id];
  const light = articles.filter((a) => !isTouchy(a));
  const notes: Array<z.infer<typeof NoteSchema>> = [];
  const fitting = c.notes.filter((n) => n.on && light.some((a) => TRAITS[n.on!].test(a)));
  const start = hash(seed);
  for (let i = 0; i < fitting.length && notes.length < 2; i++) {
    const note = fitting[(start + i) % fitting.length];
    const article = light.find((a) => TRAITS[note.on!].test(a) && !notes.some((n) => n.articleId === a.id));
    if (article) notes.push({ articleId: article.id, text: note.text });
  }
  const other = light.find((a) => !notes.some((n) => n.articleId === a.id));
  if (other) notes.push({ articleId: other.id, text: pick(c.notes.filter((n) => !n.on), seed).text });
  return notes;
}

export function reserveWriting(id: CharacterId, edition: Edition, articles: Article[]): { piece: Piece; notes: Array<z.infer<typeof NoteSchema>> } {
  const seed = `${id}${edition.id}`;
  // With nothing else to talk about, the editorial would pick on the grave one
  if (articles.some(isTragedy) || (articles.length && articles.every(isTouchy))) return { piece: pick(SOBER, seed), notes: [] };
  const piece = articles.length ? pick(CAST[id].editorials, seed)(factsOf(id, articles)) : CAST[id].speech;
  return {
    piece: articles.some(isGrave) ? { ...piece, body: [...piece.body, RESPECT] } : piece,
    notes: reserveNotes(id, articles, seed),
  };
}

// ---------- Life and death ----------

export interface Reactions {
  likes: Array<{ sectionSlug: string; articleTitle: string; createdAt: string }>;
  ratings: ArticleSurveyFeedback[];
}

export function newReign(id: CharacterId, now: Date, rng: Rng): Reign {
  const lifespan = Math.round(between(rng, MIN_LIFE, MAX_LIFE));
  const at = (from: number, to: number) => Math.round(lifespan * between(rng, from, to));
  return {
    id,
    since: now.toISOString(),
    age: 0,
    lifespan,
    omens: [at(0.5, 0.72), at(0.74, 0.86), at(0.88, 0.97)],
    falseAlarm: at(0.2, 0.45),
    likesSeen: now.toISOString(),
    tally: { editions: 0, articles: 0, sources: 0, moved: 0, likes: {}, lastLiked: null },
  };
}

/** The first director depends on the journal, so two tabs that load at once agree on who it is. */
export function newState(journalId: string, edition: Edition | null, articles: Article[], now: Date, rng: Rng): State {
  const reign = newReign(pick(CHARACTER_IDS, journalId), now, rng);
  // The edition on the page when they arrive carries their first editorial, so it is theirs
  const world: World = { reign, vacancy: null, fallen: [], records: [] };
  if (edition) {
    countEdition(reign, articles, null);
    putRecord(world, recordFor(world, edition, articles)!);
  }
  return { live: world, rehearsal: null, pending: null };
}

function countEdition(reign: Reign, articles: Article[], moved: EditionRecord["moved"]) {
  reign.tally.editions++;
  reign.tally.articles += articles.length;
  reign.tally.sources += articles.reduce((n, a) => n + a.sourceLinks.length, 0);
  reign.tally.moved += moved ? moved.up.length + moved.down.length : 0;
}

/** Likes can only be read for 14 days, so they are added up along the way. */
function countLikes(reign: Reign, likes: Reactions["likes"]) {
  const fresh = likes
    .filter((l) => Date.parse(l.createdAt) > Date.parse(reign.likesSeen))
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  for (const l of fresh) {
    reign.tally.likes[l.sectionSlug] = (reign.tally.likes[l.sectionSlug] ?? 0) + 1;
    if (!isGrave({ title: l.articleTitle, subtitle: "" })) reign.tally.lastLiked = l.articleTitle;
    reign.likesSeen = l.createdAt;
  }
}

function putRecord(world: World, record: EditionRecord) {
  world.records = [record, ...world.records.filter((r) => r.editionId !== record.editionId)].slice(0, MAX_RECORDS);
}

const blank = { fresh: false, asked: false, omen: null, moved: null, arrival: null, death: null };

/** Each one is told once, on the first day that is fit for it. */
function omenFor({ id, age, falseAlarm, omens }: Reign, records: EditionRecord[]): string | null {
  const c = CAST[id];
  const [cough, delegates, will] = omens;
  const text = age >= will ? c.omens.will : age >= delegates ? c.omens.delegates : age >= cough ? c.omens.cough : age >= falseAlarm ? c.falseAlarm : null;
  return records.some((r) => r.omen === text) ? null : text;
}

/** Those who never ruled first. When they run out, the family of the earliest ones, never of the last three. */
function chooseCandidates(fallen: Fallen[], rng: Rng): CharacterId[] {
  const shuffled = [...CHARACTER_IDS].map((id) => [rng(), id] as const).sort((a, b) => a[0] - b[0]).map(([, id]) => id);
  const lastRule = (id: CharacterId) => fallen.findLastIndex((f) => f.id === id);
  const recent = new Set(fallen.slice(-3).map((f) => f.id));
  return shuffled
    .filter((id) => !recent.has(id))
    .sort((a, b) => lastRule(a) - lastRule(b))
    .slice(0, 3);
}

export function die(world: World, edition: Edition, moved: EditionRecord["moved"], reactions: Reactions, now: Date, rng: Rng) {
  const reign = world.reign;
  if (!reign) return;
  countLikes(reign, reactions.likes);
  const since = Date.parse(reign.since);
  const ratings = reactions.ratings.filter((r) => Date.parse(r.createdAt) >= since);
  const { tally } = reign;

  const votes = new Map(Object.entries(tally.likes));
  for (const r of ratings) votes.set(r.sectionSlug, (votes.get(r.sectionSlug) ?? 0) + 1);
  const topSlug = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
  const best = ratings.filter((r) => r.likedScore >= 4 && !isGrave({ title: r.articleTitle, subtitle: "" })).sort((a, b) => b.likedScore + b.interestScore - a.likedScore - a.interestScore)[0];

  world.fallen.push({
    id: reign.id,
    since: reign.since,
    until: now.toISOString(),
    editions: tally.editions,
    articles: tally.articles,
    sources: tally.sources,
    moved: tally.moved,
    likes: Object.values(tally.likes).reduce((n, x) => n + x, 0),
    ratings: ratings.length,
    favourite: best ? { title: best.articleTitle, rated: true } : tally.lastLiked ? { title: tally.lastLiked, rated: false } : null,
    topSection: topSlug ? (SECTIONS.find((s) => s.slug === topSlug)?.name ?? topSlug) : null,
  });
  world.reign = null;
  world.vacancy = { candidates: chooseCandidates(world.fallen, rng), interim: 0 };
  putRecord(world, {
    ...blank,
    editionId: edition.id,
    by: reign.id,
    piece: { title: "", body: [] },
    notes: [],
    asked: true,
    moved,
    death: world.fallen.length - 1,
  });
}

export function elect(
  world: World, id: CharacterId, by: "reader" | "newsroom",
  edition: Edition | null, articles: Article[], now: Date, rng: Rng
) {
  world.vacancy = null;
  world.reign = newReign(id, now, rng);
  if (!edition) return;
  const solemn = articles.some(isTragedy);
  if (by === "newsroom") countEdition(world.reign, articles, null);
  putRecord(world, {
    ...blank,
    editionId: edition.id,
    by: id,
    piece: solemn ? pick(SOBER, edition.id) : CAST[id].speech,
    notes: solemn ? [] : reserveNotes(id, articles, `${id}${edition.id}`),
    // The arrival is a speech of their own, so nobody rewrites it
    asked: true,
    arrival: by,
  });
}

const plantWords = (interim: number, articles: Article[]) =>
  articles.some(isGrave) ? FICUS.sober : FICUS.statements[Math.max(interim - 1, 0) % FICUS.statements.length];

function plantRecord(world: World, edition: Edition, articles: Article[]) {
  const body = plantWords(world.vacancy!.interim, articles);
  putRecord(world, { ...blank, editionId: edition.id, by: "ficus", piece: { title: "Sin declaraciones", body }, notes: [] });
}

/** Moves the world one published edition forward, with texts from the drawer. Says who should write, if anybody. */
export function publish(
  world: World, edition: Edition, articles: Article[], drafted: EditionRecord["moved"], reactions: Reactions, now: Date, rng: Rng
): CharacterId | null {
  if (world.records.some((r) => r.editionId === edition.id)) return null;
  const scheduled = edition.slot !== "manual";

  if (world.vacancy) {
    if (scheduled) world.vacancy.interim++;
    // A new director does not take office on a day of mourning
    if (world.vacancy.interim >= INTERIM_EDITIONS && !articles.some(isTragedy)) {
      elect(world, pick(world.vacancy.candidates, edition.id), "newsroom", edition, articles, now, rng);
      return null;
    }
    plantRecord(world, edition, articles);
    return null;
  }

  const reign = world.reign!;
  // Another edition, failed or made at the same time, may have left its own list
  const titles = new Set(articles.map((a) => a.title));
  const moved = drafted && [...drafted.up, ...drafted.down].every((title) => titles.has(title)) ? drafted : null;
  countLikes(reign, reactions.likes);
  countEdition(reign, articles, moved);
  if (scheduled) reign.age++;

  const late = reign.age - reign.lifespan;
  const wait = articles.some(late >= MAX_DELAY ? isTragedy : isGrave);
  if (scheduled && late >= 0 && !wait) {
    die(world, edition, moved, reactions, now, rng);
    return null;
  }
  const { piece, notes } = reserveWriting(reign.id, edition, articles);
  const solemn = articles.some(isTragedy);
  putRecord(world, {
    ...blank,
    editionId: edition.id,
    by: reign.id,
    piece,
    notes,
    moved,
    omen: scheduled && !articles.some(isGrave) ? omenFor(reign, world.records) : null,
    asked: solemn,
  });
  return solemn ? null : reign.id;
}

/** The record of an edition the director is looking at for the first time. */
export function recordFor(world: World, edition: Edition, articles: Article[]): EditionRecord | null {
  const existing = world.records.find((r) => r.editionId === edition.id);
  if (existing) return existing;
  if (!world.reign) return null;
  return {
    ...blank,
    editionId: edition.id,
    by: world.reign.id,
    ...reserveWriting(world.reign.id, edition, articles),
    asked: articles.some(isTragedy) || !articles.length,
  };
}

export function saveWriting(world: World, record: EditionRecord) {
  putRecord(world, record);
}

export function rehearseOmen(world: World, edition: Edition, articles: Article[]) {
  const record = recordFor(world, edition, articles);
  if (!record || record.by === "ficus") return;
  const { omens, falseAlarm } = CAST[record.by];
  const all = [falseAlarm, omens.cough, omens.delegates, omens.will];
  const next = all[(all.indexOf(record.omen ?? "") + 1) % all.length];
  putRecord(world, { ...record, omen: next });
}

export function rehearseInterim(world: World, edition: Edition, articles: Article[]) {
  if (!world.vacancy) return;
  world.vacancy.interim++;
  plantRecord(world, edition, articles);
}

// ---------- What the browser draws ----------

const dates = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "long", year: "numeric" });
const ROMAN = ["", "", " II", " III", " IV", " V", " VI", " VII", " VIII", " IX", " X"];
const n = (value: number, one: string, many: string) => `${value.toLocaleString("es-ES")} ${value === 1 ? one : many}`;

function persona(id: CharacterId, fallen: Fallen[], upTo = fallen.length) {
  const c = CAST[id];
  const before = fallen.slice(0, upTo).filter((f) => f.id === id).length;
  return {
    id,
    name: c.name + (ROMAN[before + 1] ?? ` ${before + 1}`),
    post: c.feminine ? "Directora" : "Director",
    past: c.past,
    manias: c.manias,
    motto: c.motto,
    up: c.up.map((t) => TRAITS[t].label),
    down: c.down.map((t) => TRAITS[t].label),
  };
}
export type Persona = ReturnType<typeof persona>;

/** The figures are the ones counted during the reign. The rest is fiction, and the page says so. */
function obituary(f: Fallen): string[] {
  const c = CAST[f.id];
  const closed = !f.editions ? "Se fue sin haber cerrado una sola edición, que es una forma como otra de no equivocarse." : `Firmó ${n(f.editions, "edición", "ediciones")} con ${n(f.articles, "noticia", "noticias")} y ${n(f.sources, "fuente enlazada", "fuentes enlazadas")}.`;
  const line = f.moved
    ? ` Cambió el peso de ${n(f.moved, "noticia", "noticias")}, y de todas se acordaba.`
    : " No llegó a cambiar el peso de ninguna noticia. Decía que ya habría tiempo.";
  const favourite = !f.favourite ? "" : f.favourite.rated
    ? ` Entre las que mejor puntuaste está «${f.favourite.title}». La tenía recortada.`
    : ` Le diste un «me gusta» a «${f.favourite.title}». La tenía recortada.`;
  const votes = f.likes + f.ratings;
  const you = votes
    ? `Reaccionaste ${n(votes, "vez", "veces")} durante su mandato${f.topSection ? `, sobre todo por ${f.topSection}` : ""}. ${c.feminine ? "Ella" : "Él"} lo miraba cada mañana antes que el correo.${favourite}`
    : `No votaste ninguna noticia durante su mandato. ${c.feminine ? "Ella" : "Él"} nunca lo mencionó. Nunca lo mencionó varias veces al día.`;
  return [c.death, closed + line, you, c.farewell];
}

function fallenView(world: World, index: number) {
  const f = world.fallen[index];
  const [from, to] = [f.since, f.until].map((d) => dates.format(new Date(d)));
  return {
    ...persona(f.id, world.fallen, index),
    dates: from === to ? `${from}, visto y no visto` : `${from} – ${to}`,
    epitaph: CAST[f.id].epitaph,
    obituary: obituary(f),
    editions: f.editions,
    articles: f.articles,
    votes: f.likes + f.ratings,
  };
}
export type FallenView = ReturnType<typeof fallenView>;

/** Where this edition would open under somebody's rule: the promise a candidate can be held to. */
function wouldOpenWith(id: CharacterId, articles: Article[]) {
  const { articles: sorted, moved } = applyLine(id, articles);
  return sorted.length
    ? { articleId: sorted[0].id, title: sorted[0].title, same: sorted[0].id === articles[0].id, moves: moved.up.length + moved.down.length }
    : null;
}

function election(world: World, articles: Article[]) {
  return {
    candidates: world.vacancy!.candidates.map((id) => ({
      ...persona(id, world.fallen),
      slogan: CAST[id].slogan,
      promises: CAST[id].promises,
      opening: wouldOpenWith(id, articles),
    })),
    remaining: Math.max(INTERIM_EDITIONS - world.vacancy!.interim, 1),
  };
}
export type Election = ReturnType<typeof election>;

function scene(world: World, edition: Edition, articles: Article[], rehearsal: boolean) {
  const last = world.fallen.length - 1;
  const { vacancy } = world;
  const record = recordFor(world, edition, articles);
  if (record?.death != null && world.fallen[record.death]) {
    return {
      kind: "death" as const,
      deceased: fallenView(world, record.death),
      will: CAST[world.fallen[record.death].id].will,
      election: vacancy ? election(world, articles) : null,
    };
  }
  if (record?.by === "ficus" || (vacancy && !record)) {
    return {
      kind: "interim" as const,
      name: FICUS.name,
      body: record?.piece.body ?? plantWords(0, articles),
      deceased: { name: fallenView(world, last).name, post: fallenView(world, last).post },
      election: vacancy ? election(world, articles) : null,
    };
  }
  if (!record) return null;
  const { by } = record;
  const ruling = world.reign?.id === by;
  // A record of somebody buried belongs to their last term
  const term = ruling ? world.fallen.length : world.fallen.findLastIndex((f) => f.id === by);
  return {
    kind: "editorial" as const,
    director: persona(by, world.fallen, Math.max(term, 0)),
    ruling,
    since: ruling ? dates.format(new Date(world.reign!.since)) : null,
    editions: ruling ? world.reign!.tally.editions : null,
    piece: record.piece,
    fresh: record.fresh,
    canAsk: ruling && !record.asked && !rehearsal,
    omen: record.omen,
    notes: record.notes.flatMap(({ articleId, text }) => {
      const article = articles.find((a) => a.id === articleId);
      return article ? [{ articleId, title: article.title, text }] : [];
    }),
    moved: record.moved,
    opening: record.moved || !articles.length ? null : wouldOpenWith(by, articles),
    arrival: record.arrival && {
      by: record.arrival,
      predecessor: term > 0 ? persona(world.fallen[term - 1].id, world.fallen, term - 1).name : null,
      legacy: term > 0 ? CAST[world.fallen[term - 1].id].legacy : null,
    },
  };
}
export type Scene = NonNullable<ReturnType<typeof scene>>;

/** Never sends the age, the lifespan or the omens to come: the reader could look them up. */
export function view(state: State, edition: Edition | null, articles: Article[]) {
  const world = state.rehearsal ?? state.live;
  return {
    rehearsal: state.rehearsal !== null,
    /** To tell the whole front page from a filtered one. */
    total: articles.length,
    scene: edition && scene(world, edition, articles, state.rehearsal !== null),
    vacant: world.vacancy !== null,
    current: world.reign && persona(world.reign.id, world.fallen).name,
    gallery: world.fallen.map((_, i) => fallenView(world, i)).reverse(),
  };
}
export type DirectorView = ReturnType<typeof view>;

import { z } from "zod";
import { fetchJsonSafe } from "../repo-monitor";
import { getTrackedRepos } from "../storage";
import type { TrackedRepoConfig } from "../types";
import { writeCalm, writeCorrection, writeObituary, writeResurrection, type RepoFacts } from "./obituary-texts";
import { ExperimentError, type JournalContext, type ServerExperiment } from "./types";

const THRESHOLDS = [14, 30, 60, 90, 180, 365];
const DEFAULT_THRESHOLD = 90;
const DAY_MS = 86_400_000;
const MAX_NOTICES = 60;
const PAGE_SIZE = 100;
const GITHUB_API = "https://api.github.com";
/** GitHub's own rule: letters, digits and single hyphens inside, 39 characters at most. */
const GITHUB_USER = /^[a-z\d](?:-?[a-z\d]){0,38}$/i;
const FULL_NAME = /^[\w.-]+\/[\w.-]+$/;

const FactsSchema = z.object({
  name: z.string(),
  url: z.string(),
  host: z.string(),
  born: z.string(),
  last: z.string(),
  days: z.number(),
  archived: z.boolean(),
  stars: z.number(),
  language: z.string().nullable(),
  openIssues: z.number(),
  branch: z.string(),
}) satisfies z.ZodType<RepoFacts>;

const NoticeBase = z.object({
  id: z.string(),
  editionId: z.string(),
  at: z.string(),
  turn: z.number(),
  facts: FactsSchema,
  lastWords: z.string().nullable(),
});
const ObituarySchema = NoticeBase.extend({
  kind: z.literal("obituary"),
  text: z.object({
    intro: z.string(),
    death: z.string(),
    cause: z.string(),
    relatives: z.string(),
    funeral: z.string(),
    farewell: z.string(),
  }),
  reply: z.object({ reader: z.string(), correction: z.string() }).nullable(),
});
const ResurrectionSchema = NoticeBase.extend({
  kind: z.literal("resurrection"),
  text: z.object({ news: z.string(), comment: z.string() }),
});
const NoticeSchema = z.discriminatedUnion("kind", [ObituarySchema, ResurrectionSchema]);

const BurialSchema = z.object({
  name: z.string(),
  url: z.string(),
  at: z.string(),
  last: z.string(),
  days: z.number(),
  archived: z.boolean(),
  contested: z.boolean(),
});

const RollSchema = z.object({
  editionId: z.string(),
  checked: z.number(),
  unreachable: z.number(),
  userFailed: z.boolean(),
  /** Dead without an obituary yet: they get one per edition. */
  waiting: z.number(),
  /** The living repo that has been still the longest. */
  palest: z.object({ name: z.string(), url: z.string(), days: z.number() }).nullable(),
  calm: z.object({ title: z.string(), text: z.string() }).nullable(),
  byReader: z.boolean(),
});

const StateSchema = z.object({
  threshold: z.number().refine((n) => THRESHOLDS.includes(n)).catch(DEFAULT_THRESHOLD),
  user: z.string().regex(GITHUB_USER).nullable().catch(null),
  turn: z.number().int().min(0).catch(0),
  /** By repo id. A repo stays here until it moves again, so one death never gets two obituaries. */
  buried: z.record(z.string(), BurialSchema).catch({}),
  notices: z.array(NoticeSchema).catch([]),
  roll: RollSchema.nullable().catch(null),
});

export type Obituary = z.infer<typeof ObituarySchema>;
export type Resurrection = z.infer<typeof ResurrectionSchema>;
type Notice = z.infer<typeof NoticeSchema>;
type State = z.infer<typeof StateSchema>;
export interface Patient extends RepoFacts {
  id: string;
  commitsUrl: string;
}

export interface ObituariesView {
  settings: { threshold: number; user: string | null; thresholds: number[] };
  obituary: Obituary | null;
  resurrection: Resurrection | null;
  /** The last roll call, when it was about this edition. */
  roll: State["roll"];
  neverRolled: boolean;
  /** So the browser can tell whether a filter is hiding part of the edition. */
  articleCount: number;
  cemetery: Array<{ name: string; url: string; last: string; contested: boolean }>;
}

/** Both GitHub and Forgejo answer with this, except for the fields that say so. */
const ApiRepoSchema = z.object({
  id: z.number(),
  name: z.string(),
  full_name: z.string().regex(FULL_NAME),
  fork: z.boolean().catch(false),
  archived: z.boolean().catch(false),
  created_at: z.iso.datetime({ offset: true }),
  pushed_at: z.iso.datetime({ offset: true }).nullish(), // GitHub
  stargazers_count: z.number().optional(), // GitHub
  stars_count: z.number().optional(), // Forgejo
  open_issues_count: z.number().catch(0),
  language: z.string().nullish(),
  default_branch: z.string().catch("main"),
  size: z.number().catch(1),
});
type ApiRepo = z.infer<typeof ApiRepoSchema>;

const ApiCommitSchema = z.object({
  commit: z.object({ message: z.string(), committer: z.object({ date: z.iso.datetime({ offset: true }) }) }),
});

function toPatient(repo: ApiRepo, lastCommit: string, { baseUrl, htmlUrl, github }: { baseUrl: string; htmlUrl: string; github: boolean }): Patient {
  const hostname = new URL(htmlUrl).host;
  // An imported repo brings commits older than itself, and nobody dies before being born
  const last = Date.parse(lastCommit) < Date.parse(repo.created_at) ? repo.created_at : lastCommit;
  return {
    id: `${hostname}#${repo.id}`,
    commitsUrl: `${baseUrl}/repos/${repo.full_name}/commits?${github ? "per_page" : "stat=false&limit"}=1`,
    name: repo.name,
    url: htmlUrl,
    host: github ? "GitHub" : hostname,
    born: repo.created_at,
    last,
    days: Math.max(Math.floor((Date.now() - Date.parse(last)) / DAY_MS), 0),
    archived: repo.archived,
    stars: repo.stargazers_count ?? repo.stars_count ?? 0,
    language: repo.language || null,
    openIssues: repo.open_issues_count,
    branch: repo.default_branch,
  };
}

async function fetchLastCommit(url: string) {
  const parsed = z.array(ApiCommitSchema).min(1).safeParse(await fetchJsonSafe(url));
  return parsed.success ? parsed.data[0].commit : null;
}

async function examineTracked(config: TrackedRepoConfig): Promise<Patient | null> {
  const { success, data: repo } = ApiRepoSchema.safeParse(
    await fetchJsonSafe(`${config.baseUrl}/repos/${config.owner}/${config.repo}`)
  );
  if (!success) return null;
  const github = config.platform === "github";
  const source = { baseUrl: config.baseUrl, htmlUrl: config.htmlUrl, github };
  if (github) return repo.pushed_at ? toPatient(repo, repo.pushed_at, source) : null;
  // Forgejo has no push date, and its `updated_at` also moves when somebody edits the description
  const patient = toPatient(repo, repo.created_at, source);
  const commit = await fetchLastCommit(patient.commitsUrl);
  return commit && toPatient(repo, commit.committer.date, source);
}

async function fetchUserPage(user: string, direction: "asc" | "desc"): Promise<ApiRepo[] | null> {
  const raw = await fetchJsonSafe<unknown>(
    `${GITHUB_API}/users/${user}/repos?type=owner&sort=pushed&direction=${direction}&per_page=${PAGE_SIZE}`
  );
  if (!Array.isArray(raw)) return null;
  return raw.flatMap((item) => ApiRepoSchema.safeParse(item).data ?? []);
}

/** The repos the user owns. Forks and empty ones never lived on their own, and one named after its owner would read as the obituary of a person. */
async function examineUser(user: string): Promise<Patient[] | null> {
  const oldest = await fetchUserPage(user, "asc");
  if (!oldest) return null;
  // Past one page the ones that just came back are at the other end
  const newest = oldest.length === PAGE_SIZE ? ((await fetchUserPage(user, "desc")) ?? []) : [];
  const namedAfterOwner = new RegExp(`(^|[-_.])${user}($|[-_.])`, "i");
  return [...oldest, ...newest].flatMap((repo) =>
    repo.fork || !repo.size || !repo.pushed_at || namedAfterOwner.test(repo.name)
      ? []
      : toPatient(repo, repo.pushed_at, { baseUrl: GITHUB_API, htmlUrl: `https://github.com/${repo.full_name}`, github: true })
  );
}

async function takeCensus(journalId: string, user: string | null) {
  const tracked = await getTrackedRepos(journalId);
  const [examined, owned] = await Promise.all([Promise.all(tracked.map(examineTracked)), user ? examineUser(user) : []]);
  const watched = examined.filter((p) => p !== null);
  return {
    watched,
    owned: (owned ?? []).filter((p) => !watched.some((w) => w.id === p.id)),
    unreachable: examined.length - watched.length,
    userFailed: owned === null,
  };
}

/** Splits the living from the dead. Pure, so the rules can be tested without an API. */
export function diagnose(patients: Patient[], { threshold, buried }: Pick<State, "threshold" | "buried">) {
  const isDead = (p: Patient) => p.archived || p.days >= threshold;
  const living = patients.filter((p) => !isDead(p)).sort((a, b) => b.days - a.days);
  return {
    // The most recent death is the news; the old ones can wait a bit longer
    dead: patients.filter((p) => isDead(p) && !buried[p.id]).sort((a, b) => a.days - b.days),
    risen: living.filter((p) => {
      const grave = buried[p.id];
      // Raising the threshold brings nobody back: the repo itself has to move
      return grave && (Date.parse(p.last) > Date.parse(grave.last) || grave.archived);
    }),
    palest: living.find((p) => !buried[p.id]) ?? null,
  };
}

const HARMLESS_WORDS = new Set(
  `a an and in for from of on the to with de del el en la las los para por un una y
  add added adding bump change changed changes clean cleanup commit delete deleted final first fix fixed fixes fixing improve initial
  last minor more move new now old refactor release remove removed rename small some stuff temp test testing tests tweak update
  updated updates updating upgrade use v version wip work working
  actualizar actualiza actualizado añadir añade arreglar arregla arreglo arreglos borrar cambio cambios corregir inicial limpieza mejora mejoras
  nuevo nueva pequeño pequeños prueba pruebas primer quitar último versión
  api app bug bugs build changelog chore ci code comment comments config css dependencies deps dev docker dockerfile docs documentation error
  errors feat file files gitignore html image images index js json license lint log logs main md package page readme script scripts
  settings style styles tag ts typo typos ui url workflow yaml yml`.split(/\s+/)
);

/** The first line of the last commit when every word is known. A list of what to hide would always miss some name, secret or private sorrow. */
export function lastWords(message: string): string | null {
  const line = message.split("\n")[0].trim();
  const words = line.toLowerCase().match(/\p{L}+/gu);
  return words?.every((word) => HARMLESS_WORDS.has(word)) && !/\d{4}/.test(line) && line.length <= 80 ? line : null;
}

async function load(ctx: JournalContext): Promise<State> {
  const raw = await ctx.loadState<unknown>();
  // A random start, so two readers do not get the same texts in the same order
  return StateSchema.safeParse(raw).data ?? StateSchema.parse({ turn: Math.floor(Math.random() * 1000) });
}

const factsOf = ({ id: _id, commitsUrl: _url, ...facts }: Patient): RepoFacts => facts;

/** Looks for the dead and the risen, and prints at most one notice of each kind in the edition. */
async function rollCall(ctx: JournalContext, editionId: string, byReader: boolean): Promise<State> {
  const before = await load(ctx);
  const census = await takeCensus(ctx.journalId, before.user);
  const everyone = [...census.watched, ...census.owned];
  if (!everyone.length && (census.unreachable || census.userFailed)) {
    throw new ExperimentError("El forense ha llamado y nadie contesta: no se ha podido leer ningún repositorio. Prueba dentro de un rato.");
  }
  const first = diagnose(everyone, before);
  const words = new Map<string, string | null>();
  await Promise.all(
    [first.dead[0], first.risen[0]].map(async (p) => {
      if (!p) return;
      const commit = await fetchLastCommit(p.commitsUrl);
      // A repo can come back without a new commit, and then its old one is not its first words
      const grave = before.buried[p.id];
      const isNew = commit && (!grave || Date.parse(commit.committer.date) > Date.parse(grave.last));
      words.set(p.id, isNew ? lastWords(commit.message) : null);
    })
  );

  // The reader may have replied or changed the settings while the APIs answered
  const state = await load(ctx);
  // Nothing of a user the reader has just removed may be saved again
  const patients = state.user === before.user ? everyone : census.watched;
  const { dead, risen, palest } = diagnose(patients, state);
  const printed = (kind: Notice["kind"]) => state.notices.some((n) => n.kind === kind && n.editionId === editionId);
  const at = new Date().toISOString();
  const base = (p: Patient) => ({
    id: crypto.randomUUID(),
    editionId,
    at,
    turn: state.turn,
    facts: factsOf(p),
    lastWords: words.get(p.id) ?? null,
  });

  const back = printed("resurrection") ? undefined : risen[0];
  if (back) {
    state.notices.push({ ...base(back), kind: "resurrection", text: writeResurrection(back, state.buried[back.id], state.turn) });
    delete state.buried[back.id];
  }
  const deceased = printed("obituary") ? undefined : dead.shift();
  if (deceased) {
    state.notices.push({ ...base(deceased), kind: "obituary", text: writeObituary(deceased, state.turn), reply: null });
    const { name, url, last, days, archived } = deceased;
    state.buried[deceased.id] = { name, url, last, days, archived, at, contested: false };
  }
  // "Nobody died" is a fact too: without most of the answers it cannot be printed
  const blind = census.userFailed || census.unreachable > patients.length;
  if (blind && !back && !deceased && !dead.length && !printed("obituary")) {
    throw new ExperimentError(
      census.userFailed
        ? "No podemos asegurar que no haya muertos: GitHub no nos da los repositorios de tu usuario. Comprueba el nombre o prueba dentro de un rato."
        : "No podemos asegurar que no haya muertos: la mayoría de los repositorios no contesta. Prueba dentro de un rato."
    );
  }
  state.notices = state.notices.slice(-MAX_NOTICES);
  state.roll = {
    editionId,
    checked: patients.length,
    unreachable: census.unreachable,
    userFailed: census.userFailed,
    waiting: dead.length,
    palest: palest && { name: palest.name, url: palest.url, days: palest.days },
    calm: deceased || dead.length || printed("obituary") ? null : writeCalm(patients.length, census.unreachable, state.turn),
    byReader,
  };
  state.turn++;
  await ctx.saveState(state);
  return state;
}

/** Forgets the repos the reader does not watch: the address of each one carries the name of the user it came from. */
async function forgetUser(state: State, journalId: string) {
  const watched = new Set((await getTrackedRepos(journalId)).map((r) => r.htmlUrl));
  state.notices = state.notices.filter((n) => watched.has(n.facts.url));
  state.buried = Object.fromEntries(Object.entries(state.buried).filter(([, grave]) => watched.has(grave.url)));
  state.roll = null;
}

function view(state: State, editionId: string | undefined, articleCount: number): ObituariesView {
  const here = state.notices.filter((n) => n.editionId === editionId);
  return {
    settings: { threshold: state.threshold, user: state.user, thresholds: THRESHOLDS },
    obituary: here.find((n) => n.kind === "obituary") ?? null,
    resurrection: here.find((n) => n.kind === "resurrection") ?? null,
    roll: state.roll?.editionId === editionId ? state.roll : null,
    neverRolled: !state.roll,
    articleCount,
    cemetery: Object.values(state.buried)
      .sort((a, b) => b.at.localeCompare(a.at))
      .map(({ name, url, last, contested }) => ({ name, url, last, contested })),
  };
}

const ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("roll") }),
  z.object({
    type: z.literal("settings"),
    threshold: z.number().refine((n) => THRESHOLDS.includes(n)).optional(),
    user: z.string().trim().max(60).nullable().optional(),
  }),
  z.object({ type: z.literal("reply"), id: z.string().max(60), text: z.string().trim().min(1).max(160) }),
]);

export const obituaries: ServerExperiment = {
  async afterSave(ctx, edition) {
    const { roll, notices } = await rollCall(ctx, edition.id, false);
    const printed = notices.filter((n) => n.editionId === edition.id).length;
    ctx.log(`Esquelas: ${roll?.checked ?? 0} repositorios revisados, ${printed} avisos publicados, ${roll?.waiting ?? 0} en espera`);
  },

  async read(ctx) {
    return view(await load(ctx), ctx.edition?.id, ctx.articles.length);
  },

  async act(ctx, action) {
    const { success, data } = ActionSchema.safeParse(action);
    if (!success) throw new ExperimentError("No hemos entendido la petición. Revisa el texto: admite hasta 160 caracteres.");
    const show = (state: State) => view(state, ctx.edition?.id, ctx.articles.length);

    if (data.type === "roll") {
      if (!ctx.edition) throw new ExperimentError("Hace falta una edición donde publicar la esquela.");
      return show(await rollCall(ctx, ctx.edition.id, true));
    }

    const state = await load(ctx);
    if (data.type === "settings") {
      const user = data.user || null;
      if (user && !GITHUB_USER.test(user)) {
        throw new ExperimentError("Ese usuario de GitHub no es válido: solo letras, números y guiones sueltos, hasta 39 caracteres.");
      }
      if (data.user !== undefined && user !== state.user) {
        if (state.user) await forgetUser(state, ctx.journalId);
        state.user = user;
      }
      if (data.threshold) state.threshold = data.threshold;
    } else {
      const notice = state.notices.find((n) => n.id === data.id);
      if (notice?.kind !== "obituary") throw new ExperimentError("Esa esquela ya no está en el archivo.");
      if (notice.reply) throw new ExperimentError("Esta esquela ya está rectificada.");
      notice.reply = { reader: data.text, correction: writeCorrection(notice.facts, notice.turn) };
      const grave = Object.values(state.buried).find((b) => b.at === notice.at);
      if (grave) grave.contested = true;
    }
    await ctx.saveState(state);
    return show(state);
  },
};

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import * as storage from "./storage";

// Every storage call must stay inside its journal: the service key bypasses RLS, so a request
// without the filter would read or change another reader's data.

const JOURNAL = "11111111-1111-4111-8111-111111111111";
const EDITION = "22222222-2222-4222-8222-222222222222";
const DATE = "2026-01-02";

process.env.SUPABASE_URL = "https://supabase.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";

interface Recorded {
  method: string;
  table: string;
  params: URLSearchParams;
  rows: Record<string, unknown>[];
}

let requests: Recorded[] = [];
let emptyReads = false;

const ROW = { id: EDITION, key: "newsletter_slot", value: "morning", edition_date: DATE, created_at: DATE };

globalThis.fetch = async (input, init) => {
  const url = new URL(String(input));
  const method = init?.method ?? "GET";
  const body = init?.body ? JSON.parse(String(init.body)) : [];
  requests.push({
    method,
    table: url.pathname.split("/").pop()!,
    params: url.searchParams,
    rows: Array.isArray(body) ? body : [body],
  });
  const single = new Headers(init?.headers).get("accept")?.includes("pgrst.object");
  const rows = emptyReads && method === "GET" ? [] : [ROW];
  return new Response(JSON.stringify(single ? ROW : rows), {
    status: 200,
    headers: { "Content-Type": "application/json", "Content-Range": "0-0/1" },
  });
};

const edition = { slot: "manual" as const, editionDate: DATE, title: "t", summary: "s" };
const article = {
  sectionSlug: "s", sectionName: "S", title: "t", subtitle: "", bodyMarkdown: "", wordCount: 0,
  verificationStatus: "verified" as const, verificationNote: "", coverImageUrl: "", inlineImages: [],
  youtubeVideos: [], sourceLinks: [], repoKey: null, importance: 5,
} as unknown as Parameters<typeof storage.saveEditionWithArticles>[2][number];
const repo = { repoKey: "o/r", platform: "github" as const, owner: "o", repo: "r", baseUrl: "", htmlUrl: "", description: "" };

/** One call for each function that belongs to a journal. */
const SCOPED: Record<string, () => Promise<unknown>> = {
  setArticleLike: async () => {
    const like = { articleId: "a", sectionSlug: "s", articleTitle: "t" };
    await storage.setArticleLike(JOURNAL, { ...like, liked: true });
    await storage.setArticleLike(JOURNAL, { ...like, liked: false });
  },
  setArticleSaved: async () => {
    await storage.setArticleSaved(JOURNAL, "a", true);
    await storage.setArticleSaved(JOURNAL, "a", false);
  },
  listRecentLikes: () => storage.listRecentLikes(JOURNAL),
  countRecentArticlesBySection: () => storage.countRecentArticlesBySection(JOURNAL),
  getLikedArticleIds: () => storage.getLikedArticleIds(JOURNAL, ["a"]),
  getSavedArticleIds: () => storage.getSavedArticleIds(JOURNAL, ["a"]),
  listSearchableArticles: () => storage.listSearchableArticles(JOURNAL),
  listSavedArticleIds: () => storage.listSavedArticleIds(JOURNAL),
  listEditions: () => storage.listEditions(JOURNAL),
  listRecentSourceUrls: () => storage.listRecentSourceUrls(JOURNAL, 2),
  getEditionWithArticles: () => storage.getEditionWithArticles(JOURNAL, "id-from-another-journal"),
  saveEditionWithArticles: () => storage.saveEditionWithArticles(JOURNAL, edition, [article]),
  getTopicPreferences: async () => {
    await storage.getTopicPreferences(JOURNAL);
    emptyReads = true;
    await storage.getTopicPreferences(JOURNAL);
  },
  upsertTopicPreference: () =>
    storage.upsertTopicPreference(JOURNAL, { label: "l", sectionSlug: "s", status: "active", priority: "normal", note: "" }),
  toggleTopicStatus: () => storage.toggleTopicStatus(JOURNAL, "id", "muted"),
  deleteTopicPreference: () => storage.deleteTopicPreference(JOURNAL, "id"),
  getTrackedRepos: () => storage.getTrackedRepos(JOURNAL),
  addTrackedRepo: () => storage.addTrackedRepo(JOURNAL, repo),
  removeTrackedRepo: () => storage.removeTrackedRepo(JOURNAL, "o/r"),
  getRepoCheckpoints: () => storage.getRepoCheckpoints(JOURNAL),
  saveRepoCheckpoint: () =>
    storage.saveRepoCheckpoint(JOURNAL, {
      ...repo, lastReleaseTag: null, lastCommitSha: null, lastCommitTitle: null, lastCheckedAt: DATE,
    }),
  addFeedbackLog: () => storage.addFeedbackLog(JOURNAL, "m", []),
  listFeedbackLog: () => storage.listFeedbackLog(JOURNAL),
  saveArticleFeedback: () =>
    storage.saveArticleFeedback(JOURNAL, {
      articleId: "a", sectionSlug: "s", sectionName: "S", articleTitle: "t",
      interestScore: 3, likedScore: 3, depthScore: 3, noveltyScore: 3, comment: "",
    }),
  listArticleFeedback: () => storage.listArticleFeedback(JOURNAL),
  getArticleFeedbackByArticleId: () => storage.getArticleFeedbackByArticleId(JOURNAL, "a"),
  saveEditionLog: () =>
    storage.saveEditionLog(JOURNAL, {
      editionId: null, slot: "manual", source: "cli", status: "success", startedAt: DATE, finishedAt: DATE,
      durationMs: 0, articlesCount: 0, repoUpdates: 0, webArticles: 0, steps: [], errorMessage: null,
    }),
  listEditionLogs: () => storage.listEditionLogs(JOURNAL),
  listYouTubeChannels: () => storage.listYouTubeChannels(JOURNAL),
  addYouTubeChannel: () => storage.addYouTubeChannel(JOURNAL, { channelId: "c", name: "n", avatarUrl: "" }),
  setYouTubeChannelStatus: () => storage.setYouTubeChannelStatus(JOURNAL, "c", "muted"),
  removeYouTubeChannel: () => storage.removeYouTubeChannel(JOURNAL, "c"),
  listSeenVideoIds: () => storage.listSeenVideoIds(JOURNAL, ["v"]),
  saveSeenVideos: () =>
    storage.saveSeenVideos(JOURNAL, [{ videoId: "v", channelId: "c", outcome: "article", secondsProcessed: 1 }]),
  listNewsletterSources: () => storage.listNewsletterSources(JOURNAL),
  addNewsletterSource: () => storage.addNewsletterSource(JOURNAL, { name: "n" }),
  setNewsletterSourceStatus: () => storage.setNewsletterSourceStatus(JOURNAL, "n", "muted"),
  removeNewsletterSource: () => storage.removeNewsletterSource(JOURNAL, "n"),
  getNewsletterSlot: () => storage.getNewsletterSlot(JOURNAL),
  setNewsletterSlot: () => storage.setNewsletterSlot(JOURNAL, "evening"),
  getCounterSettings: async () => {
    emptyReads = true;
    await storage.getCounterSettings(JOURNAL);
  },
  saveCustomCounters: () => storage.saveCustomCounters(JOURNAL, []),
  saveHiddenCounters: () => storage.saveHiddenCounters(JOURNAL, []),
  getEnabledExperiments: async () => {
    emptyReads = true;
    await storage.getEnabledExperiments(JOURNAL);
  },
  saveEnabledExperiments: () => storage.saveEnabledExperiments(JOURNAL, ["x"]),
  getExperimentState: async () => {
    emptyReads = true;
    await storage.getExperimentState(JOURNAL, "x");
  },
  saveExperimentState: () => storage.saveExperimentState(JOURNAL, "x", {}),
  enqueueNewsletterEmail: () =>
    storage.enqueueNewsletterEmail(JOURNAL, {
      dedupeKey: "k", senderEmail: "e", senderName: "", subject: "", bodyText: "", webUrl: "",
    }),
  listPendingNewsletterEmails: () => storage.listPendingNewsletterEmails(JOURNAL),
  listRecentNewsletterEmails: () => storage.listRecentNewsletterEmails(JOURNAL),
  markNewsletterEmailsProcessed: () => storage.markNewsletterEmailsProcessed(JOURNAL, [{ id: "m", outcome: "article" }]),
};

/** Functions that cover every journal on purpose, or touch no journal data. */
const GLOBAL = new Set([
  "EditionSlotTakenError", "mapEditionRow", "mapArticleRow", "beginAuthAttempt", "refundAuthAttempt",
  "pruneOldEditions", "sumSeenVideoSeconds", "countArticleFeedback", "listJournals", "getJournal",
]);

function assertScoped({ method, table, params, rows }: Recorded) {
  const where = `${method} ${table}?${decodeURIComponent(params.toString())}`;
  if (method === "POST") {
    assert.ok(rows.length, where);
    // Articles have no journal_id: they hang from an edition, and EDITION is the one just saved
    const [column, owner] = table === "articles" ? ["edition_id", EDITION] : ["journal_id", JOURNAL];
    for (const row of rows) assert.equal(row[column], owner, where);
    const conflict = params.get("on_conflict");
    if (conflict) assert.match(conflict, /^journal_id,/, where);
    return;
  }
  const scoped =
    table === "articles"
      ? params.get("editions.journal_id") === `eq.${JOURNAL}` ||
        [`eq.${EDITION}`, `in.(${EDITION})`].includes(params.get("edition_id") ?? "")
      : params.get("journal_id") === `eq.${JOURNAL}`;
  assert.ok(scoped, `sin filtro de diario: ${where}`);
}

beforeEach(() => {
  requests = [];
  emptyReads = false;
});

test("every storage function is listed as scoped or global", () => {
  const functions = Object.entries(storage).flatMap(([name, value]) => (typeof value === "function" ? [name] : []));
  assert.deepEqual(functions.filter((name) => !(name in SCOPED) && !GLOBAL.has(name)), []);
});

for (const [name, call] of Object.entries(SCOPED)) {
  test(`${name} stays inside its journal`, async () => {
    await call();
    assert.ok(requests.length, "no request was sent");
    requests.forEach(assertScoped);
  });
}

test("pruneOldEditions keeps the newest editions of each journal", async () => {
  const row = (id: string, journal_id: string, created_at: string) => ({
    id, journal_id, created_at, edition_date: created_at, slot: "morning",
  });
  const recorded = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const isList = new URL(String(input)).pathname.endsWith("/editions");
    const rows = isList
      ? [row("a1", "a", "2026-01-01"), row("a2", "a", "2026-01-02"), row("b1", "b", "2025-01-01")]
      : [];
    return new Response(init?.method === "HEAD" ? null : JSON.stringify(rows), {
      headers: { "Content-Type": "application/json", "Content-Range": "*/0" },
    });
  };
  try {
    const { editions } = await storage.pruneOldEditions({ keepDays: 14, keepLatest: 1 });
    assert.deepEqual(editions.map((e) => e.id), ["a1"]);
  } finally {
    globalThis.fetch = recorded;
  }
});

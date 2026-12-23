import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DEFAULT_TRACKED_REPOS, getDefaultTopicPreferences } from "./profile";
import { FIRST_JOURNAL_ID } from "./journal";
import type { ArticleLikeSignal } from "./learning";
import type {
  Article,
  ArticleSurveyFeedback,
  CustomCounter,
  Edition,
  EditionLogEntry,
  EditionSlot,
  Journal,
  NewsletterEmail,
  NewsletterPublishSlot,
  NewsletterSource,
  RepoCheckpoint,
  SeenVideo,
  TopicPreference,
  TrackedRepoConfig,
  UserFeedbackEntry,
  YouTubeChannel,
} from "./types";

export class EditionSlotTakenError extends Error {
  constructor(
    readonly slot: EditionSlot,
    readonly editionDate: string
  ) {
    super(`Ya existe una edición "${slot}" para ${editionDate}`);
    this.name = "EditionSlotTakenError";
  }
}

export async function setArticleLike(journalId: string, input: {
  articleId: string;
  sectionSlug: string;
  articleTitle: string;
  liked: boolean;
}): Promise<void> {
  const sb = getSupabaseClient();

  if (!sb) {
    const store = readLocalStore(journalId);
    store.articleLikes = store.articleLikes.filter((l) => l.articleId !== input.articleId);
    if (input.liked) {
      store.articleLikes.push({
        articleId: input.articleId,
        sectionSlug: input.sectionSlug,
        articleTitle: input.articleTitle,
        createdAt: new Date().toISOString(),
      });
    }
    writeLocalStore(journalId, store);
    return;
  }

  if (input.liked) {
    const { error } = await journalTable(sb, journalId, "article_likes").upsert(
      {
        article_id: input.articleId,
        section_slug: input.sectionSlug,
        article_title: input.articleTitle,
      },
      { onConflict: "journal_id,article_id" }
    );
    if (error) throw new Error(`setArticleLike: ${error.message}`);
    return;
  }

  const { error } = await journalTable(sb, journalId, "article_likes").delete().eq("article_id", input.articleId);
  if (error) throw new Error(`setArticleLike: ${error.message}`);
}

export async function setArticleSaved(journalId: string, articleId: string, saved: boolean): Promise<void> {
  const sb = getSupabaseClient();

  if (!sb) {
    const store = readLocalStore(journalId);
    store.articleSaves = store.articleSaves.filter((s) => s.articleId !== articleId);
    if (saved) store.articleSaves.push({ articleId, createdAt: new Date().toISOString() });
    writeLocalStore(journalId, store);
    return;
  }

  const { error } = saved
    ? await journalTable(sb, journalId, "article_saves").upsert({ article_id: articleId }, { onConflict: "journal_id,article_id" })
    : await journalTable(sb, journalId, "article_saves").delete().eq("article_id", articleId);
  if (error) throw new Error(`setArticleSaved: ${error.message}`);
}

export const LEARNING_WINDOW_DAYS = 14;

/** Likes created in the last LEARNING_WINDOW_DAYS days, for learning.ts. */
export async function listRecentLikes(journalId: string): Promise<ArticleLikeSignal[]> {
  const cutoff = new Date(Date.now() - LEARNING_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore(journalId).articleLikes.filter((l) => l.createdAt >= cutoff);
  }
  const { data, error } = await journalTable(sb, journalId, "article_likes")
    .select("article_id, section_slug, article_title, created_at")
    .gte("created_at", cutoff)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error || !Array.isArray(data)) throw new Error(`listRecentLikes: ${error?.message ?? "sin datos"}`);
  return data.map((row) => ({
    articleId: String(row.article_id),
    sectionSlug: String(row.section_slug),
    articleTitle: String(row.article_title ?? ""),
    createdAt: String(row.created_at),
  }));
}

/** Articles published per section by editions of the last LEARNING_WINDOW_DAYS days (Madrid dates). */
export async function countRecentArticlesBySection(journalId: string): Promise<Record<string, number>> {
  const cutoffDate = madridDateMinusDays(LEARNING_WINDOW_DAYS - 1);
  const counts: Record<string, number> = {};
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    const ids = new Set(store.editions.filter((e) => e.editionDate >= cutoffDate).map((e) => e.id));
    for (const a of store.articles) {
      if (ids.has(a.editionId)) counts[a.sectionSlug] = (counts[a.sectionSlug] ?? 0) + 1;
    }
    return counts;
  }
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await sb.from("articles")
      .select("id, section_slug, editions!inner(edition_date)")
      .eq("editions.journal_id", journalId)
      .gte("editions.edition_date", cutoffDate)
      .order("id")
      .range(from, from + pageSize - 1);
    if (error || !Array.isArray(data)) {
      throw new Error(`countRecentArticlesBySection: ${error?.message ?? "sin datos"}`);
    }
    for (const row of data) {
      const slug = String(row.section_slug);
      counts[slug] = (counts[slug] ?? 0) + 1;
    }
    if (data.length < pageSize) break;
  }
  return counts;
}

export async function getLikedArticleIds(journalId: string, articleIds: string[]): Promise<string[]> {
  return filterMarkedIds(journalId, "article_likes", "articleLikes", articleIds);
}

export async function getSavedArticleIds(journalId: string, articleIds: string[]): Promise<string[]> {
  return filterMarkedIds(journalId, "article_saves", "articleSaves", articleIds);
}

/** The ids among `articleIds` that have a row in the mark table (or its local-store list). */
async function filterMarkedIds(
  journalId: string,
  table: "article_likes" | "article_saves",
  localKey: "articleLikes" | "articleSaves",
  articleIds: string[]
): Promise<string[]> {
  if (articleIds.length === 0) return [];
  const sb = getSupabaseClient();
  if (!sb) {
    const wanted = new Set(articleIds);
    return readLocalStore(journalId)
      [localKey].map((m) => m.articleId)
      .filter((id) => wanted.has(id));
  }
  const { data, error } = await journalTable(sb, journalId, table).select("article_id").in("article_id", articleIds);
  if (error || !Array.isArray(data)) throw new Error(`filterMarkedIds(${table}): ${error?.message ?? "sin datos"}`);
  return data.map((row) => String(row.article_id));
}

const PAGE_SIZE = 1000;

/** Reads every row of a query that Supabase would cut at PAGE_SIZE. The query needs a stable order. */
async function readAllRows(
  label: string,
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error || !Array.isArray(data)) throw new Error(`${label}: ${error?.message ?? "sin datos"}`);
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

/** Every stored article, newest first, for the search box. */
export async function listSearchableArticles(journalId: string): Promise<Article[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return [...readLocalStore(journalId).articles].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }
  const rows = await readAllRows("listSearchableArticles", (from, to) =>
    sb
      .from("articles")
      .select("*, editions!inner(journal_id)")
      .eq("editions.journal_id", journalId)
      .order("published_at", { ascending: false })
      .order("id")
      .range(from, to)
  );
  return rows.map(mapArticleRow);
}

export async function listSavedArticleIds(journalId: string): Promise<string[]> {
  const sb = getSupabaseClient();
  if (!sb) return readLocalStore(journalId).articleSaves.map((s) => s.articleId);
  const rows = await readAllRows("listSavedArticleIds", (from, to) =>
    journalTable(sb, journalId, "article_saves").select("article_id").order("article_id").range(from, to)
  );
  return rows.map((row) => String(row.article_id));
}

function isScheduledSlot(slot: EditionSlot): boolean {
  return slot === "morning" || slot === "evening";
}

interface LocalStore {
  editions: Edition[];
  articles: Article[];
  topicPreferences: TopicPreference[];
  repoCheckpoints: RepoCheckpoint[];
  trackedRepos?: TrackedRepoConfig[];
  feedbackLog: UserFeedbackEntry[];
  articleFeedback: ArticleSurveyFeedback[];
  articleLikes: ArticleLikeEntry[];
  articleSaves: Array<{ articleId: string; createdAt: string }>;
  editionLogs: EditionLogEntry[];
  youtubeChannels: YouTubeChannel[];
  youtubeSeenVideos: Array<SeenVideo & { processedAt: string }>;
  newsletterSources: NewsletterSource[];
  newsletterInbox: NewsletterEmail[];
  newsletterSlot: NewsletterPublishSlot;
  customCounters: CustomCounter[];
  hiddenCounters: string[];
  experiments: Record<string, unknown>;
  authAttempts: Record<string, AuthAttemptEntry>;
  /** Only in the first journal's file. Missing: that journal is the only one. */
  journals?: Journal[];
}

interface ArticleLikeEntry {
  articleId: string;
  sectionSlug: string;
  articleTitle: string;
  createdAt: string;
}

interface AuthAttemptEntry {
  windowStart: string;
  failures: number;
  updatedAt: string;
}

export interface AuthAttemptResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface AuthAttemptLimits {
  ipLimit: number;
  ipWindowSeconds: number;
  globalLimit: number;
  globalWindowSeconds: number;
}

const DEFAULT_NEWSLETTER_SOURCES: NewsletterSource[] = [
  { id: "nate-gentile", name: "Nate Gentile", senderHint: "nategentile.com", status: "active" },
];

const LOCAL_STORE_DIR = path.join(process.cwd(), "data");

/** The first journal keeps the file name from before multi-user, which `seed:local` also writes. */
function localStorePath(journalId: string): string {
  const name = journalId === FIRST_JOURNAL_ID ? "local-store.json" : `local-store-${journalId}.json`;
  return path.join(LOCAL_STORE_DIR, name);
}

/** Every journal with a local file, for the few functions that cover all of them. */
function localJournalIds(): string[] {
  const files = fs.existsSync(LOCAL_STORE_DIR) ? fs.readdirSync(LOCAL_STORE_DIR) : [];
  const others = files.flatMap((f) => f.match(/^local-store-(.+)\.json$/)?.[1] ?? []);
  return [FIRST_JOURNAL_ID, ...others];
}

function getSupabaseClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en producción");
    }
    return null;
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

type JournalTable =
  | "app_settings"
  | "article_feedback"
  | "article_likes"
  | "article_saves"
  | "edition_logs"
  | "editions"
  | "newsletter_inbox"
  | "newsletter_sources"
  | "repo_checkpoints"
  | "topic_preferences"
  | "tracked_repos"
  | "user_feedback_log"
  | "youtube_channels"
  | "youtube_seen_videos";

type Row = Record<string, unknown>;

/**
 * A table as one journal sees it: reads, updates and deletes are filtered by the journal, and new rows carry it.
 * The service key bypasses RLS, so this filter is what keeps journals apart. `articles` has no
 * journal_id: reach it through the journal's editions.
 */
function journalTable(sb: SupabaseClient, journalId: string, table: JournalTable) {
  const own = (rows: Row | Row[]) =>
    Array.isArray(rows) ? rows.map((r) => ({ ...r, journal_id: journalId })) : [{ ...rows, journal_id: journalId }];
  return {
    select: <Q extends string = "*">(columns?: Q, options?: { count?: "exact"; head?: boolean }) =>
      sb.from(table).select(columns, options).eq("journal_id", journalId),
    insert: (rows: Row | Row[]) => sb.from(table).insert(own(rows)),
    upsert: (rows: Row | Row[], options: { onConflict: `journal_id,${string}`; ignoreDuplicates?: boolean }) =>
      sb.from(table).upsert(own(rows), options),
    update: (values: Row) => sb.from(table).update(values).eq("journal_id", journalId),
    delete: () => sb.from(table).delete().eq("journal_id", journalId),
  };
}

function readLocalStore(journalId: string): LocalStore {
  const file = localStorePath(journalId);
  try {
    if (fs.existsSync(file)) {
      const raw = fs.readFileSync(file, "utf-8");
      const parsed = JSON.parse(raw) as Partial<LocalStore>;
      return {
        editions: parsed.editions ?? [],
        articles: parsed.articles ?? [],
        topicPreferences: parsed.topicPreferences?.length
          ? parsed.topicPreferences
          : getDefaultTopicPreferences(),
        repoCheckpoints: parsed.repoCheckpoints ?? [],
        trackedRepos: parsed.trackedRepos,
        feedbackLog: parsed.feedbackLog ?? [],
        articleFeedback: parsed.articleFeedback ?? [],
        articleLikes: parsed.articleLikes ?? [],
        articleSaves: parsed.articleSaves ?? [],
        editionLogs: parsed.editionLogs ?? [],
        youtubeChannels: parsed.youtubeChannels ?? [],
        youtubeSeenVideos: parsed.youtubeSeenVideos ?? [],
        newsletterSources: parsed.newsletterSources ?? [...DEFAULT_NEWSLETTER_SOURCES],
        newsletterInbox: parsed.newsletterInbox ?? [],
        newsletterSlot: parsed.newsletterSlot === "evening" ? "evening" : "morning",
        customCounters: parsed.customCounters ?? [],
        hiddenCounters: parsed.hiddenCounters ?? [],
        experiments: parsed.experiments ?? {},
        authAttempts: parsed.authAttempts ?? {},
        journals: parsed.journals,
      };
    }
  } catch {
    // Fall back to fresh store
  }
  return {
    editions: [],
    articles: [],
    topicPreferences: getDefaultTopicPreferences(),
    repoCheckpoints: [],
    feedbackLog: [],
    articleFeedback: [],
    articleLikes: [],
    articleSaves: [],
    editionLogs: [],
    youtubeChannels: [],
    youtubeSeenVideos: [],
    newsletterSources: [...DEFAULT_NEWSLETTER_SOURCES],
    newsletterInbox: [],
    newsletterSlot: "morning",
    customCounters: [],
    hiddenCounters: [],
    experiments: {},
    authAttempts: {},
  };
}

function writeLocalStore(journalId: string, store: LocalStore): void {
  fs.mkdirSync(LOCAL_STORE_DIR, { recursive: true });
  fs.writeFileSync(localStorePath(journalId), JSON.stringify(store, null, 2), "utf-8");
}

export function mapEditionRow(row: Record<string, unknown>): Edition {
  return {
    id: String(row.id),
    slot: row.slot as Edition["slot"],
    editionDate: String(row.edition_date),
    title: String(row.title),
    summary: String(row.summary ?? ""),
    createdAt: String(row.created_at),
  };
}

export function mapArticleRow(row: Record<string, unknown>): Article {
  return {
    id: String(row.id),
    editionId: String(row.edition_id),
    sectionSlug: String(row.section_slug),
    sectionName: String(row.section_name),
    title: String(row.title),
    subtitle: String(row.subtitle),
    bodyMarkdown: String(row.body_markdown),
    wordCount: Number(row.word_count ?? 0),
    verificationStatus: row.verification_status as Article["verificationStatus"],
    verificationNote: String(row.verification_note ?? ""),
    coverImageUrl: String(row.cover_image_url ?? ""),
    inlineImages: Array.isArray(row.inline_images) ? row.inline_images : [],
    youtubeVideos: Array.isArray(row.youtube_videos) ? row.youtube_videos : [],
    sourceLinks: Array.isArray(row.source_links) ? row.source_links : [],
    repoKey: row.repo_key ? String(row.repo_key) : null,
    importance: Number(row.importance ?? 5),
    publishedAt: String(row.published_at),
  };
}

function mapTopicRow(row: Record<string, unknown>): TopicPreference {
  return {
    id: String(row.id),
    label: String(row.label),
    sectionSlug: String(row.section_slug),
    status: row.status as TopicPreference["status"],
    priority: row.priority as TopicPreference["priority"],
    note: String(row.note ?? ""),
    updatedAt: String(row.updated_at),
  };
}

function mapCheckpointRow(row: Record<string, unknown>): RepoCheckpoint {
  return {
    repoKey: String(row.repo_key),
    platform: row.platform as RepoCheckpoint["platform"],
    owner: String(row.owner),
    repo: String(row.repo),
    baseUrl: String(row.base_url),
    lastReleaseTag: row.last_release_tag ? String(row.last_release_tag) : null,
    lastCommitSha: row.last_commit_sha ? String(row.last_commit_sha) : null,
    lastCommitTitle: row.last_commit_title ? String(row.last_commit_title) : null,
    lastCheckedAt: String(row.last_checked_at),
  };
}

export async function listEditions(journalId: string, limit = 14): Promise<Edition[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    return [...store.editions]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
  const { data, error } = await journalTable(sb, journalId, "editions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Supabase listEditions error: ${error.message}`);
  return (data ?? []).map(mapEditionRow);
}

export async function listRecentSourceUrls(journalId: string, editionLimit: number): Promise<string[]> {
  const editions = await listEditions(journalId, editionLimit);
  if (!editions.length) return [];
  const ids = new Set(editions.map((e) => e.id));

  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore(journalId)
      .articles.filter((a) => ids.has(a.editionId))
      .flatMap((a) => a.sourceLinks.map((l) => l.url));
  }

  const { data, error } = await sb.from("articles")
    .select("source_links")
    .in("edition_id", [...ids]);
  if (error) throw new Error(`Supabase listRecentSourceUrls error: ${error.message}`);
  return (data ?? []).flatMap((row) =>
    Array.isArray(row.source_links) ? row.source_links.map((l: { url: string }) => l.url) : []
  );
}

export async function getEditionWithArticles(journalId: string, editionId?: string): Promise<{
  edition: Edition | null;
  articles: Article[];
}> {
  const editions = await listEditions(journalId, 14);
  if (!editions.length) return { edition: null, articles: [] };
  const target = editionId
    ? editions.find((e) => e.id === editionId) ?? editions[0]
    : editions[0];

  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    const articles = store.articles
      .filter((a) => a.editionId === target.id)
      .sort((a, b) => b.importance - a.importance);
    return { edition: target, articles };
  }

  const { data, error } = await sb.from("articles")
    .select("*")
    .eq("edition_id", target.id)
    .order("importance", { ascending: false });
  if (error) throw new Error(`Supabase getEditionWithArticles error: ${error.message}`);
  return { edition: target, articles: (data ?? []).map(mapArticleRow) };
}

export async function saveEditionWithArticles(
  journalId: string,
  editionInput: Omit<Edition, "id" | "createdAt">,
  articlesInput: Array<Omit<Article, "id" | "editionId" | "publishedAt">>
): Promise<{ edition: Edition; articles: Article[] }> {
  if (!articlesInput.length) throw new Error("saveEditionWithArticles: refusing to save an edition without articles");
  const now = new Date().toISOString();
  const sb = getSupabaseClient();

  if (!sb) {
    const store = readLocalStore(journalId);
    if (
      isScheduledSlot(editionInput.slot) &&
      store.editions.some(
        (e) => e.slot === editionInput.slot && e.editionDate === editionInput.editionDate
      )
    ) {
      throw new EditionSlotTakenError(editionInput.slot, editionInput.editionDate);
    }
    const edition: Edition = {
      ...editionInput,
      id: crypto.randomUUID(),
      createdAt: now,
    };
    const articles: Article[] = articlesInput.map((a) => ({
      ...a,
      id: crypto.randomUUID(),
      editionId: edition.id,
      publishedAt: now,
    }));
    store.editions.unshift(edition);
    store.editions = store.editions.slice(0, 30);
    const keepEditionIds = new Set(store.editions.map((e) => e.id));
    store.articles = [
      ...articles,
      ...store.articles.filter((a) => keepEditionIds.has(a.editionId)),
    ];
    writeLocalStore(journalId, store);
    return { edition, articles };
  }

  const { data: edRow, error: edError } = await journalTable(sb, journalId, "editions")
    .insert({
      slot: editionInput.slot,
      edition_date: editionInput.editionDate,
      title: editionInput.title,
      summary: editionInput.summary,
    })
    .select("*")
    .single();
  if (edError?.code === "23505") {
    throw new EditionSlotTakenError(editionInput.slot, editionInput.editionDate);
  }
  if (edError || !edRow) {
    throw new Error(`Supabase saveEdition error: ${edError?.message}`);
  }

  const edition = mapEditionRow(edRow);

  const rowsToInsert = articlesInput.map((a) => ({
    edition_id: edition.id,
    section_slug: a.sectionSlug,
    section_name: a.sectionName,
    title: a.title,
    subtitle: a.subtitle,
    body_markdown: a.bodyMarkdown,
    word_count: a.wordCount,
    verification_status: a.verificationStatus,
    verification_note: a.verificationNote,
    cover_image_url: a.coverImageUrl,
    inline_images: a.inlineImages,
    youtube_videos: a.youtubeVideos,
    source_links: a.sourceLinks,
    repo_key: a.repoKey ?? null,
    importance: a.importance,
  }));

  const { data: artRows, error: artError } = await sb.from("articles")
    .insert(rowsToInsert)
    .select("*");
  if (artError) {
    // Deleting by the id we just inserted can't remove an edition another process saved.
    const { error: rollbackError } = await journalTable(sb, journalId, "editions").delete().eq("id", edition.id);
    const rollbackNote = rollbackError
      ? ` (no se pudo borrar la edición vacía ${edition.id}: ${rollbackError.message})`
      : "";
    throw new Error(`Supabase saveArticles error: ${artError.message}${rollbackNote}`);
  }
  return { edition, articles: (artRows ?? []).map(mapArticleRow) };
}

export async function getTopicPreferences(journalId: string): Promise<TopicPreference[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    if (!store.topicPreferences.length) {
      store.topicPreferences = getDefaultTopicPreferences();
      writeLocalStore(journalId, store);
    }
    return store.topicPreferences;
  }

  const { data, error } = await journalTable(sb, journalId, "topic_preferences")
    .select("*")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Supabase getTopicPreferences error: ${error.message}`);

  if (!data || data.length === 0) {
    const defaults = getDefaultTopicPreferences();
    const { data: seeded, error: seedErr } = await journalTable(sb, journalId, "topic_preferences")
      .insert(
        defaults.map((d) => ({
          label: d.label,
          section_slug: d.sectionSlug,
          status: d.status,
          priority: d.priority,
          note: d.note,
        }))
      )
      .select("*");
    if (seedErr) throw new Error(`Supabase seed topics error: ${seedErr.message}`);
    return (seeded ?? []).map(mapTopicRow);
  }
  return data.map(mapTopicRow);
}

export async function upsertTopicPreference(
  journalId: string,
  input: Omit<TopicPreference, "id" | "updatedAt">
): Promise<TopicPreference> {
  const now = new Date().toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    const existingIdx = store.topicPreferences.findIndex(
      (t) => t.label.toLowerCase() === input.label.toLowerCase()
    );
    const record: TopicPreference = {
      id: existingIdx >= 0 ? store.topicPreferences[existingIdx].id : crypto.randomUUID(),
      ...input,
      updatedAt: now,
    };
    if (existingIdx >= 0) {
      store.topicPreferences[existingIdx] = record;
    } else {
      store.topicPreferences.unshift(record);
    }
    writeLocalStore(journalId, store);
    return record;
  }

  const { data, error } = await journalTable(sb, journalId, "topic_preferences")
    .upsert(
      {
        label: input.label,
        section_slug: input.sectionSlug,
        status: input.status,
        priority: input.priority,
        note: input.note,
        updated_at: now,
      },
      { onConflict: "journal_id,label" }
    )
    .select("*")
    .single();
  if (error || !data) throw new Error(`Supabase upsertTopic error: ${error?.message}`);
  return mapTopicRow(data);
}

export async function toggleTopicStatus(journalId: string, id: string, status: "active" | "muted"): Promise<void> {
  const now = new Date().toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    const found = store.topicPreferences.find((t) => t.id === id);
    if (found) {
      found.status = status;
      found.updatedAt = now;
      writeLocalStore(journalId, store);
    }
    return;
  }
  const { error } = await journalTable(sb, journalId, "topic_preferences")
    .update({ status, updated_at: now })
    .eq("id", id);
  if (error) throw new Error(`Supabase toggleTopic error: ${error.message}`);
}

export async function deleteTopicPreference(journalId: string, id: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    store.topicPreferences = store.topicPreferences.filter((t) => t.id !== id);
    writeLocalStore(journalId, store);
    return;
  }
  const { error } = await journalTable(sb, journalId, "topic_preferences").delete().eq("id", id);
  if (error) throw new Error(`Supabase deleteTopic error: ${error.message}`);
}

function mapTrackedRepoRow(row: Record<string, unknown>): TrackedRepoConfig {
  return {
    repoKey: String(row.repo_key),
    platform: row.platform === "forgejo" ? "forgejo" : "github",
    owner: String(row.owner),
    repo: String(row.repo),
    baseUrl: String(row.base_url),
    htmlUrl: String(row.html_url),
    description: String(row.description ?? ""),
    badgeUrl: row.badge_url ? String(row.badge_url) : undefined,
  };
}

export async function getTrackedRepos(journalId: string): Promise<TrackedRepoConfig[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore(journalId).trackedRepos ?? DEFAULT_TRACKED_REPOS;
  }
  const { data, error } = await journalTable(sb, journalId, "tracked_repos")
    .select("*")
    .order("created_at", { ascending: true })
    .order("repo_key", { ascending: true });
  if (error) throw new Error(`Supabase getTrackedRepos error: ${error.message}`);
  return (data ?? []).map(mapTrackedRepoRow);
}

/** Returns false when the repo was already tracked. */
export async function addTrackedRepo(journalId: string, config: TrackedRepoConfig): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    const current = store.trackedRepos ?? DEFAULT_TRACKED_REPOS;
    if (current.some((r) => r.repoKey.toLowerCase() === config.repoKey.toLowerCase())) return false;
    store.trackedRepos = [...current, config];
    writeLocalStore(journalId, store);
    return true;
  }
  const { data, error } = await journalTable(sb, journalId, "tracked_repos")
    .upsert(
      {
        repo_key: config.repoKey,
        platform: config.platform,
        owner: config.owner,
        repo: config.repo,
        base_url: config.baseUrl,
        html_url: config.htmlUrl,
        description: config.description,
        badge_url: config.badgeUrl ?? null,
      },
      { onConflict: "journal_id,repo_key", ignoreDuplicates: true }
    )
    .select("repo_key");
  if (error) throw new Error(`Supabase addTrackedRepo error: ${error.message}`);
  return (data ?? []).length > 0;
}

export async function removeTrackedRepo(journalId: string, repoKey: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    store.trackedRepos = (store.trackedRepos ?? DEFAULT_TRACKED_REPOS).filter(
      (r) => r.repoKey !== repoKey
    );
    writeLocalStore(journalId, store);
    return;
  }
  const { error } = await journalTable(sb, journalId, "tracked_repos").delete().eq("repo_key", repoKey);
  if (error) throw new Error(`Supabase removeTrackedRepo error: ${error.message}`);
}

export async function getRepoCheckpoints(journalId: string): Promise<RepoCheckpoint[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore(journalId).repoCheckpoints;
  }
  const { data, error } = await journalTable(sb, journalId, "repo_checkpoints").select("*");
  if (error) throw new Error(`Supabase getRepoCheckpoints error: ${error.message}`);
  return (data ?? []).map(mapCheckpointRow);
}

export async function saveRepoCheckpoint(journalId: string, cp: RepoCheckpoint): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    const idx = store.repoCheckpoints.findIndex((c) => c.repoKey === cp.repoKey);
    if (idx >= 0) store.repoCheckpoints[idx] = cp;
    else store.repoCheckpoints.push(cp);
    writeLocalStore(journalId, store);
    return;
  }
  const { error } = await journalTable(sb, journalId, "repo_checkpoints").upsert(
    {
      repo_key: cp.repoKey,
      platform: cp.platform,
      owner: cp.owner,
      repo: cp.repo,
      base_url: cp.baseUrl,
      last_release_tag: cp.lastReleaseTag,
      last_commit_sha: cp.lastCommitSha,
      last_commit_title: cp.lastCommitTitle,
      last_checked_at: cp.lastCheckedAt,
    },
    { onConflict: "journal_id,repo_key" }
  );
  if (error) throw new Error(`Supabase saveRepoCheckpoint error: ${error.message}`);
}

export async function addFeedbackLog(
  journalId: string,
  userMessage: string,
  appliedChanges: string[]
): Promise<UserFeedbackEntry> {
  const now = new Date().toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    const entry: UserFeedbackEntry = {
      id: crypto.randomUUID(),
      userMessage,
      appliedChanges,
      createdAt: now,
    };
    store.feedbackLog.unshift(entry);
    store.feedbackLog = store.feedbackLog.slice(0, 30);
    writeLocalStore(journalId, store);
    return entry;
  }
  const { data, error } = await journalTable(sb, journalId, "user_feedback_log")
    .insert({ user_message: userMessage, applied_changes: appliedChanges })
    .select("*")
    .single();
  if (error || !data) throw new Error(`addFeedbackLog: ${error?.message ?? "sin datos"}`);
  return {
    id: String(data.id),
    userMessage: String(data.user_message),
    appliedChanges: Array.isArray(data.applied_changes) ? data.applied_changes : [],
    createdAt: String(data.created_at),
  };
}

export async function listFeedbackLog(journalId: string, limit = 10): Promise<UserFeedbackEntry[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore(journalId)
      .feedbackLog.filter(
        (f) => !f.userMessage.startsWith("[SURVEY]") && !f.userMessage.startsWith("[EDITION_LOG]")
      )
      .slice(0, limit);
  }
  const { data, error } = await journalTable(sb, journalId, "user_feedback_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit * 4);
  if (error) throw new Error(`listFeedbackLog: ${error.message}`);
  return (data ?? [])
    .map((row) => ({
      id: String(row.id),
      userMessage: String(row.user_message),
      appliedChanges: Array.isArray(row.applied_changes) ? row.applied_changes : [],
      createdAt: String(row.created_at),
    }))
    .filter(
      (f) => !f.userMessage.startsWith("[SURVEY]") && !f.userMessage.startsWith("[EDITION_LOG]")
    )
    .slice(0, limit);
}

function mapArticleFeedbackRow(row: Record<string, unknown>): ArticleSurveyFeedback {
  return {
    id: String(row.id),
    articleId: String(row.article_id),
    sectionSlug: String(row.section_slug),
    sectionName: String(row.section_name ?? ""),
    articleTitle: String(row.article_title ?? ""),
    interestScore: Number(row.interest_score ?? 3),
    likedScore: Number(row.liked_score ?? 3),
    depthScore: Number(row.depth_score ?? 3),
    noveltyScore: Number(row.novelty_score ?? 3),
    comment: String(row.comment ?? ""),
    createdAt: String(row.created_at),
  };
}

export async function saveArticleFeedback(
  journalId: string,
  input: Omit<ArticleSurveyFeedback, "id" | "createdAt">
): Promise<ArticleSurveyFeedback> {
  const now = new Date().toISOString();
  const sb = getSupabaseClient();

  if (!sb) {
    const store = readLocalStore(journalId);
    const idx = store.articleFeedback.findIndex((f) => f.articleId === input.articleId);
    const entry: ArticleSurveyFeedback = {
      id: idx >= 0 ? store.articleFeedback[idx].id : crypto.randomUUID(),
      ...input,
      createdAt: now,
    };
    if (idx >= 0) store.articleFeedback[idx] = entry;
    else store.articleFeedback.unshift(entry);
    store.articleFeedback = store.articleFeedback.slice(0, 200);
    writeLocalStore(journalId, store);
    return entry;
  }

  const { data, error } = await journalTable(sb, journalId, "article_feedback")
    .upsert(
      {
        article_id: input.articleId,
        section_slug: input.sectionSlug,
        section_name: input.sectionName,
        article_title: input.articleTitle,
        interest_score: input.interestScore,
        liked_score: input.likedScore,
        depth_score: input.depthScore,
        novelty_score: input.noveltyScore,
        comment: input.comment,
        created_at: now,
      },
      { onConflict: "journal_id,article_id" }
    )
    .select("*")
    .single();

  if (error || !data) throw new Error(`saveArticleFeedback: ${error?.message ?? "sin datos"}`);
  return mapArticleFeedbackRow(data);
}

export async function listArticleFeedback(journalId: string, limit = 80): Promise<ArticleSurveyFeedback[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore(journalId).articleFeedback.slice(0, limit);
  }

  const { data, error } = await journalTable(sb, journalId, "article_feedback")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !Array.isArray(data)) throw new Error(`listArticleFeedback: ${error?.message ?? "sin datos"}`);
  return data.map(mapArticleFeedbackRow);
}

export async function getArticleFeedbackByArticleId(
  journalId: string,
  articleId: string
): Promise<ArticleSurveyFeedback | null> {
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore(journalId).articleFeedback.find((f) => f.articleId === articleId) ?? null;
  }
  const { data, error } = await journalTable(sb, journalId, "article_feedback")
    .select("*")
    .eq("article_id", articleId)
    .maybeSingle();
  if (error) throw new Error(`getArticleFeedbackByArticleId: ${error.message}`);
  return data ? mapArticleFeedbackRow(data) : null;
}

function mapEditionLogRow(row: Record<string, unknown>): EditionLogEntry {
  return {
    id: String(row.id),
    editionId: row.edition_id ? String(row.edition_id) : null,
    slot: row.slot as EditionLogEntry["slot"],
    source: (row.source ? String(row.source) : "web_manual") as EditionLogEntry["source"],
    status: row.status as EditionLogEntry["status"],
    startedAt: String(row.started_at),
    finishedAt: String(row.finished_at),
    durationMs: Number(row.duration_ms ?? 0),
    articlesCount: Number(row.articles_count ?? 0),
    repoUpdates: Number(row.repo_updates ?? 0),
    webArticles: Number(row.web_articles ?? 0),
    steps: Array.isArray(row.steps) ? row.steps.map(String) : [],
    errorMessage: row.error_message ? String(row.error_message) : null,
  };
}

export async function saveEditionLog(
  journalId: string,
  input: Omit<EditionLogEntry, "id">
): Promise<EditionLogEntry> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    const entry: EditionLogEntry = { id: crypto.randomUUID(), ...input };
    store.editionLogs.unshift(entry);
    store.editionLogs = store.editionLogs.slice(0, 60);
    writeLocalStore(journalId, store);
    return entry;
  }

  const { data, error } = await journalTable(sb, journalId, "edition_logs")
    .insert({
      edition_id: input.editionId,
      slot: input.slot,
      source: input.source,
      status: input.status,
      started_at: input.startedAt,
      finished_at: input.finishedAt,
      duration_ms: input.durationMs,
      articles_count: input.articlesCount,
      repo_updates: input.repoUpdates,
      web_articles: input.webArticles,
      steps: input.steps,
      error_message: input.errorMessage,
    })
    .select("*")
    .single();

  if (error || !data) throw new Error(`saveEditionLog: ${error?.message ?? "sin datos"}`);
  return mapEditionLogRow(data);
}

export async function listEditionLogs(journalId: string, limit = 30): Promise<EditionLogEntry[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore(journalId).editionLogs.slice(0, limit);
  }

  const { data, error } = await journalTable(sb, journalId, "edition_logs")
    .select("*")
    .order("finished_at", { ascending: false })
    .limit(limit);

  if (error || !Array.isArray(data)) throw new Error(`listEditionLogs: ${error?.message ?? "sin datos"}`);
  return data.map(mapEditionLogRow);
}

function mapJournalRow(row: Record<string, unknown>): Journal {
  return {
    id: String(row.id),
    name: String(row.name),
    sessionVersion: Number(row.session_version),
    isActive: row.is_active === true,
    passphrase: row.passphrase_hash
      ? { salt: String(row.passphrase_salt), hash: String(row.passphrase_hash), kdf: String(row.kdf) }
      : null,
  };
}

export async function listJournals(): Promise<Journal[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    const first = { id: FIRST_JOURNAL_ID, name: "El Diario Personal", sessionVersion: 1, isActive: true, passphrase: null };
    return readLocalStore(FIRST_JOURNAL_ID).journals ?? [first];
  }
  const { data, error } = await sb.from("journals").select("*").order("created_at");
  if (error) throw new Error(`listJournals: ${error.message}`);
  return data.map(mapJournalRow);
}

export async function getJournal(id: string): Promise<Journal | null> {
  const sb = getSupabaseClient();
  if (!sb) return (await listJournals()).find((j) => j.id === id) ?? null;
  const { data, error } = await sb.from("journals").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`getJournal: ${error.message}`);
  return data ? mapJournalRow(data) : null;
}

const AUTH_ATTEMPT_RETENTION_MS = 24 * 60 * 60 * 1000;

function bumpWindow(
  entry: AuthAttemptEntry | undefined,
  now: number,
  windowSeconds: number,
  delta: 1 | -1,
): AuthAttemptEntry {
  const expired = !entry || Date.parse(entry.windowStart) <= now - windowSeconds * 1000;
  const iso = new Date(now).toISOString();
  if (delta === -1) {
    return { windowStart: entry?.windowStart ?? iso, failures: Math.max((entry?.failures ?? 0) - 1, 0), updatedAt: iso };
  }
  return {
    windowStart: expired ? iso : entry.windowStart,
    failures: expired ? 1 : entry.failures + 1,
    updatedAt: iso,
  };
}

function retryAfter(entry: AuthAttemptEntry, now: number, windowSeconds: number): number {
  return Math.max(1, Math.ceil((Date.parse(entry.windowStart) + windowSeconds * 1000 - now) / 1000));
}

/** Counts a login attempt for the IP bucket and the global bucket. Throws when the store fails. */
export async function beginAuthAttempt(
  ipBucket: string,
  limits: AuthAttemptLimits,
): Promise<AuthAttemptResult> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(FIRST_JOURNAL_ID);
    const now = Date.now();
    for (const [bucket, entry] of Object.entries(store.authAttempts)) {
      if (Date.parse(entry.updatedAt) < now - AUTH_ATTEMPT_RETENTION_MS) delete store.authAttempts[bucket];
    }
    const ip = bumpWindow(store.authAttempts[ipBucket], now, limits.ipWindowSeconds, 1);
    store.authAttempts[ipBucket] = ip;
    let result: AuthAttemptResult = { allowed: true, retryAfterSeconds: 0 };
    if (ip.failures > limits.ipLimit) {
      result = { allowed: false, retryAfterSeconds: retryAfter(ip, now, limits.ipWindowSeconds) };
    } else {
      const global = bumpWindow(store.authAttempts.global, now, limits.globalWindowSeconds, 1);
      store.authAttempts.global = global;
      if (global.failures > limits.globalLimit) {
        store.authAttempts[ipBucket] = bumpWindow(ip, now, limits.ipWindowSeconds, -1);
        result = { allowed: false, retryAfterSeconds: retryAfter(global, now, limits.globalWindowSeconds) };
      }
    }
    writeLocalStore(FIRST_JOURNAL_ID, store);
    return result;
  }

  const { data, error } = await sb.rpc("auth_attempt_begin", {
    p_ip_bucket: ipBucket,
    p_ip_limit: limits.ipLimit,
    p_ip_window: `${limits.ipWindowSeconds} seconds`,
    p_global_limit: limits.globalLimit,
    p_global_window: `${limits.globalWindowSeconds} seconds`,
  });
  if (error) throw new Error(error.message);
  const row = (data as { allowed: boolean; retry_after_seconds: number }[] | null)?.[0];
  if (!row) throw new Error("auth_attempt_begin returned no rows");
  return { allowed: row.allowed, retryAfterSeconds: row.retry_after_seconds };
}

/** Gives back the attempt of a successful login. Never resets the counters to zero. */
export async function refundAuthAttempt(ipBucket: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(FIRST_JOURNAL_ID);
    const now = Date.now();
    for (const bucket of [ipBucket, "global"]) {
      if (store.authAttempts[bucket]) {
        store.authAttempts[bucket] = bumpWindow(store.authAttempts[bucket], now, 0, -1);
      }
    }
    writeLocalStore(FIRST_JOURNAL_ID, store);
    return;
  }
  const { error } = await sb.rpc("auth_attempt_refund", { p_ip_bucket: ipBucket });
  if (error) throw new Error(error.message);
}

const EDITION_LOG_RETENTION_DAYS = 30;
// Well past the 48 h video window, so a pruned video cannot be picked up again.
const SEEN_VIDEO_RETENTION_DAYS = 3;
const PRUNE_CHUNK_SIZE = 100;

function madridDateMinusDays(days: number): string {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - days)).toISOString().slice(0, 10);
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export interface PruneResult {
  cutoffDate: string;
  editions: Array<{ id: string; editionDate: string; slot: string }>;
  articlesDeleted: number;
  editionLogsDeleted: number;
  seenVideosDeleted: number;
  dryRun: boolean;
}

interface PrunableEdition {
  id: string;
  journalId: string;
  editionDate: string;
  slot: string;
  createdAt: string;
}

/**
 * Covers every journal. Deletes editions (and their articles) older than `keepDays` Madrid days, today included,
 * edition logs older than 30 days and processed videos older than 3 days. The `keepLatest` newest editions of each journal are never deleted.
 * Leaves article_feedback and every other table untouched.
 */
export async function pruneOldEditions({
  keepDays = 14,
  keepLatest = 14,
  dryRun = true,
}: { keepDays?: number; keepLatest?: number; dryRun?: boolean } = {}): Promise<PruneResult> {
  const cutoffDate = madridDateMinusDays(keepDays - 1);
  const logCutoff = new Date(
    Date.now() - EDITION_LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
  const videoCutoff = new Date(
    Date.now() - SEEN_VIDEO_RETENTION_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
  /** Editions before the cutoff that are not among the newest `keepLatest` of their journal. */
  const findDoomed = (all: PrunableEdition[]): PruneResult["editions"] => {
    const kept = new Map<string, number>();
    return [...all]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((e) => {
        const newer = kept.get(e.journalId) ?? 0;
        kept.set(e.journalId, newer + 1);
        return newer >= keepLatest && e.editionDate < cutoffDate;
      })
      .map(({ id, editionDate, slot }) => ({ id, editionDate, slot }));
  };
  const sb = getSupabaseClient();

  if (!sb) {
    const result: PruneResult = {
      cutoffDate, editions: [], articlesDeleted: 0, editionLogsDeleted: 0, seenVideosDeleted: 0, dryRun,
    };
    for (const journalId of localJournalIds()) {
      const store = readLocalStore(journalId);
      const doomed = findDoomed(store.editions.map((e) => ({ ...e, journalId })));
      const doomedIds = new Set(doomed.map((e) => e.id));
      result.editions.push(...doomed);
      result.articlesDeleted += store.articles.filter((a) => doomedIds.has(a.editionId)).length;
      result.editionLogsDeleted += store.editionLogs.filter((l) => l.finishedAt < logCutoff).length;
      result.seenVideosDeleted += store.youtubeSeenVideos.filter((v) => v.processedAt < videoCutoff).length;
      if (dryRun) continue;
      store.editions = store.editions.filter((e) => !doomedIds.has(e.id));
      store.articles = store.articles.filter((a) => !doomedIds.has(a.editionId));
      store.editionLogs = store.editionLogs
        .filter((l) => l.finishedAt >= logCutoff)
        .map((l) => (l.editionId && doomedIds.has(l.editionId) ? { ...l, editionId: null } : l));
      store.youtubeSeenVideos = store.youtubeSeenVideos.filter((v) => v.processedAt >= videoCutoff);
      store.newsletterInbox = store.newsletterInbox.filter((m) => m.receivedAt >= videoCutoff);
      writeLocalStore(journalId, store);
    }
    return result;
  }

  const rows = await readAllRows("pruneOldEditions", (from, to) =>
    sb.from("editions").select("id, journal_id, edition_date, slot, created_at").order("id").range(from, to)
  );
  const editions = findDoomed(
    rows.map((r) => ({
      id: String(r.id),
      journalId: String(r.journal_id),
      editionDate: String(r.edition_date),
      slot: String(r.slot),
      createdAt: String(r.created_at),
    }))
  );

  let articlesDeleted = 0;
  for (const ids of chunk(
    editions.map((e) => e.id),
    PRUNE_CHUNK_SIZE
  )) {
    if (dryRun) {
      const { count, error } = await sb
        .from("articles")
        .select("id", { count: "exact", head: true })
        .in("edition_id", ids);
      if (error) throw new Error(`Supabase pruneOldEditions error: ${error.message}`);
      articlesDeleted += count ?? 0;
      continue;
    }
    const { error: logError } = await sb
      .from("edition_logs")
      .update({ edition_id: null })
      .in("edition_id", ids);
    if (logError) throw new Error(`Supabase pruneOldEditions error: ${logError.message}`);
    const { count, error: articleError } = await sb
      .from("articles")
      .delete({ count: "exact" })
      .in("edition_id", ids);
    if (articleError) throw new Error(`Supabase pruneOldEditions error: ${articleError.message}`);
    articlesDeleted += count ?? 0;
    const { error: editionError } = await sb.from("editions").delete().in("id", ids);
    if (editionError) throw new Error(`Supabase pruneOldEditions error: ${editionError.message}`);
  }

  let editionLogsDeleted = 0;
  if (dryRun) {
    const { count, error } = await sb
      .from("edition_logs")
      .select("id", { count: "exact", head: true })
      .lt("finished_at", logCutoff);
    if (error) throw new Error(`Supabase pruneOldEditions error: ${error.message}`);
    editionLogsDeleted = count ?? 0;
  } else {
    const { count, error } = await sb
      .from("edition_logs")
      .delete({ count: "exact" })
      .lt("finished_at", logCutoff);
    if (error) throw new Error(`Supabase pruneOldEditions error: ${error.message}`);
    editionLogsDeleted = count ?? 0;
  }

  const videos = dryRun
    ? await sb.from("youtube_seen_videos").select("video_id", { count: "exact", head: true }).lt("processed_at", videoCutoff)
    : await sb.from("youtube_seen_videos").delete({ count: "exact" }).lt("processed_at", videoCutoff);
  if (videos.error) throw new Error(`Supabase pruneOldEditions error: ${videos.error.message}`);

  const inbox = dryRun
    ? await sb.from("newsletter_inbox").select("id", { count: "exact", head: true }).lt("received_at", videoCutoff)
    : await sb.from("newsletter_inbox").delete({ count: "exact" }).lt("received_at", videoCutoff);
  if (inbox.error) throw new Error(`Supabase pruneOldEditions error: ${inbox.error.message}`);

  return { cutoffDate, editions, articlesDeleted, editionLogsDeleted, seenVideosDeleted: videos.count ?? 0, dryRun };
}

export async function listYouTubeChannels(journalId: string): Promise<YouTubeChannel[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return [...readLocalStore(journalId).youtubeChannels].sort((a, b) => a.name.localeCompare(b.name, "es"));
  }
  const { data, error } = await journalTable(sb, journalId, "youtube_channels").select("*");
  if (error || !Array.isArray(data)) throw new Error(`listYouTubeChannels: ${error?.message ?? "sin datos"}`);
  return data
    .map((row) => ({
      channelId: String(row.channel_id),
      name: String(row.name),
      avatarUrl: String(row.avatar_url ?? ""),
      status: row.status as YouTubeChannel["status"],
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** Returns false when the channel is already followed. */
export async function addYouTubeChannel(journalId: string, channel: Omit<YouTubeChannel, "status">): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    if (store.youtubeChannels.some((c) => c.channelId === channel.channelId)) return false;
    store.youtubeChannels.push({ ...channel, status: "active" });
    writeLocalStore(journalId, store);
    return true;
  }
  const { error } = await journalTable(sb, journalId, "youtube_channels").insert({ channel_id: channel.channelId, name: channel.name, avatar_url: channel.avatarUrl });
  if (error?.code === "23505") return false;
  if (error) throw new Error(`addYouTubeChannel: ${error.message}`);
  return true;
}

export async function setYouTubeChannelStatus(journalId: string, channelId: string, status: YouTubeChannel["status"]): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    store.youtubeChannels = store.youtubeChannels.map((c) => (c.channelId === channelId ? { ...c, status } : c));
    writeLocalStore(journalId, store);
    return;
  }
  const { error } = await journalTable(sb, journalId, "youtube_channels").update({ status }).eq("channel_id", channelId);
  if (error) throw new Error(`setYouTubeChannelStatus: ${error.message}`);
}

export async function removeYouTubeChannel(journalId: string, channelId: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    store.youtubeChannels = store.youtubeChannels.filter((c) => c.channelId !== channelId);
    writeLocalStore(journalId, store);
    return;
  }
  const { error } = await journalTable(sb, journalId, "youtube_channels").delete().eq("channel_id", channelId);
  if (error) throw new Error(`removeYouTubeChannel: ${error.message}`);
}

export async function listSeenVideoIds(journalId: string, videoIds: string[]): Promise<Set<string>> {
  const sb = getSupabaseClient();
  if (!sb) return new Set(readLocalStore(journalId).youtubeSeenVideos.map((v) => v.videoId));
  const seen = new Set<string>();
  for (const ids of chunk(videoIds, PRUNE_CHUNK_SIZE)) {
    const { data, error } = await journalTable(sb, journalId, "youtube_seen_videos").select("video_id").in("video_id", ids);
    if (error || !Array.isArray(data)) throw new Error(`listSeenVideoIds: ${error?.message ?? "sin datos"}`);
    for (const row of data) seen.add(String(row.video_id));
  }
  return seen;
}

/** Over every journal, because the daily video quota belongs to the Gemini project. */
export async function sumSeenVideoSeconds(since: Date): Promise<number> {
  const cutoff = since.toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    return localJournalIds()
      .flatMap((id) => readLocalStore(id).youtubeSeenVideos)
      .filter((v) => v.processedAt >= cutoff)
      .reduce((sum, v) => sum + v.secondsProcessed, 0);
  }
  const { data, error } = await sb
    .from("youtube_seen_videos")
    .select("seconds_processed")
    .gte("processed_at", cutoff);
  if (error || !Array.isArray(data)) throw new Error(`sumSeenVideoSeconds: ${error?.message ?? "sin datos"}`);
  return data.reduce((sum, row) => sum + Number(row.seconds_processed), 0);
}

export async function saveSeenVideos(journalId: string, videos: SeenVideo[]): Promise<void> {
  if (!videos.length) return;
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    const processedAt = new Date().toISOString();
    const known = new Set(store.youtubeSeenVideos.map((v) => v.videoId));
    store.youtubeSeenVideos.push(...videos.filter((v) => !known.has(v.videoId)).map((v) => ({ ...v, processedAt })));
    writeLocalStore(journalId, store);
    return;
  }
  const { error } = await journalTable(sb, journalId, "youtube_seen_videos").upsert(
    videos.map((v) => ({
      video_id: v.videoId,
      channel_id: v.channelId,
      outcome: v.outcome,
      seconds_processed: v.secondsProcessed,
    })),
    { onConflict: "journal_id,video_id", ignoreDuplicates: true }
  );
  if (error) throw new Error(`saveSeenVideos: ${error.message}`);
}

/** Over every journal: `prune-editions.ts` checks with it that no rating was lost. */
export async function countArticleFeedback(): Promise<number> {
  const sb = getSupabaseClient();
  if (!sb) return localJournalIds().reduce((sum, id) => sum + readLocalStore(id).articleFeedback.length, 0);
  const { count, error } = await sb
    .from("article_feedback")
    .select("article_id", { count: "exact", head: true });
  if (error) throw new Error(`Supabase countArticleFeedback error: ${error.message}`);
  return count ?? 0;
}

function slugifyNewsletterId(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || `nl-${crypto.randomBytes(4).toString("hex")}`;
}

export async function listNewsletterSources(journalId: string): Promise<NewsletterSource[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return [...readLocalStore(journalId).newsletterSources].sort((a, b) => a.name.localeCompare(b.name, "es"));
  }
  const { data, error } = await journalTable(sb, journalId, "newsletter_sources").select("*");
  if (error || !Array.isArray(data)) throw new Error(`listNewsletterSources: ${error?.message ?? "sin datos"}`);
  return data
    .map((row) => ({
      id: String(row.id),
      name: String(row.name),
      senderHint: String(row.sender_hint ?? ""),
      status: row.status as NewsletterSource["status"],
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** Returns false when a source with the same slug/id already exists. */
export async function addNewsletterSource(journalId: string, input: { name: string; senderHint?: string }): Promise<boolean> {
  const name = input.name.trim();
  const senderHint = (input.senderHint ?? "").trim();
  const id = slugifyNewsletterId(name);
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    if (store.newsletterSources.some((s) => s.id === id)) return false;
    store.newsletterSources.push({ id, name, senderHint, status: "active" });
    writeLocalStore(journalId, store);
    return true;
  }
  const { error } = await journalTable(sb, journalId, "newsletter_sources").insert({ id, name, sender_hint: senderHint });
  if (error?.code === "23505") return false;
  if (error) throw new Error(`addNewsletterSource: ${error.message}`);
  return true;
}

export async function setNewsletterSourceStatus(journalId: string, id: string, status: NewsletterSource["status"]): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    store.newsletterSources = store.newsletterSources.map((s) => (s.id === id ? { ...s, status } : s));
    writeLocalStore(journalId, store);
    return;
  }
  const { error } = await journalTable(sb, journalId, "newsletter_sources").update({ status }).eq("id", id);
  if (error) throw new Error(`setNewsletterSourceStatus: ${error.message}`);
}

export async function removeNewsletterSource(journalId: string, id: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    store.newsletterSources = store.newsletterSources.filter((s) => s.id !== id);
    writeLocalStore(journalId, store);
    return;
  }
  const { error } = await journalTable(sb, journalId, "newsletter_sources").delete().eq("id", id);
  if (error) throw new Error(`removeNewsletterSource: ${error.message}`);
}

export async function getNewsletterSlot(journalId: string): Promise<NewsletterPublishSlot> {
  const sb = getSupabaseClient();
  if (!sb) return readLocalStore(journalId).newsletterSlot;
  const { data, error } = await journalTable(sb, journalId, "app_settings")
    .select("value")
    .eq("key", "newsletter_slot")
    .maybeSingle();
  if (error) throw new Error(`getNewsletterSlot: ${error.message}`);
  return data?.value === "evening" ? "evening" : "morning";
}

export async function setNewsletterSlot(journalId: string, slot: NewsletterPublishSlot): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    store.newsletterSlot = slot;
    writeLocalStore(journalId, store);
    return;
  }
  const { error } = await journalTable(sb, journalId, "app_settings").upsert({ key: "newsletter_slot", value: slot, updated_at: new Date().toISOString() }, { onConflict: "journal_id,key" });
  if (error) throw new Error(`setNewsletterSlot: ${error.message}`);
}

/** The reader's changes to the header counters. Each list is one JSON value in `app_settings`. */
export interface CounterSettings {
  custom: CustomCounter[];
  /** Ids of the built-in counters the reader removed. */
  hidden: string[];
}

export async function getCounterSettings(journalId: string): Promise<CounterSettings> {
  const sb = getSupabaseClient();
  if (!sb) {
    const { customCounters, hiddenCounters } = readLocalStore(journalId);
    return { custom: customCounters, hidden: hiddenCounters };
  }
  const { data, error } = await journalTable(sb, journalId, "app_settings")
    .select("key, value")
    .in("key", ["custom_counters", "hidden_counters"]);
  if (error) throw new Error(`getCounterSettings: ${error.message}`);
  const read = (key: string) => JSON.parse(data.find((row) => row.key === key)?.value ?? "[]");
  return { custom: read("custom_counters"), hidden: read("hidden_counters") };
}

async function saveCounterSetting(journalId: string, key: "custom_counters" | "hidden_counters", value: unknown[]): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error("saveCounterSetting: Supabase is not configured");
  const { error } = await journalTable(sb, journalId, "app_settings").upsert({ key, value: JSON.stringify(value), updated_at: new Date().toISOString() }, { onConflict: "journal_id,key" });
  if (error) throw new Error(`saveCounterSetting: ${error.message}`);
}

export async function saveCustomCounters(journalId: string, counters: CustomCounter[]): Promise<void> {
  if (getSupabaseClient()) return saveCounterSetting(journalId, "custom_counters", counters);
  const store = readLocalStore(journalId);
  store.customCounters = counters;
  writeLocalStore(journalId, store);
}

export async function saveHiddenCounters(journalId: string, ids: string[]): Promise<void> {
  if (getSupabaseClient()) return saveCounterSetting(journalId, "hidden_counters", ids);
  const store = readLocalStore(journalId);
  store.hiddenCounters = ids;
  writeLocalStore(journalId, store);
}

/** JSON values of the experiments, one `app_settings` row each. */
async function readExperimentValue(journalId: string, key: string): Promise<unknown> {
  const sb = getSupabaseClient();
  if (!sb) return readLocalStore(journalId).experiments[key] ?? null;
  const { data, error } = await journalTable(sb, journalId, "app_settings").select("value").eq("key", key).maybeSingle();
  if (error) throw new Error(`readExperimentValue(${key}): ${error.message}`);
  return data ? JSON.parse(data.value) : null;
}

async function writeExperimentValue(journalId: string, key: string, value: unknown): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    store.experiments[key] = value;
    writeLocalStore(journalId, store);
    return;
  }
  const { error } = await journalTable(sb, journalId, "app_settings").upsert(
    { key, value: JSON.stringify(value), updated_at: new Date().toISOString() },
    { onConflict: "journal_id,key" }
  );
  if (error) throw new Error(`writeExperimentValue(${key}): ${error.message}`);
}

export async function getEnabledExperiments(journalId: string): Promise<string[]> {
  return ((await readExperimentValue(journalId, "experiments")) as string[] | null) ?? [];
}

export async function saveEnabledExperiments(journalId: string, ids: string[]): Promise<void> {
  await writeExperimentValue(journalId, "experiments", ids);
}

/** The state an experiment saved, or null the first time. */
export async function getExperimentState(journalId: string, id: string): Promise<unknown> {
  return readExperimentValue(journalId, `experiment:${id}`);
}

export async function saveExperimentState(journalId: string, id: string, value: unknown): Promise<void> {
  await writeExperimentValue(journalId, `experiment:${id}`, value);
}

/** Returns false if an email with the same dedupeKey was already stored. */
export async function enqueueNewsletterEmail(journalId: string, input: {
  dedupeKey: string;
  senderEmail: string;
  senderName: string;
  subject: string;
  bodyText: string;
  webUrl: string;
  receivedAt?: string;
}): Promise<boolean> {
  const receivedAt = input.receivedAt ?? new Date().toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore(journalId);
    if (store.newsletterInbox.some((m) => m.dedupeKey === input.dedupeKey)) return false;
    store.newsletterInbox.push({
      id: crypto.randomUUID(),
      dedupeKey: input.dedupeKey,
      senderEmail: input.senderEmail,
      senderName: input.senderName,
      subject: input.subject,
      bodyText: input.bodyText,
      webUrl: input.webUrl,
      receivedAt,
      processedAt: null,
      outcome: null,
    });
    writeLocalStore(journalId, store);
    return true;
  }
  const { error } = await journalTable(sb, journalId, "newsletter_inbox").insert({
    dedupe_key: input.dedupeKey,
    sender_email: input.senderEmail,
    sender_name: input.senderName,
    subject: input.subject,
    body_text: input.bodyText,
    web_url: input.webUrl,
    received_at: receivedAt,
  });
  if (error?.code === "23505") return false;
  if (error) throw new Error(`enqueueNewsletterEmail: ${error.message}`);
  return true;
}

function mapNewsletterEmailRow(row: Record<string, unknown>): NewsletterEmail {
  return {
    id: String(row.id),
    dedupeKey: String(row.dedupe_key),
    senderEmail: String(row.sender_email ?? ""),
    senderName: String(row.sender_name ?? ""),
    subject: String(row.subject ?? ""),
    bodyText: String(row.body_text ?? ""),
    webUrl: String(row.web_url ?? ""),
    receivedAt: String(row.received_at),
    processedAt: row.processed_at ? String(row.processed_at) : null,
    outcome: (row.outcome as NewsletterEmail["outcome"]) ?? null,
  };
}

export async function listPendingNewsletterEmails(journalId: string, sinceHours = 72): Promise<NewsletterEmail[]> {
  const cutoff = new Date(Date.now() - sinceHours * 60 * 60 * 1000).toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore(journalId)
      .newsletterInbox.filter((m) => m.processedAt === null && m.receivedAt >= cutoff)
      .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
  }
  const { data, error } = await journalTable(sb, journalId, "newsletter_inbox")
    .select("*")
    .is("processed_at", null)
    .gte("received_at", cutoff)
    .order("received_at", { ascending: true });
  if (error || !Array.isArray(data)) throw new Error(`listPendingNewsletterEmails: ${error?.message ?? "sin datos"}`);
  return data.map((r) => mapNewsletterEmailRow(r as Record<string, unknown>));
}

export async function listRecentNewsletterEmails(journalId: string, limit = 10): Promise<NewsletterEmail[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return [...readLocalStore(journalId).newsletterInbox]
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
      .slice(0, limit);
  }
  const { data, error } = await journalTable(sb, journalId, "newsletter_inbox")
    .select("*")
    .order("received_at", { ascending: false })
    .limit(limit);
  if (error || !Array.isArray(data)) throw new Error(`listRecentNewsletterEmails: ${error?.message ?? "sin datos"}`);
  return data.map((r) => mapNewsletterEmailRow(r as Record<string, unknown>));
}

export async function markNewsletterEmailsProcessed(
  journalId: string,
  updates: Array<{ id: string; outcome: "article" | "skipped" }>
): Promise<void> {
  if (!updates.length) return;
  const processedAt = new Date().toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    const map = new Map(updates.map((u) => [u.id, u.outcome]));
    const store = readLocalStore(journalId);
    store.newsletterInbox = store.newsletterInbox.map((m) =>
      map.has(m.id) ? { ...m, processedAt, outcome: map.get(m.id)! } : m
    );
    writeLocalStore(journalId, store);
    return;
  }
  for (const outcome of ["article", "skipped"] as const) {
    const ids = updates.filter((u) => u.outcome === outcome).map((u) => u.id);
    if (!ids.length) continue;
    const { error } = await journalTable(sb, journalId, "newsletter_inbox")
      .update({ processed_at: processedAt, outcome })
      .in("id", ids);
    if (error) throw new Error(`markNewsletterEmailsProcessed: ${error.message}`);
  }
}

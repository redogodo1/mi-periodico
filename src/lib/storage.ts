import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DEFAULT_TRACKED_REPOS, getDefaultTopicPreferences } from "./profile";
import type { ArticleLikeSignal } from "./learning";
import type {
  Article,
  ArticleSurveyFeedback,
  CustomCounter,
  Edition,
  EditionLogEntry,
  EditionSlot,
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

export async function setArticleLike(input: {
  articleId: string;
  sectionSlug: string;
  articleTitle: string;
  liked: boolean;
}): Promise<void> {
  const sb = getSupabaseClient();

  if (!sb) {
    const store = readLocalStore();
    store.articleLikes = store.articleLikes.filter((l) => l.articleId !== input.articleId);
    if (input.liked) {
      store.articleLikes.push({
        articleId: input.articleId,
        sectionSlug: input.sectionSlug,
        articleTitle: input.articleTitle,
        createdAt: new Date().toISOString(),
      });
    }
    writeLocalStore(store);
    return;
  }

  if (input.liked) {
    const { error } = await sb.from("article_likes").upsert(
      {
        article_id: input.articleId,
        section_slug: input.sectionSlug,
        article_title: input.articleTitle,
      },
      { onConflict: "article_id" }
    );
    if (error) throw new Error(`setArticleLike: ${error.message}`);
    return;
  }

  const { error } = await sb.from("article_likes").delete().eq("article_id", input.articleId);
  if (error) throw new Error(`setArticleLike: ${error.message}`);
}

export async function setArticleSaved(articleId: string, saved: boolean): Promise<void> {
  const sb = getSupabaseClient();

  if (!sb) {
    const store = readLocalStore();
    store.articleSaves = store.articleSaves.filter((s) => s.articleId !== articleId);
    if (saved) store.articleSaves.push({ articleId, createdAt: new Date().toISOString() });
    writeLocalStore(store);
    return;
  }

  const { error } = saved
    ? await sb.from("article_saves").upsert({ article_id: articleId }, { onConflict: "article_id" })
    : await sb.from("article_saves").delete().eq("article_id", articleId);
  if (error) throw new Error(`setArticleSaved: ${error.message}`);
}

export const LEARNING_WINDOW_DAYS = 14;

/** Likes created in the last LEARNING_WINDOW_DAYS days, for learning.ts. */
export async function listRecentLikes(): Promise<ArticleLikeSignal[]> {
  const cutoff = new Date(Date.now() - LEARNING_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore().articleLikes.filter((l) => l.createdAt >= cutoff);
  }
  const { data, error } = await sb
    .from("article_likes")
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
export async function countRecentArticlesBySection(): Promise<Record<string, number>> {
  const cutoffDate = madridDateMinusDays(LEARNING_WINDOW_DAYS - 1);
  const counts: Record<string, number> = {};
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    const ids = new Set(store.editions.filter((e) => e.editionDate >= cutoffDate).map((e) => e.id));
    for (const a of store.articles) {
      if (ids.has(a.editionId)) counts[a.sectionSlug] = (counts[a.sectionSlug] ?? 0) + 1;
    }
    return counts;
  }
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await sb
      .from("articles")
      .select("id, section_slug, editions!inner(edition_date)")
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

export async function getLikedArticleIds(articleIds: string[]): Promise<string[]> {
  return filterMarkedIds("article_likes", "articleLikes", articleIds);
}

export async function getSavedArticleIds(articleIds: string[]): Promise<string[]> {
  return filterMarkedIds("article_saves", "articleSaves", articleIds);
}

/** The ids among `articleIds` that have a row in the mark table (or its local-store list). */
async function filterMarkedIds(
  table: "article_likes" | "article_saves",
  localKey: "articleLikes" | "articleSaves",
  articleIds: string[]
): Promise<string[]> {
  if (articleIds.length === 0) return [];
  const sb = getSupabaseClient();
  if (!sb) {
    const wanted = new Set(articleIds);
    return readLocalStore()
      [localKey].map((m) => m.articleId)
      .filter((id) => wanted.has(id));
  }
  const { data, error } = await sb.from(table).select("article_id").in("article_id", articleIds);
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
export async function listSearchableArticles(): Promise<Article[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return [...readLocalStore().articles].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }
  const rows = await readAllRows("listSearchableArticles", (from, to) =>
    sb.from("articles").select("*").order("published_at", { ascending: false }).order("id").range(from, to)
  );
  return rows.map(mapArticleRow);
}

export async function listSavedArticleIds(): Promise<string[]> {
  const sb = getSupabaseClient();
  if (!sb) return readLocalStore().articleSaves.map((s) => s.articleId);
  const rows = await readAllRows("listSavedArticleIds", (from, to) =>
    sb.from("article_saves").select("article_id").order("article_id").range(from, to)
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
  authAttempts: Record<string, AuthAttemptEntry>;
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

const LOCAL_STORE_PATH = path.join(process.cwd(), "data", "local-store.json");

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

function readLocalStore(): LocalStore {
  try {
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      const raw = fs.readFileSync(LOCAL_STORE_PATH, "utf-8");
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
        authAttempts: parsed.authAttempts ?? {},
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
    authAttempts: {},
  };
}

function writeLocalStore(store: LocalStore): void {
  const dir = path.dirname(LOCAL_STORE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(store, null, 2), "utf-8");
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

export async function listEditions(limit = 14): Promise<Edition[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    return [...store.editions]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
  const { data, error } = await sb
    .from("editions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Supabase listEditions error: ${error.message}`);
  return (data ?? []).map(mapEditionRow);
}

export async function listRecentSourceUrls(editionLimit: number): Promise<string[]> {
  const editions = await listEditions(editionLimit);
  if (!editions.length) return [];
  const ids = new Set(editions.map((e) => e.id));

  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore()
      .articles.filter((a) => ids.has(a.editionId))
      .flatMap((a) => a.sourceLinks.map((l) => l.url));
  }

  const { data, error } = await sb
    .from("articles")
    .select("source_links")
    .in("edition_id", [...ids]);
  if (error) throw new Error(`Supabase listRecentSourceUrls error: ${error.message}`);
  return (data ?? []).flatMap((row) =>
    Array.isArray(row.source_links) ? row.source_links.map((l: { url: string }) => l.url) : []
  );
}

export async function getEditionWithArticles(editionId?: string): Promise<{
  edition: Edition | null;
  articles: Article[];
}> {
  const editions = await listEditions(14);
  if (!editions.length) return { edition: null, articles: [] };
  const target = editionId
    ? editions.find((e) => e.id === editionId) ?? editions[0]
    : editions[0];

  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    const articles = store.articles
      .filter((a) => a.editionId === target.id)
      .sort((a, b) => b.importance - a.importance);
    return { edition: target, articles };
  }

  const { data, error } = await sb
    .from("articles")
    .select("*")
    .eq("edition_id", target.id)
    .order("importance", { ascending: false });
  if (error) throw new Error(`Supabase getEditionWithArticles error: ${error.message}`);
  return { edition: target, articles: (data ?? []).map(mapArticleRow) };
}

export async function saveEditionWithArticles(
  editionInput: Omit<Edition, "id" | "createdAt">,
  articlesInput: Array<Omit<Article, "id" | "editionId" | "publishedAt">>
): Promise<{ edition: Edition; articles: Article[] }> {
  if (!articlesInput.length) throw new Error("saveEditionWithArticles: refusing to save an edition without articles");
  const now = new Date().toISOString();
  const sb = getSupabaseClient();

  if (!sb) {
    const store = readLocalStore();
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
    writeLocalStore(store);
    return { edition, articles };
  }

  const { data: edRow, error: edError } = await sb
    .from("editions")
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

  const { data: artRows, error: artError } = await sb
    .from("articles")
    .insert(rowsToInsert)
    .select("*");
  if (artError) {
    // Deleting by the id we just inserted can't remove an edition another process saved.
    const { error: rollbackError } = await sb.from("editions").delete().eq("id", edition.id);
    const rollbackNote = rollbackError
      ? ` (no se pudo borrar la edición vacía ${edition.id}: ${rollbackError.message})`
      : "";
    throw new Error(`Supabase saveArticles error: ${artError.message}${rollbackNote}`);
  }
  return { edition, articles: (artRows ?? []).map(mapArticleRow) };
}

export async function getTopicPreferences(): Promise<TopicPreference[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    if (!store.topicPreferences.length) {
      store.topicPreferences = getDefaultTopicPreferences();
      writeLocalStore(store);
    }
    return store.topicPreferences;
  }

  const { data, error } = await sb
    .from("topic_preferences")
    .select("*")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Supabase getTopicPreferences error: ${error.message}`);

  if (!data || data.length === 0) {
    const defaults = getDefaultTopicPreferences();
    const { data: seeded, error: seedErr } = await sb
      .from("topic_preferences")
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
  input: Omit<TopicPreference, "id" | "updatedAt">
): Promise<TopicPreference> {
  const now = new Date().toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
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
    writeLocalStore(store);
    return record;
  }

  const { data, error } = await sb
    .from("topic_preferences")
    .upsert(
      {
        label: input.label,
        section_slug: input.sectionSlug,
        status: input.status,
        priority: input.priority,
        note: input.note,
        updated_at: now,
      },
      { onConflict: "label" }
    )
    .select("*")
    .single();
  if (error || !data) throw new Error(`Supabase upsertTopic error: ${error?.message}`);
  return mapTopicRow(data);
}

export async function toggleTopicStatus(id: string, status: "active" | "muted"): Promise<void> {
  const now = new Date().toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    const found = store.topicPreferences.find((t) => t.id === id);
    if (found) {
      found.status = status;
      found.updatedAt = now;
      writeLocalStore(store);
    }
    return;
  }
  const { error } = await sb
    .from("topic_preferences")
    .update({ status, updated_at: now })
    .eq("id", id);
  if (error) throw new Error(`Supabase toggleTopic error: ${error.message}`);
}

export async function deleteTopicPreference(id: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    store.topicPreferences = store.topicPreferences.filter((t) => t.id !== id);
    writeLocalStore(store);
    return;
  }
  const { error } = await sb.from("topic_preferences").delete().eq("id", id);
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

export async function getTrackedRepos(): Promise<TrackedRepoConfig[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore().trackedRepos ?? DEFAULT_TRACKED_REPOS;
  }
  const { data, error } = await sb
    .from("tracked_repos")
    .select("*")
    .order("created_at", { ascending: true })
    .order("repo_key", { ascending: true });
  if (error) throw new Error(`Supabase getTrackedRepos error: ${error.message}`);
  return (data ?? []).map(mapTrackedRepoRow);
}

/** Returns false when the repo was already tracked. */
export async function addTrackedRepo(config: TrackedRepoConfig): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    const current = store.trackedRepos ?? DEFAULT_TRACKED_REPOS;
    if (current.some((r) => r.repoKey.toLowerCase() === config.repoKey.toLowerCase())) return false;
    store.trackedRepos = [...current, config];
    writeLocalStore(store);
    return true;
  }
  const { data, error } = await sb
    .from("tracked_repos")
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
      { onConflict: "repo_key", ignoreDuplicates: true }
    )
    .select("repo_key");
  if (error) throw new Error(`Supabase addTrackedRepo error: ${error.message}`);
  return (data ?? []).length > 0;
}

export async function removeTrackedRepo(repoKey: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    store.trackedRepos = (store.trackedRepos ?? DEFAULT_TRACKED_REPOS).filter(
      (r) => r.repoKey !== repoKey
    );
    writeLocalStore(store);
    return;
  }
  const { error } = await sb.from("tracked_repos").delete().eq("repo_key", repoKey);
  if (error) throw new Error(`Supabase removeTrackedRepo error: ${error.message}`);
}

export async function getRepoCheckpoints(): Promise<RepoCheckpoint[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore().repoCheckpoints;
  }
  const { data, error } = await sb.from("repo_checkpoints").select("*");
  if (error) throw new Error(`Supabase getRepoCheckpoints error: ${error.message}`);
  return (data ?? []).map(mapCheckpointRow);
}

export async function saveRepoCheckpoint(cp: RepoCheckpoint): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    const idx = store.repoCheckpoints.findIndex((c) => c.repoKey === cp.repoKey);
    if (idx >= 0) store.repoCheckpoints[idx] = cp;
    else store.repoCheckpoints.push(cp);
    writeLocalStore(store);
    return;
  }
  const { error } = await sb.from("repo_checkpoints").upsert(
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
    { onConflict: "repo_key" }
  );
  if (error) throw new Error(`Supabase saveRepoCheckpoint error: ${error.message}`);
}

export async function addFeedbackLog(
  userMessage: string,
  appliedChanges: string[]
): Promise<UserFeedbackEntry> {
  const now = new Date().toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    const entry: UserFeedbackEntry = {
      id: crypto.randomUUID(),
      userMessage,
      appliedChanges,
      createdAt: now,
    };
    store.feedbackLog.unshift(entry);
    store.feedbackLog = store.feedbackLog.slice(0, 30);
    writeLocalStore(store);
    return entry;
  }
  const { data, error } = await sb
    .from("user_feedback_log")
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

export async function listFeedbackLog(limit = 10): Promise<UserFeedbackEntry[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore()
      .feedbackLog.filter(
        (f) => !f.userMessage.startsWith("[SURVEY]") && !f.userMessage.startsWith("[EDITION_LOG]")
      )
      .slice(0, limit);
  }
  const { data, error } = await sb
    .from("user_feedback_log")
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
  input: Omit<ArticleSurveyFeedback, "id" | "createdAt">
): Promise<ArticleSurveyFeedback> {
  const now = new Date().toISOString();
  const sb = getSupabaseClient();

  if (!sb) {
    const store = readLocalStore();
    const idx = store.articleFeedback.findIndex((f) => f.articleId === input.articleId);
    const entry: ArticleSurveyFeedback = {
      id: idx >= 0 ? store.articleFeedback[idx].id : crypto.randomUUID(),
      ...input,
      createdAt: now,
    };
    if (idx >= 0) store.articleFeedback[idx] = entry;
    else store.articleFeedback.unshift(entry);
    store.articleFeedback = store.articleFeedback.slice(0, 200);
    writeLocalStore(store);
    return entry;
  }

  const { data, error } = await sb
    .from("article_feedback")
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
      { onConflict: "article_id" }
    )
    .select("*")
    .single();

  if (error || !data) throw new Error(`saveArticleFeedback: ${error?.message ?? "sin datos"}`);
  return mapArticleFeedbackRow(data);
}

export async function listArticleFeedback(limit = 80): Promise<ArticleSurveyFeedback[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore().articleFeedback.slice(0, limit);
  }

  const { data, error } = await sb
    .from("article_feedback")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !Array.isArray(data)) throw new Error(`listArticleFeedback: ${error?.message ?? "sin datos"}`);
  return data.map(mapArticleFeedbackRow);
}

export async function getArticleFeedbackByArticleId(
  articleId: string
): Promise<ArticleSurveyFeedback | null> {
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore().articleFeedback.find((f) => f.articleId === articleId) ?? null;
  }
  const { data, error } = await sb
    .from("article_feedback")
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
  input: Omit<EditionLogEntry, "id">
): Promise<EditionLogEntry> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    const entry: EditionLogEntry = { id: crypto.randomUUID(), ...input };
    store.editionLogs.unshift(entry);
    store.editionLogs = store.editionLogs.slice(0, 60);
    writeLocalStore(store);
    return entry;
  }

  const { data, error } = await sb
    .from("edition_logs")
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

export async function listEditionLogs(limit = 30): Promise<EditionLogEntry[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore().editionLogs.slice(0, limit);
  }

  const { data, error } = await sb
    .from("edition_logs")
    .select("*")
    .order("finished_at", { ascending: false })
    .limit(limit);

  if (error || !Array.isArray(data)) throw new Error(`listEditionLogs: ${error?.message ?? "sin datos"}`);
  return data.map(mapEditionLogRow);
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
    const store = readLocalStore();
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
    writeLocalStore(store);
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
    const store = readLocalStore();
    const now = Date.now();
    for (const bucket of [ipBucket, "global"]) {
      if (store.authAttempts[bucket]) {
        store.authAttempts[bucket] = bumpWindow(store.authAttempts[bucket], now, 0, -1);
      }
    }
    writeLocalStore(store);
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

/**
 * Deletes editions (and their articles) older than `keepDays` Madrid days, today included,
 * edition logs older than 30 days and processed videos older than 3 days. The `keepLatest` newest editions are never deleted.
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
  const protectedIds = new Set((await listEditions(keepLatest)).map((e) => e.id));
  const sb = getSupabaseClient();

  if (!sb) {
    const store = readLocalStore();
    const doomed = store.editions.filter(
      (e) => e.editionDate < cutoffDate && !protectedIds.has(e.id)
    );
    const doomedIds = new Set(doomed.map((e) => e.id));
    const doomedArticles = store.articles.filter((a) => doomedIds.has(a.editionId));
    const doomedLogs = store.editionLogs.filter((l) => l.finishedAt < logCutoff);
    const doomedVideos = store.youtubeSeenVideos.filter((v) => v.processedAt < videoCutoff);
    if (!dryRun) {
      store.editions = store.editions.filter((e) => !doomedIds.has(e.id));
      store.articles = store.articles.filter((a) => !doomedIds.has(a.editionId));
      store.editionLogs = store.editionLogs
        .filter((l) => l.finishedAt >= logCutoff)
        .map((l) => (l.editionId && doomedIds.has(l.editionId) ? { ...l, editionId: null } : l));
      store.youtubeSeenVideos = store.youtubeSeenVideos.filter((v) => v.processedAt >= videoCutoff);
      store.newsletterInbox = store.newsletterInbox.filter((m) => m.receivedAt >= videoCutoff);
      writeLocalStore(store);
    }
    return {
      cutoffDate,
      editions: doomed.map((e) => ({ id: e.id, editionDate: e.editionDate, slot: e.slot })),
      articlesDeleted: doomedArticles.length,
      editionLogsDeleted: doomedLogs.length,
      seenVideosDeleted: doomedVideos.length,
      dryRun,
    };
  }

  const { data: oldRows, error: oldError } = await sb
    .from("editions")
    .select("id, edition_date, slot")
    .lt("edition_date", cutoffDate);
  if (oldError) throw new Error(`Supabase pruneOldEditions error: ${oldError.message}`);
  const editions = (oldRows ?? [])
    .filter((r) => !protectedIds.has(String(r.id)))
    .map((r) => ({
      id: String(r.id),
      editionDate: String(r.edition_date),
      slot: String(r.slot),
    }));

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

export async function listYouTubeChannels(): Promise<YouTubeChannel[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return [...readLocalStore().youtubeChannels].sort((a, b) => a.name.localeCompare(b.name, "es"));
  }
  const { data, error } = await sb.from("youtube_channels").select("*");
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
export async function addYouTubeChannel(channel: Omit<YouTubeChannel, "status">): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    if (store.youtubeChannels.some((c) => c.channelId === channel.channelId)) return false;
    store.youtubeChannels.push({ ...channel, status: "active" });
    writeLocalStore(store);
    return true;
  }
  const { error } = await sb
    .from("youtube_channels")
    .insert({ channel_id: channel.channelId, name: channel.name, avatar_url: channel.avatarUrl });
  if (error?.code === "23505") return false;
  if (error) throw new Error(`addYouTubeChannel: ${error.message}`);
  return true;
}

export async function setYouTubeChannelStatus(channelId: string, status: YouTubeChannel["status"]): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    store.youtubeChannels = store.youtubeChannels.map((c) => (c.channelId === channelId ? { ...c, status } : c));
    writeLocalStore(store);
    return;
  }
  const { error } = await sb.from("youtube_channels").update({ status }).eq("channel_id", channelId);
  if (error) throw new Error(`setYouTubeChannelStatus: ${error.message}`);
}

export async function removeYouTubeChannel(channelId: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    store.youtubeChannels = store.youtubeChannels.filter((c) => c.channelId !== channelId);
    writeLocalStore(store);
    return;
  }
  const { error } = await sb.from("youtube_channels").delete().eq("channel_id", channelId);
  if (error) throw new Error(`removeYouTubeChannel: ${error.message}`);
}

export async function listSeenVideoIds(videoIds: string[]): Promise<Set<string>> {
  const sb = getSupabaseClient();
  if (!sb) return new Set(readLocalStore().youtubeSeenVideos.map((v) => v.videoId));
  const seen = new Set<string>();
  for (const ids of chunk(videoIds, PRUNE_CHUNK_SIZE)) {
    const { data, error } = await sb.from("youtube_seen_videos").select("video_id").in("video_id", ids);
    if (error || !Array.isArray(data)) throw new Error(`listSeenVideoIds: ${error?.message ?? "sin datos"}`);
    for (const row of data) seen.add(String(row.video_id));
  }
  return seen;
}

export async function sumSeenVideoSeconds(since: Date): Promise<number> {
  const cutoff = since.toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore()
      .youtubeSeenVideos.filter((v) => v.processedAt >= cutoff)
      .reduce((sum, v) => sum + v.secondsProcessed, 0);
  }
  const { data, error } = await sb
    .from("youtube_seen_videos")
    .select("seconds_processed")
    .gte("processed_at", cutoff);
  if (error || !Array.isArray(data)) throw new Error(`sumSeenVideoSeconds: ${error?.message ?? "sin datos"}`);
  return data.reduce((sum, row) => sum + Number(row.seconds_processed), 0);
}

export async function saveSeenVideos(videos: SeenVideo[]): Promise<void> {
  if (!videos.length) return;
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    const processedAt = new Date().toISOString();
    const known = new Set(store.youtubeSeenVideos.map((v) => v.videoId));
    store.youtubeSeenVideos.push(...videos.filter((v) => !known.has(v.videoId)).map((v) => ({ ...v, processedAt })));
    writeLocalStore(store);
    return;
  }
  const { error } = await sb.from("youtube_seen_videos").upsert(
    videos.map((v) => ({
      video_id: v.videoId,
      channel_id: v.channelId,
      outcome: v.outcome,
      seconds_processed: v.secondsProcessed,
    })),
    { onConflict: "video_id", ignoreDuplicates: true }
  );
  if (error) throw new Error(`saveSeenVideos: ${error.message}`);
}

export async function countArticleFeedback(): Promise<number> {
  const sb = getSupabaseClient();
  if (!sb) return readLocalStore().articleFeedback.length;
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

export async function listNewsletterSources(): Promise<NewsletterSource[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return [...readLocalStore().newsletterSources].sort((a, b) => a.name.localeCompare(b.name, "es"));
  }
  const { data, error } = await sb.from("newsletter_sources").select("*");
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
export async function addNewsletterSource(input: { name: string; senderHint?: string }): Promise<boolean> {
  const name = input.name.trim();
  const senderHint = (input.senderHint ?? "").trim();
  const id = slugifyNewsletterId(name);
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    if (store.newsletterSources.some((s) => s.id === id)) return false;
    store.newsletterSources.push({ id, name, senderHint, status: "active" });
    writeLocalStore(store);
    return true;
  }
  const { error } = await sb
    .from("newsletter_sources")
    .insert({ id, name, sender_hint: senderHint });
  if (error?.code === "23505") return false;
  if (error) throw new Error(`addNewsletterSource: ${error.message}`);
  return true;
}

export async function setNewsletterSourceStatus(id: string, status: NewsletterSource["status"]): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    store.newsletterSources = store.newsletterSources.map((s) => (s.id === id ? { ...s, status } : s));
    writeLocalStore(store);
    return;
  }
  const { error } = await sb.from("newsletter_sources").update({ status }).eq("id", id);
  if (error) throw new Error(`setNewsletterSourceStatus: ${error.message}`);
}

export async function removeNewsletterSource(id: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    store.newsletterSources = store.newsletterSources.filter((s) => s.id !== id);
    writeLocalStore(store);
    return;
  }
  const { error } = await sb.from("newsletter_sources").delete().eq("id", id);
  if (error) throw new Error(`removeNewsletterSource: ${error.message}`);
}

export async function getNewsletterSlot(): Promise<NewsletterPublishSlot> {
  const sb = getSupabaseClient();
  if (!sb) return readLocalStore().newsletterSlot;
  const { data, error } = await sb
    .from("app_settings")
    .select("value")
    .eq("key", "newsletter_slot")
    .maybeSingle();
  if (error) throw new Error(`getNewsletterSlot: ${error.message}`);
  return data?.value === "evening" ? "evening" : "morning";
}

export async function setNewsletterSlot(slot: NewsletterPublishSlot): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) {
    const store = readLocalStore();
    store.newsletterSlot = slot;
    writeLocalStore(store);
    return;
  }
  const { error } = await sb
    .from("app_settings")
    .upsert({ key: "newsletter_slot", value: slot, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(`setNewsletterSlot: ${error.message}`);
}

/** The reader's own header counters, stored as one JSON value because they are always read together. */
export interface CounterSettings {
  custom: CustomCounter[];
  /** Ids of the built-in counters the reader removed. */
  hidden: string[];
}

export async function getCounterSettings(): Promise<CounterSettings> {
  const sb = getSupabaseClient();
  if (!sb) {
    const { customCounters, hiddenCounters } = readLocalStore();
    return { custom: customCounters, hidden: hiddenCounters };
  }
  const { data, error } = await sb
    .from("app_settings")
    .select("key, value")
    .in("key", ["custom_counters", "hidden_counters"]);
  if (error) throw new Error(`getCounterSettings: ${error.message}`);
  const read = (key: string) => JSON.parse(data.find((row) => row.key === key)?.value ?? "[]");
  return { custom: read("custom_counters"), hidden: read("hidden_counters") };
}

async function saveCounterSetting(key: "custom_counters" | "hidden_counters", value: unknown[]): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error("saveCounterSetting: Supabase is not configured");
  const { error } = await sb
    .from("app_settings")
    .upsert({ key, value: JSON.stringify(value), updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(`saveCounterSetting: ${error.message}`);
}

export async function saveCustomCounters(counters: CustomCounter[]): Promise<void> {
  if (getSupabaseClient()) return saveCounterSetting("custom_counters", counters);
  const store = readLocalStore();
  store.customCounters = counters;
  writeLocalStore(store);
}

export async function saveHiddenCounters(ids: string[]): Promise<void> {
  if (getSupabaseClient()) return saveCounterSetting("hidden_counters", ids);
  const store = readLocalStore();
  store.hiddenCounters = ids;
  writeLocalStore(store);
}

/** Returns false if an email with the same dedupeKey was already stored. */
export async function enqueueNewsletterEmail(input: {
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
    const store = readLocalStore();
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
    writeLocalStore(store);
    return true;
  }
  const { error } = await sb.from("newsletter_inbox").insert({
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

export async function listPendingNewsletterEmails(sinceHours = 72): Promise<NewsletterEmail[]> {
  const cutoff = new Date(Date.now() - sinceHours * 60 * 60 * 1000).toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    return readLocalStore()
      .newsletterInbox.filter((m) => m.processedAt === null && m.receivedAt >= cutoff)
      .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
  }
  const { data, error } = await sb
    .from("newsletter_inbox")
    .select("*")
    .is("processed_at", null)
    .gte("received_at", cutoff)
    .order("received_at", { ascending: true });
  if (error || !Array.isArray(data)) throw new Error(`listPendingNewsletterEmails: ${error?.message ?? "sin datos"}`);
  return data.map((r) => mapNewsletterEmailRow(r as Record<string, unknown>));
}

export async function listRecentNewsletterEmails(limit = 10): Promise<NewsletterEmail[]> {
  const sb = getSupabaseClient();
  if (!sb) {
    return [...readLocalStore().newsletterInbox]
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
      .slice(0, limit);
  }
  const { data, error } = await sb
    .from("newsletter_inbox")
    .select("*")
    .order("received_at", { ascending: false })
    .limit(limit);
  if (error || !Array.isArray(data)) throw new Error(`listRecentNewsletterEmails: ${error?.message ?? "sin datos"}`);
  return data.map((r) => mapNewsletterEmailRow(r as Record<string, unknown>));
}

export async function markNewsletterEmailsProcessed(
  updates: Array<{ id: string; outcome: "article" | "skipped" }>
): Promise<void> {
  if (!updates.length) return;
  const processedAt = new Date().toISOString();
  const sb = getSupabaseClient();
  if (!sb) {
    const map = new Map(updates.map((u) => [u.id, u.outcome]));
    const store = readLocalStore();
    store.newsletterInbox = store.newsletterInbox.map((m) =>
      map.has(m.id) ? { ...m, processedAt, outcome: map.get(m.id)! } : m
    );
    writeLocalStore(store);
    return;
  }
  for (const outcome of ["article", "skipped"] as const) {
    const ids = updates.filter((u) => u.outcome === outcome).map((u) => u.id);
    if (!ids.length) continue;
    const { error } = await sb
      .from("newsletter_inbox")
      .update({ processed_at: processedAt, outcome })
      .in("id", ids);
    if (error) throw new Error(`markNewsletterEmailsProcessed: ${error.message}`);
  }
}

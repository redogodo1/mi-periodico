import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getDefaultTopicPreferences } from "./profile";
import type {
  Article,
  ArticleSurveyFeedback,
  Edition,
  EditionLogEntry,
  RepoCheckpoint,
  TopicPreference,
  UserFeedbackEntry,
} from "./types";

interface LocalStore {
  editions: Edition[];
  articles: Article[];
  topicPreferences: TopicPreference[];
  repoCheckpoints: RepoCheckpoint[];
  feedbackLog: UserFeedbackEntry[];
  articleFeedback: ArticleSurveyFeedback[];
  editionLogs: EditionLogEntry[];
  authAttempts: Record<string, AuthAttemptEntry>;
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

const LOCAL_STORE_PATH = path.join(process.cwd(), "data", "local-store.json");

function getSupabaseClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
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
        feedbackLog: parsed.feedbackLog ?? [],
        articleFeedback: parsed.articleFeedback ?? [],
        editionLogs: parsed.editionLogs ?? [],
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
    editionLogs: [],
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

function mapEditionRow(row: Record<string, unknown>): Edition {
  return {
    id: String(row.id),
    slot: row.slot as Edition["slot"],
    editionDate: String(row.edition_date),
    title: String(row.title),
    summary: String(row.summary ?? ""),
    anyps5Percent:
      row.anyps5_percent !== null && row.anyps5_percent !== undefined
        ? Number(row.anyps5_percent)
        : null,
    anyps5UpdatedAt: row.anyps5_updated_at ? String(row.anyps5_updated_at) : null,
    createdAt: String(row.created_at),
  };
}

function mapArticleRow(row: Record<string, unknown>): Article {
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
    anyps5Percent:
      row.anyps5_percent !== null && row.anyps5_percent !== undefined
        ? Number(row.anyps5_percent)
        : null,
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
  const now = new Date().toISOString();
  const sb = getSupabaseClient();

  if (!sb) {
    const store = readLocalStore();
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
      anyps5_percent: editionInput.anyps5Percent,
      anyps5_updated_at: editionInput.anyps5UpdatedAt,
    })
    .select("*")
    .single();
  if (edError || !edRow) {
    throw new Error(`Supabase saveEdition error: ${edError?.message}`);
  }

  const edition = mapEditionRow(edRow);
  if (!articlesInput.length) return { edition, articles: [] };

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
  if (artError) throw new Error(`Supabase saveArticles error: ${artError.message}`);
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
      anyps5_percent: cp.anyps5Percent,
      last_checked_at: cp.lastCheckedAt,
    },
    { onConflict: "repo_key" }
  );
  if (error) throw new Error(`Supabase saveRepoCheckpoint error: ${error.message}`);
}

export async function getLatestAnyPS5Percent(): Promise<{
  percent: number | null;
  updatedAt: string | null;
}> {
  const checkpoints = await getRepoCheckpoints();
  const cp = checkpoints.find((c) => c.repoKey === "boykopovar/AnyPS5");
  if (cp?.anyps5Percent !== null && cp?.anyps5Percent !== undefined) {
    return { percent: cp.anyps5Percent, updatedAt: cp.lastCheckedAt };
  }
  const editions = await listEditions(5);
  const withVal = editions.find((e) => e.anyps5Percent !== null);
  return {
    percent: withVal?.anyps5Percent ?? null,
    updatedAt: withVal?.anyps5UpdatedAt ?? null,
  };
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
  // Silently ignore if the table doesn't exist yet
  if (error || !data) {
    console.warn(`[MiPeriódico] addFeedbackLog warning (non-fatal): ${error?.message}`);
    return { id: crypto.randomUUID(), userMessage, appliedChanges, createdAt: now };
  }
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
  // Silently ignore if the table doesn't exist yet (schema not fully applied)
  if (error) {
    console.warn(`[MiPeriódico] listFeedbackLog warning (non-fatal): ${error.message}`);
    return [];
  }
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

const SURVEY_PREFIX = "[SURVEY]";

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

  if (!error && data) {
    return mapArticleFeedbackRow(data);
  }

  // Fallback to user_feedback_log if article_feedback table has not been created in Supabase yet
  console.warn(`[MiPeriódico] article_feedback fallback (${error?.message})`);
  const entry: ArticleSurveyFeedback = {
    id: crypto.randomUUID(),
    ...input,
    createdAt: now,
  };
  await addFeedbackLog(`${SURVEY_PREFIX}${JSON.stringify(entry)}`, [
    `Encuesta ${input.sectionSlug}: I=${input.interestScore} G=${input.likedScore} P=${input.depthScore} N=${input.noveltyScore}`,
  ]);
  return entry;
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

  if (!error && Array.isArray(data)) {
    return data.map(mapArticleFeedbackRow);
  }

  // Fallback: read [SURVEY] entries from user_feedback_log
  const { data: logData, error: logErr } = await sb
    .from("user_feedback_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(120);
  if (logErr || !logData) return [];

  const byArticle = new Map<string, ArticleSurveyFeedback>();
  for (const row of logData) {
    const msg = String(row.user_message ?? "");
    if (!msg.startsWith(SURVEY_PREFIX)) continue;
    try {
      const parsed = JSON.parse(msg.slice(SURVEY_PREFIX.length)) as ArticleSurveyFeedback;
      if (parsed.articleId && !byArticle.has(parsed.articleId)) {
        byArticle.set(parsed.articleId, parsed);
      }
    } catch {
      // ignore malformed
    }
  }
  return Array.from(byArticle.values()).slice(0, limit);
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
  if (!error && data) {
    return mapArticleFeedbackRow(data);
  }
  const all = await listArticleFeedback(80);
  return all.find((f) => f.articleId === articleId) ?? null;
}

const EDITION_LOG_PREFIX = "[EDITION_LOG]";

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

  if (!error && data) {
    return mapEditionLogRow(data);
  }

  // Fallback into user_feedback_log if edition_logs table isn't created yet
  console.warn(`[MiPeriódico] edition_logs fallback (${error?.message})`);
  const entry: EditionLogEntry = { id: crypto.randomUUID(), ...input };
  await addFeedbackLog(`${EDITION_LOG_PREFIX}${JSON.stringify(entry)}`, [
    `${input.slot} (${input.status}) · ${input.articlesCount} noticias`,
  ]);
  return entry;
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

  if (!error && Array.isArray(data)) {
    return data.map(mapEditionLogRow);
  }

  // Fallback: read [EDITION_LOG] entries from user_feedback_log
  const { data: logData, error: logErr } = await sb
    .from("user_feedback_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(120);
  if (logErr || !logData) return [];

  const logs: EditionLogEntry[] = [];
  for (const row of logData) {
    const msg = String(row.user_message ?? "");
    if (!msg.startsWith(EDITION_LOG_PREFIX)) continue;
    try {
      logs.push(JSON.parse(msg.slice(EDITION_LOG_PREFIX.length)) as EditionLogEntry);
    } catch {
      // ignore malformed
    }
  }
  return logs.slice(0, limit);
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

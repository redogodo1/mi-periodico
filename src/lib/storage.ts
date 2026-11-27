import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getDefaultTopicPreferences } from "./profile";
import type {
  Article,
  Edition,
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
  if (error || !data) throw new Error(`Supabase addFeedbackLog error: ${error?.message}`);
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
    return readLocalStore().feedbackLog.slice(0, limit);
  }
  const { data, error } = await sb
    .from("user_feedback_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Supabase listFeedbackLog error: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: String(row.id),
    userMessage: String(row.user_message),
    appliedChanges: Array.isArray(row.applied_changes) ? row.applied_changes : [],
    createdAt: String(row.created_at),
  }));
}

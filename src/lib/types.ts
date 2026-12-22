export type VerificationStatus = "official" | "corroborated" | "rumor" | "repo_update";

export type EditionSlot = "morning" | "evening" | "manual";

export type ThemeMode = "light" | "warm" | "dark";

export interface InlineImage {
  url: string;
  caption: string;
}

export interface YouTubeVideo {
  videoId: string;
  title: string;
  url: string;
}

export interface YouTubeChannel {
  channelId: string;
  name: string;
  avatarUrl: string;
  status: "active" | "muted";
}

export type NewsletterPublishSlot = "morning" | "evening";

export interface NewsletterSource {
  id: string;
  name: string;
  senderHint: string;
  status: "active" | "muted";
}

export interface NewsletterEmail {
  id: string;
  dedupeKey: string;
  senderEmail: string;
  senderName: string;
  subject: string;
  bodyText: string;
  webUrl: string;
  receivedAt: string;
  processedAt: string | null;
  outcome: "article" | "skipped" | null;
}

export interface SeenVideo {
  videoId: string;
  channelId: string;
  outcome: "article" | "merged" | "skipped" | "description";
  secondsProcessed: number;
}

export interface SourceLink {
  title: string;
  url: string;
  isOfficial: boolean;
}

export interface Article {
  id: string;
  editionId: string;
  sectionSlug: string;
  sectionName: string;
  title: string;
  subtitle: string;
  bodyMarkdown: string;
  wordCount: number;
  verificationStatus: VerificationStatus;
  verificationNote: string;
  coverImageUrl: string;
  inlineImages: InlineImage[];
  youtubeVideos: YouTubeVideo[];
  sourceLinks: SourceLink[];
  repoKey?: string | null;
  importance: number;
  publishedAt: string;
}

export interface Edition {
  id: string;
  slot: EditionSlot;
  editionDate: string;
  title: string;
  summary: string;
  createdAt: string;
}

export interface TopicPreference {
  id: string;
  label: string;
  sectionSlug: string;
  status: "active" | "muted";
  priority: "must_track" | "high" | "normal" | "low";
  note: string;
  updatedAt: string;
}

export interface RepoCheckpoint {
  repoKey: string;
  platform: "github" | "forgejo";
  owner: string;
  repo: string;
  baseUrl: string;
  lastReleaseTag: string | null;
  lastCommitSha: string | null;
  lastCommitTitle: string | null;
  lastCheckedAt: string;
}

export interface UserFeedbackEntry {
  id: string;
  userMessage: string;
  appliedChanges: string[];
  createdAt: string;
}

export interface ArticleSurveyFeedback {
  id: string;
  articleId: string;
  sectionSlug: string;
  sectionName: string;
  articleTitle: string;
  interestScore: number; // 1-5: how interesting
  likedScore: number;    // 1-5: overall liking
  depthScore: number;    // 1-5: 1=too dense, 3=ideal, 5=needs much more technical depth
  noveltyScore: number;  // 1-5: 1=already knew / basic, 5=all new info
  comment: string;
  createdAt: string;
}

export interface EditionLogEntry {
  id: string;
  editionId: string | null;
  slot: EditionSlot;
  source: "github_actions" | "web_manual" | "cli";
  status: "success" | "partial" | "error";
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  articlesCount: number;
  repoUpdates: number;
  webArticles: number;
  steps: string[];
  errorMessage: string | null;
}

export interface TrackedRepoConfig {
  repoKey: string;
  platform: "github" | "forgejo";
  owner: string;
  repo: string;
  baseUrl: string;
  htmlUrl: string;
  description: string;
  badgeUrl?: string;
}

export interface SectionDefinition {
  slug: string;
  name: string;
  shortName: string;
  icon: string;
  description: string;
  editorialFocus: string;
  /** Filled from the followed channels or newsletters instead of the news search. */
  source?: "youtube" | "newsletter";
}

/** A header counter as the browser receives it. `value` is ready to show, or null when its source can't be read. */
export interface Counter {
  id: string;
  label: string;
  title: string;
  href: string;
  value: string | null;
}

export interface PassphraseHash {
  salt: string;
  hash: string;
  kdf: string;
}

/** One reader's newspaper. Server only: it carries the passphrase hash. */
export interface Journal {
  id: string;
  name: string;
  sessionVersion: number;
  isActive: boolean;
  /** Null when the journal opens with APP_PIN; only the first one may. */
  passphrase: PassphraseHash | null;
}

/** A counter as "Preferencias" lists it. */
export interface CounterSummary {
  id: string;
  label: string;
  url: string;
}

export interface CounterList {
  counters: CounterSummary[];
  /** Built-in counters the reader removed and can add back. */
  removed: CounterSummary[];
}

/** A counter the reader added: a number in a web page, found again by the text around it. */
export interface CustomCounter {
  id: string;
  label: string;
  url: string;
  before: string;
  after: string;
  index: number;
}

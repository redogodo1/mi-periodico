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
  anyps5Percent: number | null;
  anyps5UpdatedAt: string | null;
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
  anyps5Percent: number | null;
  lastCheckedAt: string;
}

export interface UserFeedbackEntry {
  id: string;
  userMessage: string;
  appliedChanges: string[];
  createdAt: string;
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
}

import { readTextCapped, withAbortTimeout } from "./http";
import { safeFetch } from "./safe-fetch";
import { getTrackedRepos } from "./storage";
import type { RepoCheckpoint, TrackedRepoConfig } from "./types";

export interface RepoCommitSummary {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  date: string;
  url: string;
}

export interface RepoReleaseSummary {
  tag: string;
  name: string;
  body: string;
  publishedAt: string;
  url: string;
}

export interface RepoUpdateReport {
  config: TrackedRepoConfig;
  hasMeaningfulUpdate: boolean;
  updateReason: string;
  latestRelease: RepoReleaseSummary | null;
  meaningfulCommits: RepoCommitSummary[];
  latestHeadSha: string | null;
  latestHeadMessage: string | null;
  anyps5Percent: number | null;
}

const TRIVIAL_COMMIT_REGEX =
  /^(chore|docs|style|ci|build|test|typo|lint|format|fmt|bump|merge (branch|pull request)|update readme|fix readme|fix typo|cleanup|refactor:\s*rename)/i;

const TRIVIAL_PHRASES = [
  "update readme",
  "fix typo",
  "whitespace",
  "formatting",
  "bump actions/",
  "dependabot",
  "translate readme",
];

export function isMeaningfulCommitMessage(rawMessage: string): boolean {
  const firstLine = rawMessage.split("\n")[0]?.trim() ?? "";
  if (firstLine.length < 6) return false;
  if (TRIVIAL_COMMIT_REGEX.test(firstLine)) return false;
  const lower = firstLine.toLowerCase();
  if (TRIVIAL_PHRASES.some((phrase) => lower.includes(phrase))) return false;
  return true;
}

export async function fetchJsonSafe<T>(url: string): Promise<T | null> {
  try {
    const headersFor = (target: URL): Record<string, string> => {
      const headers: Record<string, string> = {
        Accept: "application/json",
        "User-Agent": "MiPeriodico-RepoWatcher/1.0",
      };
      if (target.hostname === "api.github.com" && process.env.GITHUB_TOKEN) {
        headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
      }
      return headers;
    };
    return await withAbortTimeout(8000, async (signal) => {
      const fetched = await safeFetch(url, { headers: headersFor, signal, cache: "no-store" });
      if (!fetched || !fetched.res.ok) return null;
      const { res } = fetched;
      return JSON.parse(await readTextCapped(res, 2 * 1024 * 1024)) as T;
    });
  } catch {
    return null;
  }
}

async function fetchAnyPS5LibraryPercent(): Promise<number | null> {
  try {
    const svg = await withAbortTimeout(7000, async (signal) => {
      const res = await fetch("https://boykopovar.github.io/AnyPS5/badge-libraries.svg", {
        headers: { "User-Agent": "MiPeriodico-RepoWatcher/1.0" },
        signal,
      });
      return res.ok ? readTextCapped(res, 256 * 1024) : null;
    });
    if (!svg) return null;
    const match = svg.match(/(\d+(?:\.\d+)?)%/);
    if (!match) return null;
    const value = Number.parseFloat(match[1]);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

async function inspectSingleRepo(
  config: TrackedRepoConfig,
  checkpoint: RepoCheckpoint | undefined
): Promise<RepoUpdateReport> {
  const releasesUrl =
    config.platform === "github"
      ? `${config.baseUrl}/repos/${config.owner}/${config.repo}/releases?per_page=3`
      : `${config.baseUrl}/repos/${config.owner}/${config.repo}/releases?limit=3`;

  const commitsUrl =
    config.platform === "github"
      ? `${config.baseUrl}/repos/${config.owner}/${config.repo}/commits?per_page=10`
      : `${config.baseUrl}/repos/${config.owner}/${config.repo}/commits?limit=10`;

  const [releasesRaw, commitsRaw, anyps5Percent] = await Promise.all([
    fetchJsonSafe<Array<Record<string, unknown>>>(releasesUrl),
    fetchJsonSafe<Array<Record<string, unknown>>>(commitsUrl),
    config.repoKey === "boykopovar/AnyPS5" ? fetchAnyPS5LibraryPercent() : null,
  ]);

  let latestRelease: RepoReleaseSummary | null = null;
  if (Array.isArray(releasesRaw) && releasesRaw.length > 0) {
    const rel = releasesRaw[0];
    latestRelease = {
      tag: String(rel.tag_name ?? rel.name ?? ""),
      name: String(rel.name ?? rel.tag_name ?? ""),
      body: String(rel.body ?? "").slice(0, 2500),
      publishedAt: String(rel.published_at ?? rel.created_at ?? ""),
      url: String(rel.html_url ?? `${config.htmlUrl}/releases`),
    };
  }

  const parsedCommits: RepoCommitSummary[] = [];
  if (Array.isArray(commitsRaw)) {
    for (const item of commitsRaw) {
      const sha = String(item.sha ?? "");
      if (!sha) continue;
      const commitObj = (item.commit ?? {}) as Record<string, unknown>;
      const message = String(commitObj.message ?? "");
      const authorObj = (commitObj.author ?? {}) as Record<string, unknown>;
      const author = String(authorObj.name ?? "Desarrollador");
      const date = String(authorObj.date ?? item.created ?? "");
      const url = String(item.html_url ?? `${config.htmlUrl}/commit/${sha}`);
      parsedCommits.push({
        sha,
        shortSha: sha.slice(0, 7),
        message,
        author,
        date,
        url,
      });
    }
  }

  const latestHeadSha = parsedCommits[0]?.sha ?? null;
  const latestHeadMessage = parsedCommits[0]?.message.split("\n")[0] ?? null;

  // Collect commits since last checkpoint (or recent 5 on first run)
  const newCommitsSinceCheckpoint: RepoCommitSummary[] = [];
  for (const c of parsedCommits) {
    if (checkpoint?.lastCommitSha && c.sha === checkpoint.lastCommitSha) break;
    newCommitsSinceCheckpoint.push(c);
    if (!checkpoint && newCommitsSinceCheckpoint.length >= 5) break;
  }

  const meaningfulCommits = newCommitsSinceCheckpoint.filter((c) =>
    isMeaningfulCommitMessage(c.message)
  );

  const hasNewRelease =
    Boolean(latestRelease?.tag) && latestRelease?.tag !== checkpoint?.lastReleaseTag;

  const isFirstRun = !checkpoint;
  const hasMeaningfulUpdate =
    hasNewRelease ||
    meaningfulCommits.length > 0 ||
    (isFirstRun && (latestRelease !== null || parsedCommits.length > 0));

  let updateReason = "Sin cambios relevantes nuevos.";
  if (hasNewRelease && latestRelease) {
    updateReason = `Nueva release ${latestRelease.tag}`;
  } else if (meaningfulCommits.length > 0) {
    updateReason = `${meaningfulCommits.length} commits técnicos nuevos`;
  } else if (isFirstRun) {
    updateReason = "Estado inicial del proyecto";
  }

  return {
    config,
    hasMeaningfulUpdate,
    updateReason,
    latestRelease,
    meaningfulCommits,
    latestHeadSha,
    latestHeadMessage,
    anyps5Percent,
  };
}

const REPO_SEGMENT = /^[A-Za-z0-9._-]+$/;

export async function resolveTrackedRepo(url: string): Promise<TrackedRepoConfig | null> {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  const [owner, rawRepo, ...rest] = parsed.pathname.split("/").filter(Boolean);
  const repo = rawRepo?.replace(/\.git$/i, "");
  if (!owner || !repo || rest.length > 0) return null;
  if (!REPO_SEGMENT.test(owner) || !REPO_SEGMENT.test(repo)) return null;

  const isGithub = parsed.hostname === "github.com" || parsed.hostname === "www.github.com";
  const host = isGithub ? "github.com" : parsed.host;
  const baseUrl = isGithub ? "https://api.github.com" : `https://${host}/api/v1`;
  const data = await fetchJsonSafe<{
    name?: string;
    description?: string | null;
    owner?: { login?: string } | null;
  }>(`${baseUrl}/repos/${owner}/${repo}`);
  if (!data || typeof data.name !== "string") return null;

  const canonicalOwner = data.owner?.login || owner;
  if (!REPO_SEGMENT.test(canonicalOwner) || !REPO_SEGMENT.test(data.name)) return null;
  return {
    repoKey: `${canonicalOwner}/${data.name}`,
    platform: isGithub ? "github" : "forgejo",
    owner: canonicalOwner,
    repo: data.name,
    baseUrl,
    htmlUrl: `https://${host}/${canonicalOwner}/${data.name}`,
    description: (data.description ?? "").trim().slice(0, 300),
  };
}

export async function inspectAllTrackedRepos(
  journalId: string,
  checkpoints: RepoCheckpoint[]
): Promise<RepoUpdateReport[]> {
  const trackedRepos = await getTrackedRepos(journalId);
  const byKey = new Map(checkpoints.map((cp) => [cp.repoKey, cp]));
  return Promise.all(trackedRepos.map((repo) => inspectSingleRepo(repo, byKey.get(repo.repoKey))));
}

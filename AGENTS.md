# AGENTS.md — Technical Guide & Guardrails for AI Coding Agents

Read this file before modifying anything in this repository (El Diario Personal). The README describes the owner's sections, tracked repos and live counters; this file covers what an agent needs to change them safely. It documents the architecture, strict runtime invariants (free-tier limits & serverless timeouts), file responsibilities, and exact playbooks for common customizations requested by the user.

---

## 1. Repository Map

| Path | Responsibility |
| :--- | :--- |
| `src/lib/types.ts` | Core TypeScript domain types (`Article`, `Edition`, `TopicPreference`, `RepoCheckpoint`, `ArticleSurveyFeedback`, `EditionLogEntry`). |
| `src/lib/profile.ts` | **Primary personalization config:** `SECTIONS`, `TRACKED_REPOS` (GitHub/Forgejo), and `getDefaultTopicPreferences()`. |
| `src/lib/news-generator.ts` | Main edition orchestrator: `SECTION_SEARCH_PLANS`, `getSectionDepthRules()`, `GeminiRpmLimiter`, repo batching, dynamic 12–50 quota allocation, chunked Gemini calls, soft 43s deadline in quick mode, and `edition_logs` persistence. |
| `src/lib/web-search.ts` | Fetches Bing News RSS, Google News RSS, specialized/keyword-filtered RSS feeds, and weekly YouTube search (`sp=EgIIAw%3D%3D`). Enforces strict per-source image isolation. |
| `src/lib/link-verifier.ts` | Verifies HTTP reachability, extracts clean article text, OG image, and published date, and validates YouTube oEmbed. |
| `src/lib/repo-monitor.ts` | Queries GitHub/Forgejo releases & commits, filters trivial maintenance commits, checks 72h recency, and fetches the live header metrics (AnyPS5, PortWatch VI). |
| `src/lib/learning.ts` | Aggregates 1–5 `ArticleSurveyFeedback` ratings into per-section weight multipliers (`0.55`–`1.45`) and prompt calibration directives. |
| `src/lib/preference-updater.ts` | Parses natural-language instructions from the "Mis Gustos" drawer using Gemini and updates `topic_preferences`. |
| `src/lib/storage.ts` | Dual storage backend: **Supabase Postgres** when env vars exist, **`data/local-store.json`** locally. Includes graceful fallbacks for `article_feedback` and `edition_logs` into `user_feedback_log`. |
| `src/lib/auth.ts` | Optional PIN gate (`APP_PIN` env var) using HMAC-SHA256 cookies (`mp_session`, 30-day `maxAge`). |
| `src/app/api/generate/route.ts` | Manual/auto-catchup generation endpoint (`isQuickManual: true`, `maxDuration = 60`). Deduplicates `morning`/`evening` slots server-side. |
| `src/app/api/cron/route.ts` | External cron endpoint (`GET`/`POST`, protected by `CRON_SECRET` or session cookie). Deduplicates `morning`/`evening` slots. |
| `src/app/api/anyps5/route.ts` | Live header counter: AnyPS5 implemented-library percent (`fetchAnyPS5LibraryPercent` in `repo-monitor.ts`). |
| `src/app/api/portwatch/route.ts` | Live header counter: GTA VI PC progress from PortWatch VI (`fetchPortWatchVIProgress` in `repo-monitor.ts`). |
| `src/app/api/edition/route.ts` | Loads editions list & articles for a given `editionId`. |
| `src/app/api/article-feedback/route.ts` | Saves and summarizes 1–5 article survey votes. |
| `src/app/api/logs/route.ts` | Returns recent `EditionLogEntry` items for the UI Logs modal. |
| `src/app/api/preferences/route.ts` | Manages topic chips & natural-language preference updates. |
| `src/components/NewspaperApp.tsx` | Main UI: 3 themes (`light`, `warm`, `dark`), section tabs, real-time `createdAt` edition dropdown, auto-catchup hook, hero + grid. |
| `src/components/ArticleModal.tsx` | Full article reader + verified sources + YouTube embeds + expandable 1–5 mini survey. |
| `src/components/LogsModal.tsx` | Displays `edition_logs` (timestamps, source, status, duration, steps, error messages). |
| `src/components/PreferencesPanel.tsx` | "Mis Gustos" drawer + learned survey summary + `TRACKED_REPOS` list. |
| `scripts/generate-edition.ts` | Entry point for CLI and GitHub Actions. Deduplicates `morning`/`evening` per `(editionDate, slot)` and runs full mode (`isQuickManual: false`, up to 50 articles). |
| `.github/workflows/daily-editions.yml` | Scheduled + `workflow_dispatch` runner (`morning`, `evening`, `manual`). |
| `supabase/schema.sql` | Full idempotent PostgreSQL schema with RLS enabled on all tables. |

---

## 2. Hard Invariants (Do NOT Break These)

1. **Free-Tier Gemini Constraints (`gemini-3.5-flash-lite`):**
   - Free-tier limits for `gemini-3.5-flash-lite` are **15 RPM**, **250K TPM**, **500 RPD**.
   - **Never** switch to `gemini-3.6-flash` / `gemini-3.8-flash` (5 RPM, 20 RPD, frequent timeouts on free tier) unless the user explicitly has a paid tier.
   - **Never** re-enable `{ googleSearch: {} }` Grounding tool (returns `429 RESOURCE_EXHAUSTED` without billing).
   - **Always** route all generation calls through `GeminiRpmLimiter` (`<= 11 calls / 62s`).
2. **Vercel 60s Serverless Timeout vs. GitHub Actions:**
   - `/api/generate` and `/api/cron` run with `isQuickManual: true` (`targetMaxTotal = 25`, `articlesPerBatch = 5`, `maxBatches = 7`, `concurrency = 4`, `maxCandidates <= 5`, Gemini timeout `18s`, soft deadline at `43s`). Do **not** raise `maxBatches` or drop concurrency in `isQuickManual: true`, or Vercel will kill the lambda with `504 Task timed out after 60 seconds`.
   - `scripts/generate-edition.ts` (without `--quick`) runs full mode (`isQuickManual: false`, `targetMaxTotal = 50`, `maxBatches = 18`, `concurrency = 2` paced by `GeminiRpmLimiter`).
3. **Section Synchronization (`profile.ts` ↔ `news-generator.ts`):**
   - Every `slug` in `SECTIONS` (`src/lib/profile.ts`) **must** have a matching `sectionSlug` entry in `SECTION_SEARCH_PLANS` (`src/lib/news-generator.ts`).
   - Also update `getSectionDepthRules(sectionSlug)` when adding domain-specific sections requiring hard metrics (e.g. hardware specs, LLM benchmarks, finance).
   - Remember: `getTopicPreferences()` in `storage.ts` only seeds `getDefaultTopicPreferences()` when `topic_preferences` is empty in Supabase. Warn the user to clear/refresh `topic_preferences` in Supabase if they change default seeds on an existing DB.
4. **Per-Source Image & Link Isolation:**
   - Never share images across different stories in the same batch. Keep `buildArticleMediaFromBundle` scoped strictly to `usedSourceIndices`.
5. **Slot Deduplication:**
   - Preserve `(editionDate, slot)` deduplication for `"morning"` and `"evening"` in all 3 entry points (`scripts/generate-edition.ts`, `src/app/api/cron/route.ts`, `src/app/api/generate/route.ts`). Manual UI refreshes use `slot: "manual"` and bypass deduplication.

---

## 3. Common Customization Playbooks

### A. Customizing Sections, Topics & RSS Feeds
1. Edit `SECTIONS`, `TRACKED_REPOS`, and `getDefaultTopicPreferences()` in `src/lib/profile.ts`.
2. Update `SECTION_SEARCH_PLANS` and `getSectionDepthRules()` in `src/lib/news-generator.ts`.
   - Prefer fast XML RSS feeds returning HTTP 200; test feeds before adding (some sites block cloud IPs with 403).
   - For broad editorial feeds (covering multiple topics), use `filteredRssFeeds: [{ url, keywords, sourceLabel }]` instead of `extraRssUrls` so unrelated items are filtered before page verification.
3. Update `fallback` section slug in `src/lib/preference-updater.ts` (it already falls back safely to `SECTIONS[0]?.slug`).

### B. Adding YouTube Channel Summaries (RSS + Transcripts / Multimodal)
When the user asks to ingest updates directly from preferred YouTube channels:
1. **Channel Feed Discovery (Free, No API Key):**
   - Each YouTube channel exposes an Atom RSS feed at `https://www.youtube.com/feeds/videos.xml?channel_id=<CHANNEL_ID>` containing `<entry>` tags with `<yt:videoId>`, `<title>`, `<published>`, `<link rel="alternate" href="...">`, and `<media:description>`.
   - Extend `parseRssItems` in `src/lib/web-search.ts` (currently matches `<item>`) to also parse Atom `<entry>` blocks when fetching YouTube feeds, or add a dedicated `fetchYouTubeChannelRss(channelId, maxAgeDays)` helper.
2. **Content Extraction Options:**
   - **Option 1 (Transcripts):** Fetch timedtext/captions (`youtube-transcript` or scraping `captionTracks` from the watch HTML + `timedtext` XML). Caveat: datacenter IPs (Vercel/GitHub Actions) sometimes get blocked by YouTube (`429`/captcha) on transcript requests, so **always implement a fallback** to `<media:description>` + video metadata or run heavy transcript fetching inside GitHub Actions rather than Vercel 60s lambdas.
   - **Option 2 (Gemini Multimodal):** `@google/genai` supports passing a public YouTube URL in `contents` (`{ fileData: { fileUri: youtubeUrl } }`) so Gemini reads visuals/charts directly. Respect the `15 RPM` and `250K TPM` free-tier ceilings and cap video length/count per batch.
3. Attach the verified `YouTubeVideo` object (`videoId`, `title`, `url`) to `article.youtubeVideos` so `ArticleModal.tsx` automatically renders the embedded `youtube-nocookie.com` player and `https://i.ytimg.com/vi/<id>/hqdefault.jpg` as cover image.

### C. Changing Publication Schedule (06:30 / 18:40)
Update all 3 synchronized places if the user requests different daily hours:
1. `.github/workflows/daily-editions.yml`: adjust UTC `cron` hours (remember CET = UTC+1, CEST = UTC+2) and the `MADRID_HOUR` `case` windows.
2. `src/components/NewspaperApp.tsx`: update the `expectedSlot` / `slotStartMins` auto-catchup cutoff minutes and the header subtitle (`06:30 y 18:40 · Fuentes contrastadas`) + footer text.
3. Remind the user to update their two `cron-job.org` tasks (which trigger GitHub `workflow_dispatch` 2 minutes earlier so the Actions run finishes right on time).

### D. Adding Live Header Badges (e.g., Repo Progress / Metrics)
Follow the existing AnyPS5 and PortWatch VI badges as the reference implementation:
1. Add a lightweight fetch helper in `src/lib/repo-monitor.ts` (with short timeout `<= 7s` and `cache: "no-store"`).
2. Create `src/app/api/<metric>/route.ts` returning JSON `{ percent, updatedAt }`.
3. Render the pill badge in `src/components/NewspaperApp.tsx` header (`useEffect` fetch on mount + optional SSR preload in `src/app/page.tsx`).

---

## 4. Required Verification After Edits

Always run after making code changes:
```bash
npx tsc --noEmit
npm run build
```
And optionally verify a local quick run before committing:
```bash
npm run generate -- manual --quick
```

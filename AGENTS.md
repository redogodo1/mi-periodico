# AGENTS.md

Guide for AI coding agents (Claude Code, Antigravity/Gemini) working on **El Diario Personal**. Read it fully before changing code. The README describes the product; this file covers how to change it without breaking production.

## 1. What this is

A Next.js 16 (App Router, TypeScript, Tailwind v4) app that writes a personal newspaper twice a day. It gathers news from RSS, Bing News and Google News, verifies each link, watches GitHub/Forgejo repos, and asks Google Gemini to write the articles. Readers rate articles 1–5 and the next editions adapt.

| Piece | Where it runs | Notes |
| :--- | :--- | :--- |
| Web app and API routes | Vercel Hobby | Auto-deploys every push to `main` to production. Builds a preview for each branch and PR. |
| Database | Supabase Postgres, free tier | Accessed only from the server with `SUPABASE_SERVICE_ROLE_KEY`. |
| Scheduled editions | GitHub Actions (`.github/workflows/daily-editions.yml`) | Triggered on time by two external cron-job.org jobs that call `workflow_dispatch`. |
| LLM | Gemini free tier, `gemini-3.5-flash-lite` (`GEMINI_MODEL` overrides it); videos and the last drafting attempt of a batch go to `gemini-3.1-flash-lite` (`GEMINI_VIDEO_MODEL`) | Free-tier quota is per Google Cloud project, shared by Actions, Vercel and local runs. |

Everything must stay on free tiers. If a change needs a paid plan, say what it costs and ask before doing it.

The GitHub repo is **public**. Never commit `.env*` files, keys, connection strings or personal data. Secrets live only in Vercel env vars, GitHub Actions secrets and the git-ignored `.env.local`.

**Next goal: multi-user.** A passphrase will select a journal, and each journal will have its own sections, tracked repos, preferences and ratings (up to 5 journals). Today the code is single-user. Section 7 and `docs/AUDIT.md` describe the target model. Do not add new single-user assumptions.

## 2. Commands

```bash
npm ci                      # install exactly what package-lock.json pins (Node 26, the same as Vercel; see .nvmrc)
npx tsc --noEmit            # typecheck (must exit 0)
npm test                    # unit tests, src/lib/*.test.ts (no network, no Gemini)
npm run build               # production build (must exit 0)
npm run dev                 # local server on :3000
npm run generate -- manual --quick   # generate one edition
npm run prune               # dry run of the retention cleanup (reads only); add `-- --apply` to delete
npm run seed:local -- <dump.json>   # fill data/local-store.json with production editions
```

- There is no test suite or linter. Typecheck plus build is the only automated check; `.github/workflows/ci.yml` runs both on every PR into `main`.
- `npm run generate` spends real Gemini quota. If `.env.local` has the Supabase vars, it also **writes to the production database**. Without them it writes to `data/local-store.json`. Don't run it to "test" a change unless the user asks.
- For read-only production checks, use a read-only connection, never the service-role key: the Supabase MCP server with `read_only=true` (queries run as `supabase_read_only_user`) or a SELECT-only role.

## 3. How we work (git, PRs, issues)

Two maintainers work on this repo. Follow this flow for every change:

1. Open or pick a GitHub Issue for the change. Issues hold bugs, fixes and features; there is no TODO file.
2. Create a short branch from `main`: `feat/<tema>`, `fix/<tema>`, `docs/<tema>`, `chore/<tema>`.
3. Commit small steps. Keep a refactor in its own commit, separate from behaviour changes.
4. Run `npx tsc --noEmit` before pushing, and `npm run build` too when the change is one of the build-only cases in rule 5 of "Implementer subagents". CI runs both on the PR.
5. Open a PR into `main` with `Fixes #<n>` in the description. Vercel posts a preview URL on the PR; check the change there.
6. Squash-merge once the checks are green. Small PRs can be self-merged. Ask the other maintainer to review any PR that touches auth, the database schema, or the number of Gemini calls.

Write commit messages, PRs and Issues in Spanish. Write code identifiers, code comments and this file in English. The UI text is Spanish.

Never push directly to `main`: each push deploys to production. Never force-push `main`.

### Roles and sessions

Context size is what spends quota. Keep the main session short: it dispatches subagents and waits for a whole batch in one turn. Start a new session per batch, and hand work over through GitHub, not through a long chat.

| Role | Who | Output |
| :--- | :--- | :--- |
| Plan | Opus, only for Issues touching auth, the schema, Gemini call counts or multi-user. No plan when the Issue or `docs/AUDIT.md` already states the fix. | A comment on the Issue: files to change, steps, risks, how to check it. |
| Implement | The main session for small or unplanned edits. For planned Issues, a Sonnet subagent at `medium` effort in its own worktree, in parallel when files don't overlap. | Commits on the branch. |
| Review | Once per branch, before pushing, by a different model from the implementer. `/code-review low` for small diffs; `/code-review high` with Opus for auth, the schema, Gemini call counts or multi-user. Gemini in Antigravity also works. | Findings. Fix what is confirmed in new commits. |
| Look up, run checks | Haiku subagents. | Search results, log summaries, `tsc`/`build` output. |
| Gate | CI on the PR, not a model. | Typecheck and build status. |

When asked to plan, write the plan to the Issue (`gh issue comment <n>`) and stop. When asked to implement an Issue, read the Issue and its plan comment first, and follow the plan; if it turns out wrong, say so in the Issue before changing course.

### Implementer subagents

The main session sets up each worktree and passes these rules in the subagent's prompt.

1. If the Issue has a plan step, start the implementer only after the plan comment is posted.
2. Run `git fetch origin`, then create the worktree with `git worktree add .claude/worktrees/<branch> -b <branch> origin/main`. If the main checkout or another worktree has the same `package-lock.json`, copy its `node_modules` as hardlinks with `cp -al <other>/node_modules .claude/worktrees/<branch>/` (about 3 s); otherwise run `npm ci` (15–75 s). Don't symlink `node_modules`: Turbopack can't resolve `next` through a symlink and `npm run build` fails. Hardlinked files are shared, so never edit files inside `node_modules` by hand, and after a lockfile change run `npm ci` (it deletes `node_modules` first), never `npm install`.
3. The subagent reads this file and `gh issue view <n> --comments`, follows the plan, and reports deviations instead of commenting on GitHub.
4. The subagent never runs `npm run generate`, never pushes, and never comments on Issues or PRs.
5. It commits small steps in Spanish and runs `npx tsc --noEmit` in the worktree. It skips `npm run build`, which CI runs on the PR, unless the change touches `src/app/` (routes, pages, layout, CSS), `next.config.ts`, the PostCSS config or `package*.json`, or makes a client component import a new module. Those can pass `tsc` and still fail `next build`: for example, Next prerenders a GET route with `revalidate` at build time.
6. It reports in at most 6 lines: branch, commits, the exit codes of the checks it ran, deviations from the plan, and any migration file.
7. The main session reviews the branch, pushes, and opens the PR with `Fixes #<n>`. It doesn't rerun the checks; CI is the gate, and a red CI gets a fix commit.
8. After the merge, reuse the worktree for the next branch (`git -C <worktree> switch -c <new-branch> origin/main`, then `npm ci` only if `package-lock.json` changed), or remove it with `git worktree remove .claude/worktrees/<branch>`.

### Agent permissions

- `main` is protected on GitHub: merging needs a PR and the `tsc y build` check, and force-push and deletion are blocked for non-admins.
- Claude Code's local settings (not in the repo) let it run the whole Issue cycle, including push and squash-merge, without asking. It asks before `npm run generate`, `gh workflow run`, secrets, Vercel production or env commands, any push to `main`, and migrations that can lose data.

### Dependencies between Issues

- Use GitHub's native relationships, not text in the body. Mark "blocked by" in the Issue's **Relationships** panel or with `gh issue edit <n> --add-blocked-by <m>`. Group the parts of a large feature as sub-issues of one parent (`gh issue create --parent <n>`).
- Before starting an Issue, check `gh issue view <n> --json blockedBy`. Don't start it while a blocker is open; pick another one.
- Find ready work with the search `is:open is:issue -is:blocked`.
- When a PR merges, `Fixes #<n>` closes the Issue, which unblocks the Issues that depended on it.
- If two Issues touch the same files, mark one as blocked by the other even when there is no logical dependency. That avoids merge conflicts between the two of you.

## 4. Repository map

| Path | Responsibility |
| :--- | :--- |
| `src/lib/profile.ts` | Single-user config: `SECTIONS`, `DEFAULT_TRACKED_REPOS` (seed for the local JSON store only), `getDefaultTopicPreferences()`. **Imported by client components, so it ships to the browser. Never put secrets here.** |
| `src/lib/publish-time.ts` | `scheduledPublishAt` (06:30/18:40 Madrid to UTC with `Intl`) and `publishWaitMs`, the wait before a scheduled edition is saved (capped at 45 min). |
| `src/lib/gemini-limiter.ts` | `GeminiRpmLimiter`, the sliding-window limiter (calls and input tokens) shared by every Gemini caller. |
| `src/lib/gemini.ts` | `generateJsonWithGemini` (limiter, timeout, retries, deadline), `draftArticlesWithGemini` (a drafting batch with the fallback model) and the helpers for model output. |
| `src/lib/youtube.ts` | Channel input parsing, `channels.list`/`videos.list` (needs `YOUTUBE_API_KEY`), channel Atom feeds, segmenting and the daily 8 h reset. |
| `src/lib/youtube-articles.ts` | The video phase: picks candidates, asks Gemini and turns each answer into a new article, an "En vídeo" paragraph or a skip. |
| `src/lib/news-generator.ts` | Edition orchestrator: `SECTION_SEARCH_PLANS`, `getSectionDepthRules()`, quota per section, batched Gemini calls, quick/full modes, `edition_logs` writes. |
| `src/lib/web-search.ts` | Bing News RSS, Google News RSS, plain and keyword-filtered feeds, weekly YouTube search, image isolation per source, `looksOfficialUrl`. |
| `src/lib/article-text.ts` | `extractReadableExcerpt`: the article text of a page without its menus and headlines (`articleBody`, longest `<article>`, `<main>`, whole page). Its tag scans are single passes on purpose. |
| `src/lib/link-verifier.ts` | Fetches the first 1 MB of each candidate page: HTTP status, text, `og:image`, published date, YouTube oEmbed. Holds `isSafeExternalUrl`. |
| `src/lib/html-entities.ts` | `decodeHtmlEntities`: named and numeric entities to plain text. Used by `web-search.ts` and `link-verifier.ts`. |
| `src/lib/http.ts` | `withAbortTimeout` (timer lives until the body is read) and `readTextCapped` (byte cap). Use them for every third-party fetch that reads a body. |
| `src/lib/client-fetch.ts` | `apiFetch` for client components calling our own `/api` routes: checks `res.ok`, parses JSON only on success, and a 401 fires `UNAUTHORIZED_EVENT` so `NewspaperApp` shows the PinGate. Use it instead of raw `fetch`. |
| `src/lib/repo-monitor.ts` | Reads the watched repos with `getTrackedRepos()`. `resolveTrackedRepo(url)` validates a repo link through the API (SSRF-guarded fetch). GitHub/Forgejo releases and commits, trivial-commit filter, 72 h recency, and the AnyPS5 percentage for its drafting prompt. |
| `src/lib/counters.ts` | `COUNTERS`, the registry of built-in header counters, each with its own reader, `readCounters` (built-in ones the reader has not removed, then their own), `listCounters` for "Preferencias", and `emptyCounters` for the first paint. Removed built-in ids are JSON in `app_settings.hidden_counters`. Server only: client files import only the `Counter` type. |
| `src/lib/journal.ts` | `FIRST_JOURNAL_ID`, the owner of the data from before multi-user, used where there is no session. |
| `src/lib/session.ts` | Passphrase hashing (scrypt), `findJournal` (which journal a passphrase opens) and the signed session token. `auth.ts` adds the cookie and the environment variables. |
| `src/lib/experiments/` | Optional features each reader switches on. `catalog.ts` lists them (browser-safe), `types.ts` has the server hooks, `index.ts` runs them, and each one lives in its own file. See playbook E. |
| `src/lib/web-number.ts` | Finds the numbers of a web page and finds a chosen one again by the text around it (digits masked). No JavaScript runs, so numbers a page loads later are not seen. Used by the reader's own counters, stored as JSON in `app_settings.custom_counters`. |
| `src/lib/learning.ts` | Turns 1–5 ratings and likes into section weight multipliers (0.55–1.45) and prompt directives. Depth directives need at least `MIN_RATINGS_FOR_DIRECTIVES` (3) ratings in the section. Likes (last 14 days, passed in by the caller with the per-section article counts) add a bonus to the multiplier: `(sectionRate / averageRate - 1) * 0.2`, floored at 0 and capped at +0.25, where rate is likes divided by articles published. The 4 newest likes per section join the "liked" titles of the prompt, and nothing changes until there are 3 likes in total. Likes never touch depth or novelty. |
| `src/lib/preference-updater.ts` | Turns "Preferencias" free text into `topic_preferences` changes via Gemini. |
| `src/lib/newsletter.ts`, `src/lib/newsletter-articles.ts` | Newsletter emails: HTML to text, dedupe key, and the phase that turns pending emails into articles in the configured slot (`app_settings.newsletter_slot`). |
| `src/lib/safe-fetch.ts` | `safeFetch`, the SSRF-guarded fetch of invariant 22. |
| `src/lib/search.ts` | News search, run in the browser: accent- and case-insensitive, 1 typo in words of 4–7 letters and 2 from 8 (none in numbers), every query word must match, exact before typo and title before subtitle before body, 50 results, highlight segments. No Postgres search and no dependencies. |
| `src/lib/storage.ts` | All persistence. Supabase when both env vars exist, otherwise `data/local-store.json`. In production, missing env vars throw instead of using the local file. Supabase errors throw; there are no fallbacks to `user_feedback_log`. Every function has both branches. Functions that read or write a journal's data take `journalId` first and query through `journalTable`, which adds the filter and the owner; locally each journal has its own file. `pruneOldEditions`, `sumSeenVideoSeconds` and `countArticleFeedback` cover every journal on purpose. Includes the login throttle (`beginAuthAttempt`, `refundAuthAttempt`). |
| `src/lib/auth.ts` | Passphrase gate, required in production (fails closed): HMAC cookie `mp_session`, 30 days. `getClientIpBucket()` builds the hashed per-IP bucket for the login throttle. |
| `supabase/migrations/` | Timestamped idempotent SQL migrations, applied by Supabase on merge to `main`. Each file says what it does. Section 6 says how to write them. |
| `src/lib/types.ts` | Domain types (`Article`, `Edition`, `TopicPreference`, `RepoCheckpoint`, `ArticleSurveyFeedback`, `EditionLogEntry`). |
| `src/app/page.tsx` | Dynamic server page; passes initial data to `NewspaperApp`. |
| `src/app/api/generate/route.ts` | Web refresh, auto-catch-up and external triggers with `Authorization: Bearer <CRON_SECRET>` (full mode with the web deadlines, `maxDuration = 300`). |
| `src/app/api/{edition,article-feedback,article-like,article-save,logs,preferences,auth}/route.ts` | Read editions, save ratings, like/unlike and save/unsave articles (`GET ?ids=` max 100, `POST` validated with zod, both check the session), read logs, edit preferences (including `DELETE` of a topic), log in/out. |
| `src/app/api/search/route.ts` | Session-checked `GET`: every stored article (paginated read) and the saved ids, `no-store`. Vercel caps a non-streamed response at 4.5 MB (vercel.com/docs/functions/limitations); at about 3 KB per article that is near 1,400 articles, so raising retention needs streaming or pagination here. |
| `src/app/api/repos/route.ts` | Session-checked `GET`/`POST {url}`/`DELETE {repoKey}` for the watched repos. Supabase never re-seeds an empty `tracked_repos`; the migration seeds it. |
| `src/app/api/newsletters/route.ts` | Session-checked list of sources, slot and last 10 emails; `POST`/`PATCH`/`DELETE` edit them. |
| `src/app/api/newsletters/inbound/route.ts` | Webhook that stores one email in `newsletter_inbox`. Bearer `NEWSLETTER_WEBHOOK_SECRET`. |
| `src/app/api/health/edition/route.ts` | 200 if today's edition for `?slot=` exists, 503 if not. Bearer `CRON_SECRET`. |
| `src/app/api/youtube-channels/route.ts` | Session-checked `GET`/`POST {input}`/`PATCH {channelId, status}`/`DELETE {channelId}` for the followed channels. The pasted text is parsed, never fetched. |
| `src/app/api/counters/route.ts` | Session-checked. `GET`: every header counter in one response, cached 5 min in the reader's browser (30 s while a counter has no value). `POST` adds one of the reader's own (max 6), `DELETE` removes any counter and `PATCH` adds a removed built-in one back. `page.tsx` lists them without values; the client reads the values. `custom/route.ts` lists them without values and, with `POST {url}`, the numbers of a page. |
| `src/app/api/experiments/route.ts`, `src/app/api/experiments/[id]/route.ts` | Session-checked. `GET` returns the enabled experiments and their data for `?editionId=`, `PATCH {id, on}` switches one, and `POST` to an id runs one of its actions. |
| `src/components/NewspaperApp.tsx` | Main UI composition: owns the auth, section, modal and error state and wires the pieces below. |
| `src/components/newspaper/` | Pieces of the main UI. Hooks: `useTheme`, `useEditions` (edition loading), `useArticleMarks` (likes and saves, with the `pendingRef`/`touchedRef` race guards), `useCounters` (header counters), `useCoverImage` (card cover that falls back to the inline images when it fails to load), `useGenerateNow`, `useAutoCatchUp`. `useTheme` also owns the secondary color (`mp_accent` in `localStorage`, `data-accent` on `<html>`, presets in `src/lib/theme.ts` and `globals.css`), which replaces the `--accent` family. Components: `Header` (masthead, counters, theme switcher), `SectionFilterBar`, `EditionBar`, `EmptyState`, `LeadArticleCard`, `ArticleCard`, `MarkButton` (heart and bookmark). The "Guardadas" chip filters the selected edition and its section counters; it is not kept across reloads. `types.ts` holds `InitialData`. |
| `src/components/experiments/` | Browser side of the experiments, one file each: a cover around the front page, a notice above and an extra below the text in the article reader, and settings under its switch. `drawArticle` changes how an article reads without touching the stored one; the search box always shows the stored text. |
| `src/components/ArticleModal.tsx` | Article reader, sources, YouTube embeds, 1–5 survey. |
| `src/components/SearchModal.tsx` | Search dialog (header magnifier or `/`). Loads `/api/search` on each opening and opens a result in `ArticleModal` on top of itself. |
| `src/components/useDialog.ts` | Escape, focus trap and scroll lock for every overlay. With several open, only the last one reacts to the keyboard. |
| `src/components/Collapsible.tsx` | Cuts long lists in "Preferencias" with a fade and a "Mostrar todo" button; short ones show whole. Entry animations are CSS classes at the end of `globals.css`, off with reduced motion. |
| `src/components/MarkdownRenderer.tsx` | Hand-written Markdown → React elements. No raw HTML. |
| `src/components/YouTubeChannels.tsx` | Channel list of the "Preferencias" drawer (avatar, active switch, delete). |
| `src/components/{PreferencesPanel,LogsModal,PinGate}.tsx` | "Preferencias" drawer (includes the secondary color swatches), logs viewer, passphrase form. |
| `scripts/generate-edition.ts` | CLI and Actions entry point (full mode). |
| `scripts/seed-local-store.ts` | Writes production editions and articles into `data/local-store.json` from a JSON dump; its header has the read-only query. Replaces only `editions` and `articles`. |
| `scripts/prune-editions.ts` | Retention cleanup (`pruneOldEditions` in `storage.ts`). Dry run by default, deletes only with `--apply`. Runs at the end of `daily-editions.yml`. |
| `.github/workflows/ci.yml` | `npm ci`, `tsc --noEmit`, `npm test` and `build` on every PR into `main`. No secrets: the build doesn't need env vars. |
| `.github/workflows/daily-editions.yml` | Schedule + `workflow_dispatch` (`morning`, `evening`, `manual`). |
| `supabase/schema.sql` | Full idempotent schema for a fresh install, pasted by hand into the Supabase SQL editor. |
| `.agents/skills/` | Project skills (`supabase-postgres-best-practices`). |
| `docs/AUDIT.md` | Audit of known problems (Spanish), with evidence and proposed fixes. |

## 5. Invariants (do not break these)

### Gemini quota
1. Send every Gemini call through `GeminiRpmLimiter` (11 calls and 230k estimated input tokens per 62 s, `src/lib/gemini-limiter.ts`), one instance per model because the limits are per model. `preference-updater.ts` uses its own module-level instance (one per server process), so its calls don't count against the edition's window.
2. The limiter lives in memory, per `generateFullEdition` call. Two runs at the same time (Actions plus a web refresh, or two lambdas) each get their own window against one shared project quota. Don't add new parallel generation paths.
3. Call counts: a full edition, from Actions or the web, makes 14–19 calls (repo calls `ceil(repos/3)` plus one per section batch). A quick edition (CLI `--quick` only) makes 7–8. Each section batch and repo chunk makes at most 3 calls in full mode and 2 in quick mode. All but the last go to `GEMINI_MODEL` (so 2 in full mode, 1 in quick mode) and the last one to `GEMINI_VIDEO_MODEL`, through that model's limiter, which the video phase shares. After a 503 the retry on `GEMINI_MODEL` waits 15 s, so quick mode, with a single primary attempt, goes straight to the fallback. A failed repo chunk still gets its checkpoints saved with the edition: the next edition retries a repo only while its activity is under 72 h old. `edition_logs.steps` ("Redactando en N lotes") counts tasks, not attempts, and retries are not logged. A batch that ends without an `articles` list for a reason other than the deadline is lost: the log gets an "Aviso: ..." step with the count and the edition is marked `partial`. Another step counts the batches the fallback model rescued. An empty `articles` list is a valid answer, not a loss.
3a. Full mode adds the video phase to the `morning` slot only (not `evening`, `manual` or `--quick`): one call per segment of at most 30 minutes (so 1 or 2 per video, first hour only), repeated on `GEMINI_MODEL` after a 400, 404 or 503 from the video model, plus 0 or 1 text call for up to 10 videos that fall back to their description. Video calls get one attempt per model, and a 429 from one stops the phase. A video Gemini watched in part is always recorded in `youtube_seen_videos` with those seconds. There is no cap on videos per edition: the deadline, the token window and 8 hours of video per day (the free tier's YouTube limit, counted in `youtube_seen_videos` since midnight Pacific) bound it. Unverified: whether a failed video request counts against the 8 hours. The deadline is the web Gemini deadline; in a scheduled run, 30 s before publishing (3 minutes when already late, never later than 60 s before the web catch-up at 06:35); and 15 minutes in a run started more than 45 minutes early. Nothing starts with less than 30 s left. Videos that don't fit stay unrecorded and the next morning edition takes them if they are still inside the window. `edition_logs.steps` gets one "YouTube: ..." line.
3b. Full mode adds the newsletter phase to its configured slot: one call per 5 pending emails, at most 3 with retries. No emails, no calls.
4. Unverified: the free-tier limits for `gemini-3.5-flash-lite`. Google's rate-limit page no longer lists them; read the real numbers in the AI Studio dashboard. Limits are per project, and the daily quota resets at midnight Pacific time.
5. Don't switch models or enable the `googleSearch` grounding tool without checking the quota first. Grounding returns 429 on the free tier.

### Time limits
6. `/api/generate` is the only route with `maxDuration = 300`; it runs full mode (invariant 8) with `webDeadline: true`, which adds two deadlines: a soft one at run start + 255 s (`WEB_SOFT_DEADLINE_MS`) and a Gemini one at run start + 240 s (`WEB_GEMINI_DEADLINE_MS`, which leaves room for the ~13 s repo link verification and the save). `generateJsonWithGemini` takes that absolute `deadlineMs` (`geminiDeadlineMs`) and makes no call, retry or limiter wait that would start with less than `MIN_GEMINI_WINDOW_MS` (6 s) left; skipped repo chunks and skipped section batches mark the edition `partial`. Both kinds of batch get the same deadline. The soft deadline is checked only between tasks, and `edition_logs` is written only at the end, so a timeout leaves no log.
7. Fluid compute is on for this Vercel project (the maintainer checked it), so Hobby allows up to 300 s (vercel.com/docs/functions/configuring-functions/duration). There is no `vercel.json`; `maxDuration` in the route is the only place that sets it. Keep `WEB_GEMINI_DEADLINE_MS` and `WEB_SOFT_DEADLINE_MS` below it, and change them together with it.
8. Full mode (Actions, the web route and the CLI without `--quick`): `targetMaxTotal 50`, `maxBatches 18`, `concurrency 2`, Gemini timeout 28 s for section batches and 26 s for the repo batch, 3 attempts. Real Actions runs take 82–89 s and publish 25–29 articles; Actions runs and the CLI without `--quick` have no deadlines. Quick mode (CLI `--quick` only): `targetMaxTotal 25`, `articlesPerBatch 5`, `maxBatches 7`, `concurrency 4`, Gemini timeout 18 s and 2 attempts for both kinds of batch, same deadlines as the web.

### Editions and slots
9. Slots are `morning` (06:30 Madrid), `evening` (18:40) and `manual` (any number per day). `edition_date` is the Europe/Madrid calendar date as a Postgres `date`. For `morning`/`evening` it is the date when the run started, so a run that crosses midnight keeps the date it was launched for; `manual` uses the date when it finished.
9a. Scheduled editions from the script (Actions or CLI `morning`/`evening`) start early and publish on the hour: `generateFullEdition` gets `publishNotBefore` and, once the articles are written, waits until then before saving, so `publishedAt`, `created_at` and the title carry the real time. A late run saves at once, and so does a run more than 45 min early (`MAX_PUBLISH_WAIT_MS`, a hand-made dispatch). `timeout-minutes` (60) in `daily-editions.yml` must stay above that cap plus the run itself. The wait counts in `edition_logs.durationMs`. `/api/generate` never waits.
10. `(edition_date, slot)` dedup for `morning`/`evening` is a check before generating in two places, `scripts/generate-edition.ts` and `src/app/api/generate/route.ts`, backed by the partial unique index `uq_editions_scheduled_slot` (`20261203100913_editions_slot_unique.sql`). `saveEditionWithArticles` turns Postgres 23505 (and the same case in the local JSON) into `EditionSlotTakenError`; both places treat it as "already published" (the script exits 0, the route answers 200 with `skipped: true`). Change both together. The client auto-catch-up (`useAutoCatchUp.ts`) only POSTs to `/api/generate` and relies on its check. A losing run still spends its Gemini calls. The auto-catch-up retries a missing slot at most once per hour per browser (`localStorage` cooldown), because a run that yields no articles fails without saving an edition (`saveEditionWithArticles` also refuses an empty list), so the slot stays open. If the articles insert fails, the Supabase branch deletes the edition it just created (by id) so the slot is free to retry. Repo checkpoints are saved only after the edition is saved. `daily-editions.yml` has a `concurrency` group so Actions runs go one after another; a run waiting for its publication time holds it, so later dispatches queue behind it.
11. The schedule (06:30/18:40, Europe/Madrid) is repeated in `daily-editions.yml` (UTC crons plus the `MADRID_HOUR` windows), `src/lib/publish-time.ts` (`PUBLISH_TIMES`), `newspaper/useAutoCatchUp.ts` (catch-up cut-offs at 06:35/18:45, mirrored by `CATCH_UP_DELAY_MS` in `publish-time.ts`), `newspaper/Header.tsx` (header text), `NewspaperApp.tsx` (footer) and the two cron-job.org jobs. Section 8C lists the steps.
11a. Retention: after each Actions run, `pruneOldEditions` deletes editions (and their articles) whose `edition_date` is older than today minus 13 days (14 days, today included), and `edition_logs` whose `finished_at` is older than 30 days, and `youtube_seen_videos` and `newsletter_inbox` rows older than 3 days. The 14 most recent editions are never deleted, and nothing outside `editions`, `articles`, `edition_logs`, `youtube_seen_videos` and `newsletter_inbox` is touched (`article_feedback` and `article_likes` are kept). Deleted editions set `edition_logs.edition_id` to null first, so it works without relying on the FK actions.

### Sections and content
12. Each `slug` in `SECTIONS` needs a matching `sectionSlug` in `SECTION_SEARCH_PLANS`. A section without a plan is skipped silently. Add domain-specific rules to `getSectionDepthRules()`. The exceptions are the sections with `source: "youtube"` or `source: "newsletter"`: they have no plan on purpose, their own phase fills them, and `preference-updater.ts` excludes them from topics.
13. `getTopicPreferences()` seeds defaults only when `topic_preferences` is empty. Changing the defaults does not change an existing database.
14. Keep images isolated per source: `buildArticleMediaFromBundle` must use only `usedSourceIndices`.
15. Article bodies render through `MarkdownRenderer.tsx` as React text. Never add `dangerouslySetInnerHTML` or a Markdown library that outputs raw HTML without a sanitizer; the text comes from an LLM fed with third-party pages.
16. `sourceLinks[].isOfficial` is a hostname match (exact or subdomain) against `OFFICIAL_DOMAIN_HINTS`, and a section article keeps `verificationStatus` "official" only if at least one of its sources has `isOfficial` true; otherwise code downgrades it to "corroborated". Both are still heuristics (any github.com URL counts as official), so don't use them for trust or access decisions. Newsletter articles are always "official", because the source is the email itself.

### Security and data access
17. There is no `middleware.ts`. Each route under `src/app/api/` must call `getSessionJournalId()` itself, answer 401 when it is null and pass the id to `storage.ts`; a new route without it is public. Three routes use a bearer secret instead: `/api/generate` (session, or `CRON_SECRET` for the first journal), `/api/health/edition` (`CRON_SECRET`) and `/api/newsletters/inbound` (`NEWSLETTER_WEBHOOK_SECRET`; it writes to the database).
18. Auth fails closed in production: `getAuthConfig()` in `src/lib/auth.ts` denies every session-cookie login and check unless `APP_PIN` (6+ characters; the throttle below is what makes 6 enough) and `SESSION_SECRET` (32+) are both set; `POST /api/auth` then answers 503. Login attempts are throttled per IP (5 per 15 min) and globally (30 per hour) through `auth_attempts` in Supabase (local JSON without it): the route answers 429 with `Retry-After` when blocked, and 503 ("No se puede comprobar el acceso ahora") when the throttle store fails, so the login fails closed. A correct passphrase refunds its attempt. Changing `APP_PIN` or `SESSION_SECRET` closes the sessions they opened. The `CRON_SECRET` bearer on `/api/generate` keeps working. Outside production, an unset `APP_PIN` leaves every route open and the cookie uses a dev salt. Set both in Vercel, in Production and Preview.
19. Don't put quota-spending or mutating work behind GET with cookie auth. The cookie is `SameSite=Lax`, so cross-site top-level GETs carry it.
20. The service-role key bypasses RLS. `anon` and `authenticated` have no privileges in `public` (`revoke_anon_privileges`), and RLS with no policies on every table is a second layer. `storage.ts` keeps journals apart instead: query their tables only through `journalTable`, and `articles` only through a journal's editions. `storage.test.ts` fails when a request lacks the journal or a new function is not listed in it.
21. Enable RLS on every new table in the same migration. Otherwise the table is readable through the Supabase Data API if a role other than `postgres` (for example a tool that connects as `supabase_admin`) creates it, because only `postgres`'s default privileges were revoked.
22. `fetchRssFeed`, `fetchJsonSafe`, `verifyWebPage`, `verifyImageUrl` and the helpers in `youtube.ts` fetch through `safeFetch` in `src/lib/safe-fetch.ts`, which rejects non-http(s) URLs, blocked names (`localhost`, `.local`, `.internal`, metadata hosts) and private, loopback, link-local, CGNAT, multicast, reserved and documentation IPv4/IPv6 addresses plus the NAT64, 6to4 and SIIT ranges that embed IPv4 (`isPrivateAddress`), resolves DNS and rejects if any address is private, and follows at most 10 redirects itself, re-checking each one. `GITHUB_TOKEN` goes only to hostname `api.github.com`. DNS rebinding between the check and the connect is not covered, so keep user-supplied URLs out of these helpers unless that risk is acceptable. `web-number.ts` accepts it: only a logged-in reader can add a counter link, and the route returns numbers with a few words around them. New fetch helpers for third-party URLs must use `safeFetch`.
23. Any fetch helper must keep its abort timer running until the body is read, and cap the bytes it reads. Use `withAbortTimeout` and `readTextCapped` from `src/lib/http.ts`; do not call `res.text()` or `res.json()` on a third-party response directly.

## 6. Database changes

- Before writing SQL, read `.agents/skills/supabase-postgres-best-practices/SKILL.md` and the matching files in its `references/` folder.
- Put each schema change in `supabase/migrations/<YYYYMMDDHHMMSS>_<descripcion>.sql` (UTC, `date -u +%Y%m%d%H%M%S`). Make it idempotent (`if not exists`, `add column if not exists`, constraints in `DO` blocks). Also update `supabase/schema.sql` so a fresh install matches. In every new function, `revoke execute ... from public, anon, authenticated` and `grant execute ... to service_role` explicitly, as in `auth_attempts`.
- Supabase's GitHub integration applies new files when they reach `main`. Never apply one by hand or with `apply_migration`: a history version without a file fails the deploy. Each file runs in one transaction, so `create index concurrently` fails.
- Vercel deploys while Supabase migrates. A migration the code depends on goes in its own PR, merged first. Check the result in the dashboard under Branches.
- Merging is applying: ask the user before merging a migration that can lose data.
- An applied migration can't be undone automatically; a revert is a new migration. Additive changes (tables, columns, indexes) revert by dropping them. The free plan has no restorable backups, so a migration that drops, deletes, updates rows or changes a type first copies the affected data into `_backup_<yyyymmdd>_<table>` in the same migration (`create table ... as select ...`) and enables RLS on it (invariant 21). Drop those tables in a later migration once the change has held.
- Index every new foreign key column. Prefer `insert ... on conflict` over select-then-insert.
- `article_feedback.article_id` and `article_likes.article_id` are `text` with no foreign key, so ratings and likes survive when old articles are deleted. Keep it that way: retention (`pruneOldEditions`) never touches them. Likes feed `learning.ts` as a positive signal (last 14 days only, read by `listRecentLikes` and `countRecentArticlesBySection` in `storage.ts`) and cost no Gemini calls.
- `article_saves.article_id` is also `text` with no foreign key. Retention doesn't prune its rows, but a saved article disappears from the UI with its edition. Saves don't feed `learning.ts`.
- Every function in `storage.ts` has a Supabase branch and a local-JSON branch; change both or remove the local one deliberately.

## 7. Multi-user target (in progress)

Built: the `journals` table, `journal_id` on every table except `articles` and `auth_attempts`, the `journalId` parameter in `storage.ts` and generation, and the session of each journal (`session.ts`): the passphrase picks the journal, the cookie is `journalId.expiry.sessionVersion.HMAC`, and raising `session_version` closes its sessions. `APP_PIN` opens the first journal until it has its own passphrase. Issue #18 has the plan and the order of what is left.

Code that blocks multi-user today:
- The global unique and primary keys (such as `topic_preferences.label`) still exist next to the per-journal ones, and `journal_id` still defaults to the first journal.
- Nothing creates a second journal or gives one a passphrase yet.
- Scheduled generation, `/api/health/edition` and the newsletter webhook only cover `FIRST_JOURNAL_ID`.
- Sections, search plans, depth rules and tracked repos are code constants, and the client imports them.
- One process generates one edition.

Agreed direction:
- A `journals` table holds name, scrypt salt and hash from `node:crypto`, and `session_version`.
- Per-journal `sections` and `tracked_repos` tables are seeded from today's constants.
- `journal_id` goes on every table, with composite unique keys.
- A partial unique index on `(journal_id, edition_date, slot)` covers `morning`/`evening`.
- Login throttling is built (`auth_attempts` table, per-IP and global buckets, no `journal_id` because the passphrase picks the journal). Keep it in front of the journal lookup.
- Scheduled generation loops over journals sequentially in one Actions process, with one shared limiter.
- Existing data migrates to the first journal.

`docs/AUDIT.md` has the full proposal and the migration order. Get it confirmed before implementing.

## 8. Playbooks

### A. Change sections, topics or feeds
1. Edit `SECTIONS` and `getDefaultTopicPreferences()` in `src/lib/profile.ts`.
2. Update `SECTION_SEARCH_PLANS` and `getSectionDepthRules()` in `src/lib/news-generator.ts`.
3. Test each new feed URL for HTTP 200 first, and check that its article pages pass `verifyWebPage`; some sites serve the feed and block the pages, or block cloud IPs. Keep Bing queries to a few words and check them with `searchBingNews`: long ones often return nothing.
4. For broad feeds that cover many topics, use `filteredRssFeeds: [{ url, keywords, sourceLabel }]` instead of `extraRssUrls`.
5. Tell the user to refresh `topic_preferences` in Supabase if the defaults changed (invariant 13).

### B. Change the YouTube summaries
1. Channels live in `youtube_channels`; readers add, mute and delete them in "Preferencias". Nothing in code lists them.
2. Candidates are the Atom-feed videos of the last 48 h that are not in `youtube_seen_videos`, without Shorts, live streams or scheduled premieres, oldest first.
3. Gemini watches each video through `fileData` at low media resolution (about 100 tokens per second). `<media:description>` is the fallback for a video Gemini cannot answer about. Without `YOUTUBE_API_KEY`, or when `videos.list` fails, the whole phase is skipped and nothing is recorded.
4. Count any new call against the quota (invariant 3a).

### C. Change the publication schedule
1. In `.github/workflows/daily-editions.yml`, change the UTC cron hours (CET = UTC+1, CEST = UTC+2) and the `MADRID_HOUR` windows, and in `src/lib/publish-time.ts` change `PUBLISH_TIMES`. Crons and cron-job.org jobs start 40 minutes before the morning slot (the video phase) and 15 minutes before the evening one; the morning window in the workflow opens at 05:45.
2. In `src/components/newspaper/useAutoCatchUp.ts`, change the catch-up cut-offs (`slotStartMins`); in `newspaper/Header.tsx`, the header subtitle; in `NewspaperApp.tsx`, the footer.
3. Tell the user to move both cron-job.org jobs; they fire `workflow_dispatch` at 05:50 and 18:25. Also move the two alert jobs that call `/api/health/edition` (07:30 and 19:30) so they stay about an hour after each slot.
4. GitHub disables `schedule` triggers after 60 days without activity in a public repo. The cron-job.org dispatch is the real trigger.

### D. Add a built-in header counter
Readers add simple ones in "Preferencias"; this is for sources that need code.
Add an entry to `COUNTERS` in `src/lib/counters.ts` with its `read` function. The route and the header take it from there. Read the source with `fetchJsonSafe`, or with `safeFetch` inside `withAbortTimeout` (8 s or less), and return `value: null` when it can't be read.

### E. Build an experiment
1. Fill in its two files, `src/lib/experiments/<id>.ts` and `src/components/experiments/<Id>.tsx`, and set `ready: true` in `catalog.ts`. Everything specific to it stays in those files or in new ones, so two experiments never touch the same lines.
2. Keep its state in `loadState`/`saveState`, one JSON value per journal. Read it defensively: an older version of the code may have written it.
3. `read` runs on every page load, so it only reads the database. Gemini goes in the generation hooks or in `act`, with a fallback for a null answer.
4. Opinion, fiction and games carry a visible label, and never change the facts of an article without saying so. The mole is the only one that publishes a false figure: the lie lives in its state and is applied by `drawArticle` in the browser, so the database keeps the truth. `mole-figures.ts` decides which figures are harmless; when in doubt, leave them out.
5. It must do something on editions that already exist, because a preview has no new edition to show.

## 9. Before you say you're done

1. Run `npx tsc --noEmit` and show its exit code. Run `npm run build` too for the build-only cases in rule 5 of "Implementer subagents", whoever implements; otherwise CI's build on the PR is the check.
2. If you changed generation, say how many Gemini calls per edition the change adds or removes.
3. If you changed the schema, include the migration file and say whether it must merge before the code that uses it.
4. If you added a route, say whether it checks the session.
5. Update this file when you change something it describes.
6. If you changed the UI, check it in a browser at desktop and mobile width; every feature must work on mobile. Without Supabase vars, `npm run dev` reads `data/local-store.json`, so seed it first (`seed:local`). Then take screenshots, for example `npx playwright screenshot --viewport-size=1280,900 --wait-for-timeout=4000 http://localhost:3000 desk.png` and the same with `--device="Pixel 7"` instead of the viewport. Look for horizontal scroll, overlapping or cut-off elements, and controls too small to tap. Ignore the round "N" button: it is the Next.js dev indicator.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

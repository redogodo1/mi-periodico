-- Journals (#18): one row per reader, and an owner on every table. Additive: existing rows go to the first journal.

set local lock_timeout = '5s';

create table if not exists public.journals (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  -- All three null: the journal opens with APP_PIN. Only the first journal may be like that.
  passphrase_salt text,
  passphrase_hash text,
  kdf             text,
  session_version integer not null default 1 check (session_version > 0),
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  constraint journals_passphrase_complete check (
    num_nonnulls(passphrase_salt, passphrase_hash, kdf) = 3
    or (num_nonnulls(passphrase_salt, passphrase_hash, kdf) = 0
        and id = '00000000-0000-4000-8000-000000000001')
  )
);

alter table public.journals enable row level security;
revoke all on table public.journals from anon, authenticated;
grant all on table public.journals to service_role;

-- The read-only auditor role bypasses RLS and gets SELECT on new tables: keep the hashes out of it.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'auditor') then
    revoke all on table public.journals from auditor;
  end if;
end $$;

insert into public.journals (id, name) values
  ('00000000-0000-4000-8000-000000000001', 'El Diario Personal')
on conflict (id) do nothing;

-- The default keeps the code that knows nothing about journals working; a later migration drops it.
do $$
declare
  t text;
begin
  foreach t in array array[
    'editions', 'topic_preferences', 'repo_checkpoints', 'user_feedback_log',
    'article_feedback', 'article_likes', 'article_saves', 'edition_logs',
    'tracked_repos', 'youtube_channels', 'youtube_seen_videos',
    'newsletter_sources', 'newsletter_inbox', 'app_settings'
  ] loop
    execute format(
      'alter table public.%I add column if not exists journal_id uuid not null
         default ''00000000-0000-4000-8000-000000000001'' references public.journals (id)', t);
  end loop;
end $$;

-- Per-journal keys, next to the global ones that today's upserts still use.
create unique index if not exists uq_editions_journal_slot
  on public.editions (journal_id, edition_date, slot) where slot in ('morning', 'evening');
create unique index if not exists uq_topic_preferences_journal on public.topic_preferences (journal_id, label);
create unique index if not exists uq_repo_checkpoints_journal on public.repo_checkpoints (journal_id, repo_key);
create unique index if not exists uq_tracked_repos_journal on public.tracked_repos (journal_id, repo_key);
create unique index if not exists uq_article_feedback_journal on public.article_feedback (journal_id, article_id);
create unique index if not exists uq_article_likes_journal on public.article_likes (journal_id, article_id);
create unique index if not exists uq_article_saves_journal on public.article_saves (journal_id, article_id);
create unique index if not exists uq_youtube_channels_journal on public.youtube_channels (journal_id, channel_id);
create unique index if not exists uq_youtube_seen_videos_journal on public.youtube_seen_videos (journal_id, video_id);
create unique index if not exists uq_newsletter_sources_journal on public.newsletter_sources (journal_id, id);
create unique index if not exists uq_newsletter_inbox_journal on public.newsletter_inbox (journal_id, dedupe_key);
create unique index if not exists uq_app_settings_journal on public.app_settings (journal_id, key);

-- The foreign keys that no unique index above covers.
create index if not exists idx_editions_journal on public.editions (journal_id, created_at desc);
create index if not exists idx_user_feedback_log_journal on public.user_feedback_log (journal_id, created_at desc);
create index if not exists idx_edition_logs_journal on public.edition_logs (journal_id, finished_at desc);

notify pgrst, 'reload schema';

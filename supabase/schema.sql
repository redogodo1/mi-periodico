-- Ejecuta este SQL completo una sola vez en Supabase -> SQL Editor -> New Query

create table if not exists editions (
  id uuid primary key default gen_random_uuid(),
  slot text not null check (slot in ('morning', 'evening', 'manual')),
  edition_date date not null,
  title text not null,
  summary text not null default '',
  anyps5_percent numeric(5,2),
  anyps5_updated_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_editions_created_at on editions (created_at desc);

-- One morning/evening edition per Madrid date; 'manual' editions can repeat.
create unique index if not exists uq_editions_scheduled_slot
  on editions (edition_date, slot)
  where slot in ('morning', 'evening');

create table if not exists articles (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references editions(id) on delete cascade,
  section_slug text not null,
  section_name text not null,
  title text not null,
  subtitle text not null,
  body_markdown text not null,
  word_count integer not null default 0,
  verification_status text not null check (verification_status in ('official', 'corroborated', 'rumor', 'repo_update')),
  verification_note text not null default '',
  cover_image_url text not null default '',
  inline_images jsonb not null default '[]'::jsonb,
  youtube_videos jsonb not null default '[]'::jsonb,
  source_links jsonb not null default '[]'::jsonb,
  repo_key text,
  importance integer not null default 5,
  published_at timestamptz not null default now()
);

create index if not exists idx_articles_edition_id on articles (edition_id);
create index if not exists idx_articles_section_slug on articles (section_slug);

create table if not exists topic_preferences (
  id uuid primary key default gen_random_uuid(),
  label text not null unique,
  section_slug text not null,
  status text not null check (status in ('active', 'muted')) default 'active',
  priority text not null check (priority in ('must_track', 'high', 'normal', 'low')) default 'normal',
  note text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists repo_checkpoints (
  repo_key text primary key,
  platform text not null check (platform in ('github', 'forgejo')),
  owner text not null,
  repo text not null,
  base_url text not null,
  last_release_tag text,
  last_commit_sha text,
  last_commit_title text,
  anyps5_percent numeric(5,2),
  last_checked_at timestamptz not null default now()
);

create table if not exists user_feedback_log (
  id uuid primary key default gen_random_uuid(),
  user_message text not null,
  applied_changes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists article_feedback (
  id uuid primary key default gen_random_uuid(),
  article_id text not null unique,
  section_slug text not null,
  section_name text not null default '',
  article_title text not null default '',
  interest_score integer not null check (interest_score between 1 and 5),
  liked_score integer not null check (liked_score between 1 and 5),
  depth_score integer not null check (depth_score between 1 and 5),
  novelty_score integer not null check (novelty_score between 1 and 5),
  comment text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_article_feedback_section on article_feedback (section_slug, created_at desc);

-- Likes on articles (#53). Also in supabase/migrations/20261203124310_article_likes.sql.
create table if not exists article_likes (
  article_id text primary key,
  section_slug text not null,
  article_title text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists edition_logs (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid references editions(id) on delete set null,
  slot text not null check (slot in ('morning', 'evening', 'manual')),
  source text not null default 'web_manual',
  status text not null check (status in ('success', 'partial', 'error')),
  started_at timestamptz not null,
  finished_at timestamptz not null default now(),
  duration_ms integer not null default 0,
  articles_count integer not null default 0,
  repo_updates integer not null default 0,
  web_articles integer not null default 0,
  steps jsonb not null default '[]'::jsonb,
  error_message text
);

create index if not exists idx_edition_logs_finished_at on edition_logs (finished_at desc);

alter table editions enable row level security;
alter table articles enable row level security;
-- Watched repos (#59). Also in supabase/migrations/20261203150950_tracked_repos.sql.
create table if not exists tracked_repos (
  repo_key    text primary key,
  platform    text not null check (platform in ('github', 'forgejo')),
  owner       text not null,
  repo        text not null,
  base_url    text not null,
  html_url    text not null,
  description text not null default '',
  badge_url   text,
  created_at  timestamptz not null default now()
);

insert into tracked_repos (repo_key, platform, owner, repo, base_url, html_url, description, badge_url) values
  ('valentderah/totk-pc-recomp', 'github', 'valentderah', 'totk-pc-recomp', 'https://api.github.com', 'https://github.com/valentderah/totk-pc-recomp', 'Recompilación estática de Zelda: Tears of the Kingdom para PC (Windows/Linux x86-64 con Vulkan).', null),
  ('boykopovar/AnyPS5', 'github', 'boykopovar', 'AnyPS5', 'https://api.github.com', 'https://github.com/boykopovar/AnyPS5', 'Herramienta de portado automático de ejecutables de PS5 a Linux, Windows y macOS.', 'https://boykopovar.github.io/AnyPS5/badge-libraries.svg'),
  ('Revivedx/SavageWindRecomp', 'github', 'Revivedx', 'SavageWindRecomp', 'https://api.github.com', 'https://github.com/Revivedx/SavageWindRecomp', 'Recompilación estática de Zelda: Breath of the Wild (Switch v1.9.0) para Windows y Linux.', null),
  ('zortos293/Lichii', 'github', 'zortos293', 'Lichii', 'https://api.github.com', 'https://github.com/zortos293/Lichii', 'Emulador experimental de Nintendo Switch 2.', null),
  ('Marvisak/VIctory', 'github', 'Marvisak', 'VIctory', 'https://api.github.com', 'https://github.com/Marvisak/VIctory', 'Proyecto experimental para ejecutar GTA VI en PC.', null),
  ('MagicBeanDev/Longshot', 'forgejo', 'MagicBeanDev', 'Longshot', 'https://git.magicbean.dev/api/v1', 'https://git.magicbean.dev/MagicBeanDev/Longshot', 'Recompilación nativa en Windows y Linux sin emulador (continuación de Hookshot).', null)
on conflict (repo_key) do nothing;

alter table topic_preferences enable row level security;
alter table repo_checkpoints enable row level security;
alter table tracked_repos enable row level security;
alter table user_feedback_log enable row level security;
alter table article_feedback enable row level security;
alter table article_likes enable row level security;
alter table edition_logs enable row level security;

-- Login throttling (#25). Also in supabase/migrations/20261202234113_auth_attempts.sql.
create table if not exists public.auth_attempts (
  bucket       text primary key,                 -- 'global' or 'ip:<hmac>'
  window_start timestamptz not null default now(),
  failures     integer     not null default 0 check (failures >= 0),
  updated_at   timestamptz not null default now()
);

create index if not exists idx_auth_attempts_updated_at
  on public.auth_attempts (updated_at);

-- RLS on, no policies: only service_role (which bypasses RLS) can touch it.
alter table public.auth_attempts enable row level security;

-- Counts one attempt for the IP bucket and, if the IP is not blocked, for the
-- global bucket; a global block gives the IP attempt back. Returns whether the attempt may proceed and, if not, how many
-- seconds until the blocking window ends. One round trip, atomic per row.
create or replace function public.auth_attempt_begin(
  p_ip_bucket     text,
  p_ip_limit      integer  default 5,
  p_ip_window     interval default interval '15 minutes',
  p_global_limit  integer  default 30,
  p_global_window interval default interval '1 hour'
)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_now   timestamptz := now();
  v_count integer;
  v_start timestamptz;
begin
  -- Cleanup without cron: the table stays tiny.
  delete from public.auth_attempts
  where updated_at < v_now - interval '1 day';

  -- IP bucket. SET expressions read the old row, so both CASEs see the old window_start.
  insert into public.auth_attempts as a (bucket, window_start, failures, updated_at)
  values (p_ip_bucket, v_now, 1, v_now)
  on conflict (bucket) do update set
    failures     = case when a.window_start <= v_now - p_ip_window then 1 else a.failures + 1 end,
    window_start = case when a.window_start <= v_now - p_ip_window then v_now else a.window_start end,
    updated_at   = v_now
  returning a.failures, a.window_start into v_count, v_start;

  if v_count > p_ip_limit then
    return query select false,
      greatest(1, ceil(extract(epoch from (v_start + p_ip_window - v_now))))::integer;
    return;
  end if;

  -- Global bucket, only reached when the IP is not blocked.
  insert into public.auth_attempts as a (bucket, window_start, failures, updated_at)
  values ('global', v_now, 1, v_now)
  on conflict (bucket) do update set
    failures     = case when a.window_start <= v_now - p_global_window then 1 else a.failures + 1 end,
    window_start = case when a.window_start <= v_now - p_global_window then v_now else a.window_start end,
    updated_at   = v_now
  returning a.failures, a.window_start into v_count, v_start;

  if v_count > p_global_limit then
    update public.auth_attempts
    set failures = greatest(failures - 1, 0)
    where bucket = p_ip_bucket;
    return query select false,
      greatest(1, ceil(extract(epoch from (v_start + p_global_window - v_now))))::integer;
    return;
  end if;

  return query select true, 0;
end;
$$;

-- Gives back the attempt of a successful login. Never resets to zero (see #18).
create or replace function public.auth_attempt_refund(p_ip_bucket text)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.auth_attempts
  set failures = greatest(failures - 1, 0), updated_at = now()
  where bucket in (p_ip_bucket, 'global');
$$;

-- Explicit per function, so this file works even before the default-privilege revoke below.
revoke execute on function public.auth_attempt_begin(text, integer, interval, integer, interval)
  from public, anon, authenticated;
revoke execute on function public.auth_attempt_refund(text)
  from public, anon, authenticated;
grant execute on function public.auth_attempt_begin(text, integer, interval, integer, interval)
  to service_role;
grant execute on function public.auth_attempt_refund(text)
  to service_role;

-- Privileges (#46). Also in supabase/migrations/20261203104854_revoke_anon_privileges.sql.
-- The app only uses service_role (server-side), which keeps its grants and bypasses RLS.

-- Existing objects.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- Keep server-side access explicit (Supabase already grants this by default).
grant all     on all tables    in schema public to service_role;
grant all     on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Future objects created by postgres (the SQL editor role) in public.
alter default privileges for role postgres in schema public revoke all on tables    from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
-- PUBLIC's EXECUTE on new functions is a global default: it cannot be revoked per schema.
-- This also affects functions postgres creates in other schemas.
alter default privileges for role postgres revoke execute on functions from public;

-- Refresh the Data API schema cache (harmless if nothing changed).
notify pgrst, 'reload schema';

comment on table public.tracked_repos is 'Watched GitHub/Forgejo repositories.';

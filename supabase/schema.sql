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

-- Saved articles (#78). Also in supabase/migrations/20261207230301_article_saves.sql.
create table if not exists article_saves (
  article_id text primary key,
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
alter table article_saves enable row level security;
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

-- YouTube channels and processed videos (#19). Also in supabase/migrations/20261207202311_youtube_channels.sql.
create table if not exists public.youtube_channels (
  channel_id text primary key check (channel_id ~ '^UC[A-Za-z0-9_-]{22}$'),
  name       text not null,
  avatar_url text not null default '',
  status     text not null default 'active' check (status in ('active', 'muted')),
  created_at timestamptz not null default now()
);

-- Processed videos, so none is paid to Gemini twice. No foreign key: a row outlives its channel.
create table if not exists public.youtube_seen_videos (
  video_id          text primary key,
  channel_id        text not null,
  outcome           text not null check (outcome in ('article', 'merged', 'skipped', 'description')),
  seconds_processed integer not null default 0 check (seconds_processed >= 0),
  processed_at      timestamptz not null default now()
);

create index if not exists idx_youtube_seen_videos_processed_at
  on public.youtube_seen_videos (processed_at);

alter table public.youtube_channels enable row level security;
alter table public.youtube_seen_videos enable row level security;

insert into public.youtube_channels (channel_id, name, avatar_url) values
  ('UCam8T03EOFBsNdR0thrFHdQ', 'VEGETTA777', 'https://yt3.ggpht.com/hHrNKyAZYQuWOeu4ta8bkV12DXH7ytaR1HOaC3MTUcT9rLjuut-AZs909zoC0s3pgCUJKUgGhw=s240-c-k-c0x00ffffff-no-rj'),
  ('UC8rNKrqBxJqL9izOOMxBJtw', 'Willyrex', 'https://yt3.ggpht.com/Oh9q_h3hZNr2srimziqlG6zJ1mLrznLMWBMQngre-sUIJj8e40teHcDL-5qyVLZr6sTeF-Tz2Q=s240-c-k-c0x00ffffff-no-rj'),
  ('UCHIwQiZhIn6fm5b_IilqBbQ', 'DaniRep | +6 Vídeos Diarios De GTA 5 Online!', 'https://yt3.ggpht.com/ytc/AIdro_kIu-7ckeZ7G_crrA5-OIa9DKwOBnKM7fdNXB47gYKsOuk=s240-c-k-c0x00ffffff-no-rj'),
  ('UCXtxgWwk55kVJo9lCCZRdmg', 'Veritasium en español', 'https://yt3.ggpht.com/eEzOCQszM2PCifAaJlJhjRsewotTEIqDdqt9YN4qS2Y-JldCdUMHW19ULcIqd-3WvQi70qvENqU=s240-c-k-c0x00ffffff-no-rj'),
  ('UCMiJRAwDNSNzuYeN2uWa0pA', 'Mrwhosetheboss', 'https://yt3.ggpht.com/QFI5OsUuSRHV-YpwksnVqpqWC19gjU55smnxPzLVU5Y5ohqKIkxq21nV_VfBJhvanYeMBot21A=s240-c-k-c0x00ffffff-no-rj'),
  ('UCbrSe4uBIeqJweOYnJAOsrw', 'EverythingProfessor', 'https://yt3.ggpht.com/PVwMkne1VXtCkmz8p-yHAxfLWi1TPu9lXeInYatfa6sr_nN5Q4gnIQSteRjMn4VrrSMalZcF=s240-c-k-c0x00ffffff-no-rj'),
  ('UCY1kMZp36IQSyNx_9h4mpCg', 'Mark Rober', 'https://yt3.ggpht.com/ytc/AIdro_ksXY2REjZ6gYKSgnWT5jC_zT9mX900vyFtVinR8KbHww=s240-c-k-c0x00ffffff-no-rj'),
  ('UCVUhIjFt6RaMYpjjEseoDaA', 'rickyedit', 'https://yt3.ggpht.com/Tj63R3MXV1J3HlUya-zfatXCcSMiq_-RbiXjLNSMf3XgkgL18WuxFuMf8PvlL1XAdv4u06Fk0a0=s240-c-k-c0x00ffffff-no-rj'),
  ('UCaY_-ksFSQtTGk0y1HA_3YQ', 'Ibai', 'https://yt3.ggpht.com/O6lYKqFZx8yaiGmdiiGrYPo8zforsJrxqNdCDfkzeWcqBYO5rOoiCPsZwGWKfyZlNXRUKZI0hQ=s240-c-k-c0x00ffffff-no-rj'),
  ('UCbdSYaPD-lr1kW27UJuk8Pw', 'QuantumFracture', 'https://yt3.ggpht.com/ytc/AIdro_lJpHTSZBbl8uWZMuctVo5UG_Xj7H_haXqIZL2yDsmFkUY=s240-c-k-c0x00ffffff-no-rj'),
  ('UCBJycsmduvYEL83R_U4JriQ', 'Marques Brownlee', 'https://yt3.ggpht.com/qu4TmIaYUlS41-dJ9gZ7DUR3nilvmB5_11i6OKSdvNnBNiyOusZP1bMN6ICnuxtjFBb6ioKgRQ=s240-c-k-c0x00ffffff-no-rj'),
  ('UCBS1NUWY7oC6FFHaXQy4zAA', 'Zach''s Tech Turf', 'https://yt3.ggpht.com/u_qUyuvPxysFAlmVypBaTtXFYW81vbWMAWl0xxjo-K1kP34KEIXj69iOn6ZqoYFBZWPIpEy-bg=s240-c-k-c0x00ffffff-no-rj'),
  ('UCXuqSBlHAE6Xw-yeJA0Tunw', 'Linus Tech Tips', 'https://yt3.ggpht.com/gnvYLhXy8FAlPXZ2RTrkrgj-5kyt0vdE2FUGVOiKGdEZIa-wN5A-7nwZBlWJLzUMmoh1NWAU=s240-c-k-c0x00ffffff-no-rj'),
  ('UC36xmz34q02JYaZYKrMwXng', 'Nate Gentile', 'https://yt3.ggpht.com/bsvlD3rLbbYBhHF75p4BugJ2Z6ZcOU5flR7EY9W304sGomOcUlhipZoVg7SfhpLJV0RGatJlig=s240-c-k-c0x00ffffff-no-rj'),
  ('UChIZGfcnjHI0DG4nweWEduw', 'TechSource', 'https://yt3.ggpht.com/ytc/AIdro_nNPk5oN9DCGwwK82MXb2HdbhjZ_Udhdoapdq_30IgFoA=s240-c-k-c0x00ffffff-no-rj'),
  ('UCQX_MZRCaluNKxkywkLEgfA', 'Date un Vlog', 'https://yt3.ggpht.com/SSwjoANvuIj6vwUl8KDoeZ13WJTkqPbg2dmaVjurBwbcsWWyaBeupnNWaZk6owVkLnJ31gU1Cw=s240-c-k-c0x00ffffff-no-rj'),
  ('UCto7D1L-MiRoOziCXK9uT5Q', 'Let''s Game It Out', 'https://yt3.ggpht.com/ytc/AIdro_nRBG_p61vExRtIGDam4OcTadOi1xwsoZX9sImEJk9f76Y=s240-c-k-c0x00ffffff-no-rj'),
  ('UCdqp0KK_Io7TwK5cJMBvB0Q', 'WhistlinDiesel', 'https://yt3.ggpht.com/0Yzi87lZa_XLsbkrJOC1YRIOS6NWeE9NHO3n8awdpkpLXVApsS2IHCo8D5l8crmpTvZyCYsiAWw=s240-c-k-c0x00ffffff-no-rj'),
  ('UC76hs2bdrebFYvdR-I8bwyw', 'vicesat', 'https://yt3.ggpht.com/ytc/AIdro_nVfXXylpCndbcRsvNxi3XIIUpyrAgI5wsE3vgYZTaC2EU=s240-c-k-c0x00ffffff-no-rj'),
  ('UChBTitDA-6Djchbf265srCA', 'GordoFriki', 'https://yt3.ggpht.com/mWilPCixw0epF4dlpfWcmHnabm6Xb2DZYskw1GvUK67E6lySVHuj6a7WKod3EqtoPqXVaFYUI5k=s240-c-k-c0x00ffffff-no-rj'),
  ('UCKvoBRFqMNqvuSvFBiNadgw', 'IlloJuan', 'https://yt3.ggpht.com/VO3yNFNW_k0E4Wn7cLZUQeyweDvStR9Q_8lNgGFSDJRsq5qEJhDCacmP4Yqp4IDRka-ivLFO=s240-c-k-c0x00ffffff-no-rj'),
  ('UC0N6ZYT8Q9bdQkGrgl9g9Ug', 'Pinwin', 'https://yt3.ggpht.com/WqPywI5cKnI1wt7qTrO3GPlKKDvqizmpNcc9c_gpEHGNgv6TZlHS3QLDcQA8vbQAy8oZI5Qz6Q=s240-c-k-c0x00ffffff-no-rj'),
  ('UCnxubBCPlg0hHdZw_UehrTw', 'Rincón de Varo - Hardware & PC Gaming', 'https://yt3.ggpht.com/ytc/AIdro_kIs2owMY86gIEVSwzUvDM3XpuzfVAe1K_P3acR9fwlyN6_=s240-c-k-c0x00ffffff-no-rj'),
  ('UCeHLJ4KCTC9GT5afsl9DY7A', 'Jorge Marfil', 'https://yt3.ggpht.com/8ZYvGyC7Si6hjafqAkW91zMpqK8yveqtBXirBSL24T5O5nk8hg_N1qMwXyhhtvKphY6W0kaINQ=s240-c-k-c0x00ffffff-no-rj'),
  ('UC7XQcDCPNGjNxy9HeFkqMsg', 'Pol Bertran', 'https://yt3.ggpht.com/9qR665_6QZwyQprE_CPsAvz6teqiVBt3HaTyIXniYF1r1zPGYNhfRA9D0tTN5gt_dIpuYi2O=s240-c-k-c0x00ffffff-no-rj'),
  ('UCXazgXDIYyWH-yXLAkcrFxw', 'elrubiusOMG', 'https://yt3.ggpht.com/ytc/AIdro_ltPeeQY8CUT-owxQBm6QmY9U0XAdT29J9Y97EcwGlW50wT=s240-c-k-c0x00ffffff-no-rj'),
  ('UCcjIvuxmWlS5IEQ0JdPV4Ng', 'Rubius Z', 'https://yt3.ggpht.com/ytc/AIdro_n0Vd8NnC3LfY79I0ddwZ5N-Dw6NYyk7cQxL3t989gGdQ4=s240-c-k-c0x00ffffff-no-rj')
on conflict (channel_id) do nothing;

-- Newsletters (#66). Also in supabase/migrations/20261208173000_newsletters.sql.
create table if not exists public.newsletter_sources (
  id          text primary key,
  name        text not null,
  sender_hint text not null default '',
  status      text not null default 'active' check (status in ('active', 'muted')),
  created_at  timestamptz not null default now()
);

create table if not exists public.newsletter_inbox (
  id           uuid primary key default gen_random_uuid(),
  dedupe_key   text not null unique,
  sender_email text not null,
  sender_name  text not null default '',
  subject      text not null,
  body_text    text not null,
  web_url      text not null default '',
  received_at  timestamptz not null default now(),
  processed_at timestamptz,
  outcome      text check (outcome in ('article', 'skipped'))
);

create index if not exists idx_newsletter_inbox_pending
  on public.newsletter_inbox (received_at)
  where processed_at is null;

create index if not exists idx_newsletter_inbox_received_at
  on public.newsletter_inbox (received_at);

create table if not exists public.app_settings (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);

alter table public.newsletter_sources enable row level security;
alter table public.newsletter_inbox enable row level security;
alter table public.app_settings enable row level security;

insert into public.newsletter_sources (id, name, sender_hint) values
  ('nate-gentile', 'Nate Gentile', 'nategentile.com')
on conflict (id) do nothing;

insert into public.app_settings (key, value) values
  ('newsletter_slot', 'morning')
on conflict (key) do nothing;

-- Journals (#18). Also in supabase/migrations/20261222115140_journals.sql.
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
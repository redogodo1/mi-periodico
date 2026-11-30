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

alter table editions enable row level security;
alter table articles enable row level security;
alter table topic_preferences enable row level security;
alter table repo_checkpoints enable row level security;
alter table user_feedback_log enable row level security;
alter table article_feedback enable row level security;

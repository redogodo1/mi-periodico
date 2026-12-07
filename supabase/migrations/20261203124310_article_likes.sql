-- Likes on articles (#53). Idempotent.
-- Run in the Supabase SQL editor (as postgres) before merging.
-- No foreign key to articles, like article_feedback, so a like survives retention.

create table if not exists public.article_likes (
  article_id    text primary key,
  section_slug  text not null,
  article_title text not null default '',
  created_at    timestamptz not null default now()
);

alter table public.article_likes enable row level security;

revoke all on public.article_likes from anon, authenticated;
grant all on public.article_likes to service_role;

notify pgrst, 'reload schema';

-- Saved articles (#78). No foreign key, like article_likes, so a save survives retention.
create table if not exists public.article_saves (
  article_id text primary key,
  created_at timestamptz not null default now()
);

alter table public.article_saves enable row level security;
revoke all on table public.article_saves from anon, authenticated;
grant all on table public.article_saves to service_role;

-- Newsletters (#66): sources, inbound email inbox, and publish slot setting.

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
revoke all on table public.newsletter_sources from anon, authenticated;
grant all on table public.newsletter_sources to service_role;

alter table public.newsletter_inbox enable row level security;
revoke all on table public.newsletter_inbox from anon, authenticated;
grant all on table public.newsletter_inbox to service_role;

alter table public.app_settings enable row level security;
revoke all on table public.app_settings from anon, authenticated;
grant all on table public.app_settings to service_role;

insert into public.newsletter_sources (id, name, sender_hint) values
  ('nate-gentile', 'Nate Gentile', 'nategentile.com')
on conflict (id) do nothing;

insert into public.app_settings (key, value) values
  ('newsletter_slot', 'morning')
on conflict (key) do nothing;

-- Editable list of watched repos (#59). Idempotent.
-- Run in the Supabase SQL editor (as postgres) before merging.
-- repo_checkpoints stays separate: removing a repo keeps its checkpoint, so re-adding it resumes from there.

create table if not exists public.tracked_repos (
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

alter table public.tracked_repos enable row level security;

revoke all on public.tracked_repos from anon, authenticated;
grant all on public.tracked_repos to service_role;

insert into public.tracked_repos (repo_key, platform, owner, repo, base_url, html_url, description, badge_url) values
  ('valentderah/totk-pc-recomp', 'github', 'valentderah', 'totk-pc-recomp', 'https://api.github.com', 'https://github.com/valentderah/totk-pc-recomp', 'Recompilación estática de Zelda: Tears of the Kingdom para PC (Windows/Linux x86-64 con Vulkan).', null),
  ('boykopovar/AnyPS5', 'github', 'boykopovar', 'AnyPS5', 'https://api.github.com', 'https://github.com/boykopovar/AnyPS5', 'Herramienta de portado automático de ejecutables de PS5 a Linux, Windows y macOS.', 'https://boykopovar.github.io/AnyPS5/badge-libraries.svg'),
  ('Revivedx/SavageWindRecomp', 'github', 'Revivedx', 'SavageWindRecomp', 'https://api.github.com', 'https://github.com/Revivedx/SavageWindRecomp', 'Recompilación estática de Zelda: Breath of the Wild (Switch v1.9.0) para Windows y Linux.', null),
  ('zortos293/Lichii', 'github', 'zortos293', 'Lichii', 'https://api.github.com', 'https://github.com/zortos293/Lichii', 'Emulador experimental de Nintendo Switch 2.', null),
  ('Marvisak/VIctory', 'github', 'Marvisak', 'VIctory', 'https://api.github.com', 'https://github.com/Marvisak/VIctory', 'Proyecto experimental para ejecutar GTA VI en PC.', null),
  ('MagicBeanDev/Longshot', 'forgejo', 'MagicBeanDev', 'Longshot', 'https://git.magicbean.dev/api/v1', 'https://git.magicbean.dev/MagicBeanDev/Longshot', 'Recompilación nativa en Windows y Linux sin emulador (continuación de Hookshot).', null)
on conflict (repo_key) do nothing;

notify pgrst, 'reload schema';

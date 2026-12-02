-- Login throttling (#25). Idempotent. Run in the Supabase SQL editor before merging.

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

-- Supabase grants EXECUTE on new public functions to anon/authenticated by default.
revoke execute on function public.auth_attempt_begin(text, integer, interval, integer, interval)
  from public, anon, authenticated;
revoke execute on function public.auth_attempt_refund(text)
  from public, anon, authenticated;
grant execute on function public.auth_attempt_begin(text, integer, interval, integer, interval)
  to service_role;
grant execute on function public.auth_attempt_refund(text)
  to service_role;

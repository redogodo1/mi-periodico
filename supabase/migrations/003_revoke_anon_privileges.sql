-- Revoke anon/authenticated privileges in public (#46). Idempotent.
-- Run in the Supabase SQL editor (as postgres) before merging.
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

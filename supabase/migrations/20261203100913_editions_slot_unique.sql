-- One morning/evening edition per Madrid date (#7). Idempotent. Run in the Supabase SQL editor before merging.
--
-- Duplicates must be removed first, or the index cannot be created. Keep, per
-- (edition_date, slot), the edition with the MOST articles (tie-break: oldest created_at).
-- Deleting an edition cascades to its articles, sets edition_logs.edition_id to null and
-- leaves article_feedback untouched (it has no foreign key).
--
-- 1. Review what would be deleted (rn > 1):
--
--   select e.id, e.slot, e.edition_date, e.created_at,
--          d.articles, d.rn,
--          (select count(*) from article_feedback f
--             where f.article_id in (select a.id::text from articles a where a.edition_id = e.id)) as ratings
--   from editions e
--   join (
--     select ed.id,
--            (select count(*) from articles a where a.edition_id = ed.id) as articles,
--            row_number() over (
--              partition by ed.edition_date, ed.slot
--              order by (select count(*) from articles a where a.edition_id = ed.id) desc, ed.created_at
--            ) as rn
--     from editions ed
--     where ed.slot in ('morning', 'evening')
--   ) d on d.id = e.id
--   where e.slot in ('morning', 'evening')
--     and (e.edition_date, e.slot) in (
--       select edition_date, slot from editions
--       where slot in ('morning', 'evening')
--       group by 1, 2 having count(*) > 1)
--   order by e.edition_date, e.slot, d.rn;
--
-- 2. Delete them:
--
--   begin;
--   delete from editions e
--   using (
--     select ed.id,
--            row_number() over (
--              partition by ed.edition_date, ed.slot
--              order by (select count(*) from articles a where a.edition_id = ed.id) desc, ed.created_at
--            ) as rn
--     from editions ed
--     where ed.slot in ('morning', 'evening')
--   ) d
--   where e.id = d.id and d.rn > 1
--   returning e.id, e.edition_date, e.slot, e.created_at;
--   commit;

do $$
begin
  if exists (
    select 1 from public.editions
    where slot in ('morning', 'evening')
    group by edition_date, slot
    having count(*) > 1
  ) then
    raise exception 'Duplicate morning/evening editions exist; delete them first (see the header of this file)';
  end if;
end $$;

-- Partial: 'manual' editions can repeat on the same day.
create unique index if not exists uq_editions_scheduled_slot
  on public.editions (edition_date, slot)
  where slot in ('morning', 'evening');

-- Removes the starter kit's `events` example (Phase 1, D-22).
--
-- The migrations that created it (20260921120000_events.sql and
-- 20260921130000_storage.sql) are kept untouched: deleting a migration that
-- already ran breaks `supabase db push` until the history is repaired. This
-- one is safe whether or not they ran.
--
-- The `event-images` storage bucket is NOT touched here. Supabase blocks
-- deleting storage contents with SQL, so it is deleted once by hand in the
-- dashboard (Storage -> event-images -> Delete). See the Phase 1 PR checklist.

drop table if exists public.events;

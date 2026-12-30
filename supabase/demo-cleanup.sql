-- Deletes ALL demo data (every row with a negative id, D-21).
-- Part of the launch checklist (NB-6), together with SHOW_DEMO_DATA="false".
--
-- Sessions first: `on delete cascade` takes their agenda items, topics,
-- groups, explanations, talkbacks (and through them, votes) and report
-- deliveries.
-- Then the demo committees, which also cascades users' demo committee prefs.
--
-- The curated topics are untouched: they belong to the migrations.
-- Real Knesset rows (positive ids) are untouched.

begin;

delete from public.sessions where id < 0;

-- Belt and braces: nothing should be left, but these are cheap.
delete from public.session_items where id < 0;
delete from public.committees where id < 0;

commit;

-- Check: every count below should be 0.
select 'committees' as table_name, count(*) from public.committees where id < 0
union all select 'sessions', count(*) from public.sessions where id < 0
union all select 'session_items', count(*) from public.session_items where id < 0 or session_id < 0
union all select 'session_topics', count(*) from public.session_topics where session_id < 0
union all select 'session_situations', count(*) from public.session_situations where session_id < 0
union all select 'session_explanations', count(*) from public.session_explanations where session_id < 0
union all select 'talkbacks', count(*) from public.talkbacks where session_id < 0
union all select 'report_deliveries', count(*) from public.report_deliveries where session_id < 0
union all select 'user_committee_prefs', count(*) from public.user_committee_prefs where committee_id < 0;

-- Self-checking test of the Personal Area in the DATABASE
-- (specs/13-personal-area.md).
--
-- Run it with psql on an ISOLATED database, after the migrations. It creates
-- its own users and sessions and ROLLS BACK at the end. Success = the final
-- notice "ALL ACTIVITY CHECKS PASSED".

begin;

do $$
declare
  u uuid[] := '{}';
  new_id uuid;
  o record;
  h jsonb;
  all_items jsonb;
  -- Real (positive) ids: demo sessions have rules of their own.
  live_s constant integer := 2000000901;    -- open, enough people
  early_s constant integer := 2000000902;   -- open, one person
  due_s constant integer := 2000000903;     -- past the cutoff, no report yet
  hidden_s constant integer := 2000000904;  -- left the public Knesset data
  secret_s constant integer := 2000000905;  -- classified
  off_s constant integer := 2000000906;     -- cancelled before the lock
  locked_s constant integer := 2000000907;  -- full report
  small_s constant integer := 2000000908;   -- insufficient data
  other_s constant integer := 2000000909;   -- full report without u1
  demo_s constant integer := -901;
  every_s integer[] := array[live_s, early_s, due_s, hidden_s, secret_s, off_s,
                             locked_s, small_s, other_s, demo_s];
begin
  for i in 1..4 loop
    insert into auth.users (id) values (gen_random_uuid()) returning id into new_id;
    u := u || new_id;
  end loop;
  insert into public.committees (id, knesset_num, name) values (2000000900, 26, 'ועדת בדיקות');
  insert into public.sessions (id, committee_id, knesset_num, starts_at, knesset_status_id,
                               is_classified, snapshot_public, note)
  select s, 2000000900, 26, now() + interval '5 days', 192, false, true, 'הערה'
    from unnest(every_s) s;
  -- The title is the first item that is still on the agenda.
  insert into public.session_items (id, session_id, item_id, ordinal, name, item_type_id, removed_at) values
    (2000000901, live_s, 1, 0, 'הוסר', 11, now()),
    (2000000902, live_s, 2, 2, 'שני', 11, null),
    (2000000903, live_s, 3, 1, 'ראשון', 11, null);

  -- u2 writes everywhere.
  insert into public.talkbacks (session_id, author_id, body)
  select s, u[2], 'הצעה לבדיקה' from unnest(every_s) s;
  -- u1 also writes on one session, and votes on the rest.
  insert into public.talkbacks (session_id, author_id, body) values (locked_s, u[1], 'הצעה שלי לבדיקה');
  insert into public.talkback_votes (talkback_id, user_id, vote)
  select t.id, u[1], case when t.session_id = early_s then 'unsure'
                          when t.session_id = due_s then 'oppose' else 'support' end
    from public.talkbacks t
   where t.session_id = any(every_s) and t.session_id not in (locked_s, other_s);
  insert into public.talkback_votes (talkback_id, user_id, vote)
  select t.id, u[3], 'support' from public.talkbacks t
   where t.session_id in (live_s, locked_s, other_s) and t.author_id = u[2];

  update public.sessions set starts_at = now() + interval '1 day' where id = live_s;
  update public.sessions set starts_at = now() + interval '2 hours'
   where id in (due_s, locked_s, small_s, other_s);
  update public.sessions set snapshot_public = false where id = hidden_s;
  update public.sessions set is_classified = true where id = secret_s;
  update public.sessions set knesset_status_id = 193, source_updated_at = now() - interval '1 day'
   where id = off_s;
  perform public.lock_session_report(locked_s, 3);
  perform public.lock_session_report(small_s, 3);
  perform public.lock_session_report(other_s, 2);

  -- 1. Open sessions: the soonest first, each once, and only what can be locked.
  assert (select array_agg(x.session_id) from public.get_user_open_sessions(u[1], 3) x)
    = array[due_s, live_s, early_s], 'open sessions';

  select * into o from public.get_user_open_sessions(u[1], 3) x where x.session_id = live_s;
  assert o.participants_count = 3 and o.qualifying_talkbacks_count = 1 and o.is_live_draft, 'live draft';
  assert not o.is_locking_pending and o.lock_at = o.starts_at - interval '2 hours', 'not due';
  assert o.title = 'ראשון' and o.committee_name = 'ועדת בדיקות', 'title';
  assert not o.has_authored and o.has_supported and o.has_voted, 'supporter';
  select * into o from public.get_user_open_sessions(u[1], 4) x where x.session_id = live_s;
  assert not o.is_live_draft, 'the threshold is the one passed in';
  select * into o from public.get_user_open_sessions(u[1]) x where x.session_id = live_s;
  assert not o.is_live_draft, '5 people by default';

  select * into o from public.get_user_open_sessions(u[1], 1) x where x.session_id = early_s;
  assert not o.has_authored and not o.has_supported and o.has_voted, 'unsure is a vote';
  assert o.participants_count = 2 and not o.is_live_draft, 'nobody supports anything';
  assert o.title = 'הערה', 'the note without an agenda';
  select * into o from public.get_user_open_sessions(u[1], 3) x where x.session_id = due_s;
  assert not o.has_supported and o.has_voted, 'oppose is a vote';
  assert o.is_locking_pending, 'due at exactly 2 hours';
  select * into o from public.get_user_open_sessions(u[2], 3) x where x.session_id = live_s;
  assert o.has_authored and not o.has_voted, 'author';

  -- 2. History: newest first, and the counters count only real reports.
  h := public.get_user_report_history(u[1]);
  assert (select array_agg((e ->> 'session_id')::int order by n)
            from jsonb_array_elements(h -> 'items') with ordinality x (e, n))
    = array[small_s, locked_s, off_s], 'history order';
  assert h ->> 'locked_count' = '1' and h ->> 'in_top5_count' = '0', 'counters';
  assert not (h ->> 'has_more')::boolean, 'one page';
  assert h #>> '{items,0,entry_type}' = 'insufficient_data', 'insufficient data';
  assert h #>> '{items,1,entry_type}' = 'locked'
    and h #>> '{items,1,role_tier}' = 'participated_only'
    and h #>> '{items,1,participants_count}' = '3', 'own point has no support';
  assert h #>> '{items,2,entry_type}' = 'cancelled_before_lock'
    and h #> '{items,2,participants_count}' = 'null'::jsonb
    and h #> '{items,2,locked_at}' = 'null'::jsonb
    and (h #>> '{items,2,is_cancelled}')::boolean
    and (h #>> '{items,2,has_page}')::boolean, 'cancelled before the lock';

  -- u2 is in the Top 5 of two reports. Insufficient data never counts.
  h := public.get_user_report_history(u[2]);
  assert h ->> 'locked_count' = '2' and h ->> 'in_top5_count' = '2', 'author counters';
  -- u3 supported both, and didn't take part in anything else.
  h := public.get_user_report_history(u[3]);
  assert jsonb_array_length(h -> 'items') = 2 and h ->> 'in_top5_count' = '2'
    and h #>> '{items,0,role_tier}' = 'supported_in_top5', 'supporter counters';

  -- 3. Pages: no gaps, no repeats, and the counters cover everything.
  all_items := public.get_user_report_history(u[1]) -> 'items';
  h := public.get_user_report_history(u[1], 2, 0);
  assert jsonb_array_length(h -> 'items') = 2 and (h ->> 'has_more')::boolean, 'first page';
  assert h ->> 'locked_count' = '1', 'counters are not per page';
  assert (h -> 'items') || (public.get_user_report_history(u[1], 2, 2) -> 'items') = all_items, 'pages';
  assert not (public.get_user_report_history(u[1], 2, 2) ->> 'has_more')::boolean, 'last page';
  assert not (public.get_user_report_history(u[1], 3, 0) ->> 'has_more')::boolean, 'exactly one page';
  h := public.get_user_report_history(u[1], 2, 50);
  assert h -> 'items' = '[]'::jsonb and not (h ->> 'has_more')::boolean
    and h ->> 'locked_count' = '1', 'past the end';

  -- 4. After the lock: a new date, a cancellation, and leaving the public data.
  update public.sessions set starts_at = now() + interval '9 days', knesset_status_id = 193,
         snapshot_public = false where id = locked_s;
  h := public.get_user_report_history(u[1]) #> '{items,1}';
  assert h ->> 'entry_type' = 'locked' and (h ->> 'rescheduled_after_lock')::boolean
    and (h ->> 'is_cancelled')::boolean and (h ->> 'has_page')::boolean, 'a report stays';
  update public.sessions set snapshot_public = false where id = off_s;
  assert not (public.get_user_report_history(u[1]) #>> '{items,2,has_page}')::boolean,
    'a hidden cancelled session has no page';
  update public.sessions set is_classified = true where id = locked_s;
  h := public.get_user_report_history(u[1]);
  assert h ->> 'locked_count' = '0' and jsonb_array_length(h -> 'items') = 2, 'classified is hidden';

  -- 5. Nothing about anyone else, and nothing for someone who did nothing.
  for i in 1..3 loop
    for j in 1..4 loop
      assert position(u[j]::text in public.get_user_report_history(u[i])::text) = 0
        and position(u[j]::text in coalesce(
          (select jsonb_agg(to_jsonb(x)) from public.get_user_open_sessions(u[i]) x), '[]')::text) = 0,
        'no user ids';
    end loop;
  end loop;
  assert not exists (
    select 1 from jsonb_array_elements(public.get_user_report_history(u[1]) -> 'items') e
     where (e ->> 'session_id')::int = other_s), 'no reports of others';
  assert not exists (select 1 from public.get_user_open_sessions(u[4])), 'stranger: open';
  assert public.get_user_report_history(u[4])
    = '{"locked_count": 0, "in_top5_count": 0, "has_more": false, "items": []}'::jsonb, 'stranger: history';

  -- 6. Demo sessions only when asked for.
  assert exists (select 1 from public.get_user_open_sessions(u[1], 3, true) x where x.session_id = demo_s),
    'demo: open';
  update public.sessions set starts_at = now() where id = demo_s;
  perform public.lock_session_report(demo_s, 2);
  assert public.get_user_report_history(u[1]) ->> 'locked_count' = '0'
    and public.get_user_report_history(u[1], 20, 0, true) ->> 'locked_count' = '1', 'demo: history';

  -- 7. Only the server may call them.
  assert has_function_privilege('service_role', 'public.get_user_open_sessions(uuid, integer, boolean)', 'execute')
    and has_function_privilege('service_role', 'public.get_user_report_history(uuid, integer, integer, boolean)', 'execute')
    and not has_function_privilege('authenticated', 'public.get_user_open_sessions(uuid, integer, boolean)', 'execute')
    and not has_function_privilege('anon', 'public.get_user_report_history(uuid, integer, integer, boolean)', 'execute'),
    'no browser access';

  raise notice 'ALL ACTIVITY CHECKS PASSED';
end;
$$;

rollback;

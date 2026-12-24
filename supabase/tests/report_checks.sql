-- Self-checking test of the committee reports in the DATABASE
-- (specs/12-committee-report.md).
--
-- Run it with psql on an ISOLATED database, after the migrations. It creates
-- its own users and sessions and ROLLS BACK at the end. Success = the final
-- notice "ALL REPORT CHECKS PASSED".

begin;

do $$
declare
  u uuid[] := '{}';
  tb uuid[] := '{}';
  new_id uuid;
  r jsonb;
  again jsonb;
  p record;
  full_s constant integer := -801;   -- enough people
  small_s constant integer := -802;  -- not enough people
  later_s constant integer := -803;  -- not due yet
  off_s constant integer := -804;    -- cancelled
  secret_s constant integer := -805; -- classified
  mute_s constant integer := -806;   -- people, but nobody supports anything
begin
  for i in 1..7 loop
    insert into auth.users (id) values (gen_random_uuid()) returning id into new_id;
    u := u || new_id;
  end loop;
  insert into public.committees (id, knesset_num, name) values (-800, 26, 'ועדת בדיקות');
  insert into public.sessions (id, committee_id, knesset_num, starts_at, knesset_status_id, is_classified)
  select s, -800, 26, now() + interval '2 days', 192, false
    from unnest(array[full_s, small_s, later_s, off_s, secret_s, mute_s]) s;

  -- Seven suggestions by u1..u3. Their order by creation is 1..7.
  for i in 1..7 loop
    insert into public.talkbacks (session_id, author_id, body, created_at)
    values (full_s, u[1 + (i - 1) / 3], 'הצעה לבדיקה מספר ' || i, now() - make_interval(mins => 100 - i))
    returning id into new_id;
    tb := tb || new_id;
  end loop;
  -- 1: +3. 2: 3 for, 1 against = +2. 4: +2 (older than 5). 5: +2. 6: +1.
  -- 7: 1 for, 1 against = 0, so it's sixth. 3: nobody supports it.
  insert into public.talkback_votes (talkback_id, user_id, vote) values
    (tb[1], u[4], 'support'), (tb[1], u[5], 'support'), (tb[1], u[2], 'support'),
    (tb[2], u[4], 'support'), (tb[2], u[5], 'support'), (tb[2], u[2], 'support'), (tb[2], u[6], 'oppose'),
    (tb[4], u[4], 'support'), (tb[4], u[5], 'support'),
    (tb[5], u[4], 'support'), (tb[5], u[1], 'support'),
    (tb[6], u[4], 'support'), (tb[6], u[7], 'unsure'),
    (tb[7], u[6], 'support'), (tb[7], u[5], 'oppose'),
    (tb[3], u[6], 'unsure');
  insert into public.talkbacks (session_id, author_id, body)
  values (small_s, u[1], 'הצעה יחידה לבדיקה') returning id into new_id;
  insert into public.talkback_votes (talkback_id, user_id, vote) values (new_id, u[2], 'support');
  insert into public.talkbacks (session_id, author_id, body)
  select mute_s, person, 'הצעה ללא תמיכה' from unnest(u[1:6]) person;

  -- 1. The window closes exactly 2 hours before the start, for every write.
  update public.sessions set starts_at = now() + interval '2 hours 1 second' where id = full_s;
  assert public.session_is_open(full_s), 'open 1 second before the cutoff';
  assert public.lock_session_report(full_s) ->> 'outcome' = 'not_due', 'not due before the cutoff';
  update public.sessions set starts_at = now() + interval '2 hours'
   where id in (full_s, small_s, off_s, secret_s, mute_s);
  assert not public.session_is_open(full_s), 'closed at the cutoff';
  begin
    insert into public.talkbacks (session_id, author_id, body) values (full_s, u[6], 'מאוחר מדי לבדיקה');
    raise exception 'CHECK FAILED: late talkback accepted';
  exception when others then
    if sqlerrm <> 'participation_closed' then raise; end if;
  end;
  begin
    update public.talkback_votes set vote = 'oppose' where talkback_id = tb[1] and user_id = u[4];
    raise exception 'CHECK FAILED: late vote accepted';
  exception when others then
    if sqlerrm <> 'participation_closed' then raise; end if;
  end;
  begin
    delete from public.talkbacks where id = tb[1];
    raise exception 'CHECK FAILED: late delete accepted';
  exception when others then
    if sqlerrm <> 'participation_closed' then raise; end if;
  end;

  -- 2. What can't be locked.
  update public.sessions set knesset_status_id = 193 where id = off_s;
  update public.sessions set is_classified = true where id = secret_s;
  assert public.lock_session_report(off_s) ->> 'outcome' = 'cancelled', 'cancelled';
  assert public.lock_session_report(secret_s) ->> 'outcome' = 'not_found', 'classified';
  assert public.lock_session_report(-999999) ->> 'outcome' = 'not_found', 'missing';
  assert public.lock_session_report(later_s) ->> 'outcome' = 'not_due', 'too early';
  assert not exists (select 1 from public.session_reports where session_id between -806 and -801),
    'refusals store nothing';

  -- 3. The sweep's list: only what's due, public and not locked.
  update public.sessions set snapshot_public = true where id <> small_s and committee_id = -800;
  assert (select array_agg(due order by due) from public.due_report_sessions(1000) due
           where due between -806 and -801) = array[mute_s, full_s], 'due sessions';

  -- 4. A full report: D-15 order, percentages of all participants, no people.
  r := public.lock_session_report(full_s);
  assert (r ->> 'newly_locked')::boolean and r ->> 'outcome' = 'newly_locked', 'newly locked';
  r := r -> 'report';
  assert r ->> 'status' = 'locked', 'locked';
  assert (r ->> 'participants_count')::int = 7, 'each person counts once';
  assert (r ->> 'talkbacks_count')::int = 7
    and (r ->> 'qualifying_talkbacks_count')::int = 6, 'talkback counts';
  assert (select array_agg((e ->> 'talkback_id')::uuid order by n)
            from jsonb_array_elements(r -> 'ranked_points') with ordinality as x (e, n))
    = array[tb[1], tb[2], tb[4], tb[5], tb[6]], 'D-15 order';
  assert r #>> '{ranked_points,0,rank}' = '1'
    and r #>> '{ranked_points,0,support_pct}' = '43', '3 of 7 is 43%';
  assert r #>> '{ranked_points,4,support_pct}' = '14', '1 of 7 is 14%';
  assert r #>> '{ranked_points,0,source_talkback_ids,0}' = tb[1]::text, 'source ids';
  for i in 1..7 loop
    assert position(u[i]::text in r::text) = 0, 'a report never names a person';
  end loop;

  -- 5. Who took part, and the credit they get.
  assert (select count(*) from public.session_report_participants
           where session_id = full_s) = 7, 'everyone is recorded';
  select * into p from public.session_report_participants where session_id = full_s and user_id = u[1];
  assert p.role_tier = 'authored_in_top5' and p.supported_top5_ids = array[tb[5]],
    'author wins over supporter';
  assert p.authored_top5_ids = array[tb[1], tb[2]], 'only points in the Top 5, best first';
  assert p.locked_at = (r ->> 'locked_at')::timestamptz, 'locked_at is copied';
  select * into p from public.session_report_participants where session_id = full_s and user_id = u[4];
  assert p.role_tier = 'supported_in_top5' and cardinality(p.supported_top5_ids) = 5, 'supporter';
  select * into p from public.session_report_participants where session_id = full_s and user_id = u[6];
  assert p.role_tier = 'participated_only' and p.supported_top5_ids = '{}', 'opposing is no credit';
  select * into p from public.session_report_participants where session_id = full_s and user_id = u[7];
  assert p.role_tier = 'participated_only' and p.supported_top5_ids = '{}', 'unsure is no credit';

  -- 6. Not enough: no points, but everyone is still recorded.
  r := public.lock_session_report(small_s) -> 'report';
  assert r ->> 'status' = 'insufficient_data' and r -> 'ranked_points' = '[]'::jsonb, 'too few people';
  assert (select count(*) from public.session_report_participants
           where session_id = small_s and role_tier = 'participated_only'
             and authored_top5_ids = '{}' and supported_top5_ids = '{}') = 2, 'both are recorded';
  r := public.lock_session_report(mute_s) -> 'report';
  assert r ->> 'status' = 'insufficient_data'
    and (r ->> 'participants_count')::int = 6, 'nobody supported anything';

  -- 7. Locking again changes nothing, also after a cancellation or a new date,
  -- and a rescheduled session stays closed.
  select to_jsonb(s) into r from public.session_reports s where session_id = full_s;
  update public.sessions set knesset_status_id = 193 where id = full_s;
  again := public.lock_session_report(full_s, 100);
  assert again ->> 'outcome' = 'already_locked'
    and not (again ->> 'newly_locked')::boolean, 'idempotent';
  assert again -> 'report' = r, 'the stored report comes back';
  update public.sessions set knesset_status_id = 192, starts_at = now() + interval '9 days' where id = full_s;
  assert not public.session_is_open(full_s), 'a locked session never reopens';
  assert public.lock_session_report(full_s) -> 'report' = r, 'still the same';
  begin
    delete from public.talkbacks where id = tb[7];
    raise exception 'CHECK FAILED: delete after a reschedule accepted';
  exception when others then
    if sqlerrm <> 'participation_closed' then raise; end if;
  end;

  -- 8. Deleting an account or a session still cascades.
  delete from auth.users where id = u[1];
  assert not exists (select 1 from public.talkbacks where author_id = u[1]), 'account: talkbacks';
  assert not exists (select 1 from public.session_report_participants where user_id = u[1]),
    'account: participation';
  assert (select to_jsonb(s) from public.session_reports s where session_id = full_s) = r,
    'account: the report stays';
  delete from public.sessions where committee_id = -800;
  assert not exists (select 1 from public.session_reports where session_id between -806 and -801),
    'session: report';
  assert not exists (select 1 from public.talkbacks where session_id between -806 and -801),
    'session: talkbacks';

  -- 9. The server can't change or remove a report; the browser sees nothing.
  assert has_table_privilege('service_role', 'public.session_reports', 'select')
    and has_table_privilege('service_role', 'public.session_reports', 'insert')
    and not has_table_privilege('service_role', 'public.session_reports', 'update')
    and not has_table_privilege('service_role', 'public.session_reports', 'delete'), 'immutable';
  assert not has_table_privilege('authenticated', 'public.session_report_participants', 'select')
    and not has_function_privilege(
      'authenticated', 'public.lock_session_report(integer, integer)', 'execute'), 'no browser access';
  assert (select bool_and(relrowsecurity) from pg_class
           where relname in ('session_reports', 'session_report_participants')), 'RLS is on';

  raise notice 'ALL REPORT CHECKS PASSED';
end;
$$;

rollback;

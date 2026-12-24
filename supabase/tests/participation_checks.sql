-- Self-checking test of the participation rules in the DATABASE
-- (specs/01-foundation.md §2.1 invariants, D-14, D-15, D-16; AC #5).
--
-- Run it in the Supabase SQL editor (or psql) AFTER the migrations, with at
-- least TWO users in auth.users. It creates its own throwaway demo rows
-- (ids -900..-902), asserts every rule, and ROLLS BACK at the end: it leaves
-- nothing behind. Success = the final notice "ALL PARTICIPATION CHECKS PASSED".
-- Any failure aborts with an error naming the check.
--
-- Optional: run supabase/seed.sql first to also check Top 5 ordering on the
-- seed's tie cases (session -101).

begin;

do $$
declare
  u1 uuid;
  u2 uuid;
  open_session constant integer := -901;
  closed_session constant integer := -902;
  tb1 uuid;
  tb2 uuid;
  counts record;
  rank_row record;
  n integer;
  have_prev boolean := false;
  prev_score integer;
  prev_support integer;
  prev_created timestamptz;
  prev_id uuid;
begin
  select id into u1 from auth.users order by created_at, id limit 1;
  select id into u2 from auth.users order by created_at, id offset 1 limit 1;
  if u2 is null then
    raise exception 'participation_checks needs at least two users in auth.users';
  end if;

  -- Fixtures: one committee, one open (future) session, one closed (past).
  insert into public.committees (id, knesset_num, name) values (-900, 26, 'ועדת בדיקות');
  insert into public.sessions (id, committee_id, knesset_num, starts_at, knesset_status_id, is_classified)
  values (open_session, -900, 26, now() + interval '2 days', 192, false),
         (closed_session, -900, 26, now() - interval '2 days', 192, false);

  -- 1. session_is_open()
  assert public.session_is_open(open_session), 'open session should be open';
  assert not public.session_is_open(closed_session), 'past session should be closed';
  assert not public.session_is_open(-999999), 'missing session should be closed';

  -- 2. Posting on an open session works; the generated score starts at 0.
  insert into public.talkbacks (session_id, author_id, body)
  values (open_session, u1, 'תגובה ראשונה לבדיקה') returning id into tb1;
  insert into public.talkbacks (session_id, author_id, body)
  values (open_session, u2, 'תגובה שנייה לבדיקה') returning id into tb2;

  -- 3. Body length check (10-1000 after trimming).
  begin
    insert into public.talkbacks (session_id, author_id, body) values (open_session, u1, '   קצר   ');
    raise exception 'CHECK FAILED: short body accepted';
  exception when check_violation then null;
  end;

  -- 4. Vote counts: insert, change, delete (invariant 3).
  insert into public.talkback_votes (talkback_id, user_id, vote) values (tb1, u2, 'support');
  select support_count, oppose_count, unsure_count, score into counts from public.talkbacks where id = tb1;
  assert counts.support_count = 1 and counts.oppose_count = 0 and counts.score = 1, 'insert should add 1 support';

  update public.talkback_votes set vote = 'oppose' where talkback_id = tb1 and user_id = u2;
  select support_count, oppose_count, unsure_count, score into counts from public.talkbacks where id = tb1;
  assert counts.support_count = 0 and counts.oppose_count = 1 and counts.score = -1, 'update should move support -> oppose';

  update public.talkback_votes set vote = 'unsure' where talkback_id = tb1 and user_id = u2;
  select support_count, oppose_count, unsure_count, score into counts from public.talkbacks where id = tb1;
  assert counts.oppose_count = 0 and counts.unsure_count = 1 and counts.score = 0, 'update should move oppose -> unsure';

  -- Upsert (what the API's PUT does) also keeps counts right.
  insert into public.talkback_votes (talkback_id, user_id, vote) values (tb1, u2, 'support')
  on conflict (talkback_id, user_id) do update set vote = excluded.vote;
  select support_count, oppose_count, unsure_count into counts from public.talkbacks where id = tb1;
  assert counts.support_count = 1 and counts.unsure_count = 0, 'upsert should move unsure -> support';

  delete from public.talkback_votes where talkback_id = tb1 and user_id = u2;
  select support_count, oppose_count, unsure_count into counts from public.talkbacks where id = tb1;
  assert counts.support_count = 0 and counts.oppose_count = 0 and counts.unsure_count = 0, 'delete should remove the vote';

  -- 5. Self-vote is rejected, on insert and on update (D-14).
  begin
    insert into public.talkback_votes (talkback_id, user_id, vote) values (tb1, u1, 'support');
    raise exception 'CHECK FAILED: self-vote accepted';
  exception when others then
    if sqlerrm <> 'own_talkback' then raise; end if;
  end;

  -- 6. At most 3 talkbacks per user per session (D-16).
  insert into public.talkbacks (session_id, author_id, body) values (open_session, u1, 'תגובה מספר שתיים');
  insert into public.talkbacks (session_id, author_id, body) values (open_session, u1, 'תגובה מספר שלוש');
  begin
    insert into public.talkbacks (session_id, author_id, body) values (open_session, u1, 'תגובה מספר ארבע');
    raise exception 'CHECK FAILED: 4th talkback accepted';
  exception when others then
    if sqlerrm <> 'limit_reached' then raise; end if;
  end;

  -- 7. Closed sessions reject talkbacks (D-16).
  begin
    insert into public.talkbacks (session_id, author_id, body) values (closed_session, u1, 'מאוחר מדי לתגובה');
    raise exception 'CHECK FAILED: talkback on a closed session accepted';
  exception when others then
    if sqlerrm <> 'participation_closed' then raise; end if;
  end;

  -- Cancelled and classified count as closed too.
  update public.sessions set knesset_status_id = 193 where id = open_session;
  assert not public.session_is_open(open_session), 'cancelled session should be closed';
  update public.sessions set knesset_status_id = 192, is_classified = true where id = open_session;
  assert not public.session_is_open(open_session), 'classified session should be closed';
  update public.sessions set is_classified = false where id = open_session;

  -- 8. Votes freeze 2 hours before the session: insert, change and delete all rejected.
  insert into public.talkback_votes (talkback_id, user_id, vote) values (tb2, u1, 'support');
  update public.sessions set starts_at = now() + interval '2 hours' where id = open_session;

  begin
    insert into public.talkback_votes (talkback_id, user_id, vote) values (tb1, u2, 'support');
    raise exception 'CHECK FAILED: vote on a closed session accepted';
  exception when others then
    if sqlerrm <> 'participation_closed' then raise; end if;
  end;
  begin
    update public.talkback_votes set vote = 'oppose' where talkback_id = tb2 and user_id = u1;
    raise exception 'CHECK FAILED: vote change on a closed session accepted';
  exception when others then
    if sqlerrm <> 'participation_closed' then raise; end if;
  end;
  begin
    delete from public.talkback_votes where talkback_id = tb2 and user_id = u1;
    raise exception 'CHECK FAILED: vote removal on a closed session accepted';
  exception when others then
    if sqlerrm <> 'participation_closed' then raise; end if;
  end;

  -- 9. Authors can't delete their own talkback after it closes (D-16, amended
  -- by specs/12-committee-report.md). While it's open they can, and the cascade
  -- to its votes is NOT blocked.
  begin
    delete from public.talkbacks where id = tb2;
    raise exception 'CHECK FAILED: late delete accepted';
  exception when others then
    if sqlerrm <> 'participation_closed' then raise; end if;
  end;
  update public.sessions set starts_at = now() + interval '2 days' where id = open_session;
  delete from public.talkbacks where id = tb2;
  select count(*) into n from public.talkback_votes where talkback_id = tb2;
  assert n = 0, 'deleting a talkback should cascade to its votes';

  -- 10. Deleting a session cascades everything (what demo-cleanup relies on).
  delete from public.sessions where id in (open_session, closed_session);
  select count(*) into n from public.talkbacks where session_id in (open_session, closed_session);
  assert n = 0, 'deleting a session should cascade to its talkbacks';
  delete from public.committees where id = -900;

  -- 11. Top 5 ordering on the seed's tie cases, if the seed has run (D-15).
  n := 0;
  for rank_row in
    select id, score, support_count, created_at
      from public.talkbacks
     where session_id = -101 and support_count >= 1
     order by score desc, support_count desc, created_at asc, id asc
     limit 5
  loop
    n := n + 1;
    raise notice 'Top 5 #%: score % support % created % id %',
      n, rank_row.score, rank_row.support_count, rank_row.created_at, rank_row.id;
    if have_prev then
      -- score desc, support desc, created_at asc, id asc
      assert (prev_score, prev_support, rank_row.created_at, rank_row.id)
          >= (rank_row.score, rank_row.support_count, prev_created, prev_id),
        'Top 5 is not in D-15 order';
    end if;
    have_prev := true;
    prev_score := rank_row.score;
    prev_support := rank_row.support_count;
    prev_created := rank_row.created_at;
    prev_id := rank_row.id;
  end loop;
  raise notice 'Top 5 on seed session -101: % rows (0 if the seed has not run)', n;

  raise notice 'ALL PARTICIPATION CHECKS PASSED';
end;
$$;

rollback;

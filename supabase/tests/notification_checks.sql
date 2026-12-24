-- Self-checking test of the notifications in the DATABASE
-- (specs/14-notifications.md).
--
-- Run it with psql on an ISOLATED database, after the migrations. It creates
-- its own users and sessions and ROLLS BACK at the end. Success = the final
-- notice "ALL NOTIFICATION CHECKS PASSED".

begin;

do $$
declare
  u uuid[] := '{}';
  tb uuid[] := '{}';
  new_id uuid;
  n record;
  full_s constant integer := -1001;   -- locked
  small_s constant integer := -1002;  -- insufficient data
  off_s constant integer := -1003;    -- cancelled before the lock
  race_s constant integer := -1004;   -- open, for the Top 5
begin
  for i in 1..9 loop
    insert into auth.users (id) values (gen_random_uuid()) returning id into new_id;
    u := u || new_id;
  end loop;
  insert into public.committees (id, knesset_num, name) values (-1000, 26, 'ועדת בדיקות');
  insert into public.sessions (id, committee_id, knesset_num, starts_at, knesset_status_id, is_classified)
  select s, -1000, 26, now() + interval '2 days', 192, false
    from unnest(array[full_s, small_s, off_s, race_s]) s;

  -- === A locked report ======================================================
  -- u1 wrote the point, u2 supported it, u3 opposed it, u4 supported it but
  -- turned these updates off.
  insert into public.talkbacks (session_id, author_id, body)
  select s, u[1], 'הצעה לבדיקה' from unnest(array[full_s, small_s, off_s]) s;
  insert into public.talkback_votes (talkback_id, user_id, vote)
  select t.id, v.user_id, v.vote from public.talkbacks t,
    (values (u[2], 'support'), (u[3], 'oppose'), (u[4], 'support')) v (user_id, vote)
   where t.session_id in (full_s, small_s, off_s);
  insert into public.notification_preferences (user_id, participation_updates) values (u[4], false);
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (u[2], 'https://push.example/1', 'key', 'auth'), (u[2], 'https://push.example/2', 'key', 'auth');

  -- The same names as in client/features/report/ReportView.test.tsx.
  assert public.to_committee('ועדת הכספים') = 'לוועדת הכספים'
    and public.to_committee(' הוועדה לביטחון לאומי ') = 'לוועדה לביטחון לאומי'
    and public.to_committee('הועדה לזכויות הילד') = 'לוועדה לזכויות הילד'
    and public.to_committee('הכנסת') = 'לוועדת הכנסת', 'to the committee';
  assert public.enqueue_report_locked_notifications(full_s) = 0, 'no report yet';
  update public.sessions set starts_at = now() + interval '1 hour' where id in (full_s, small_s);
  update public.sessions set knesset_status_id = 193 where id = off_s;
  perform public.lock_session_report(full_s, 4);
  perform public.lock_session_report(small_s, 5);

  assert public.enqueue_report_locked_notifications(small_s) = 0, 'insufficient data';
  assert public.enqueue_report_locked_notifications(off_s) = 0, 'cancelled';
  assert public.enqueue_report_locked_notifications(-999999) = 0, 'missing';
  assert not exists (select 1 from public.notifications where user_id = any(u))
    and not exists (select 1 from public.notification_logs where user_id = any(u)), 'nothing stored';

  assert public.enqueue_report_locked_notifications(full_s) = 3, 'three people';
  assert public.enqueue_report_locked_notifications(full_s) = 0, 'only once';
  assert (select count(*) from public.notifications where user_id = any(u)) = 3, 'no repeats';

  select * into n from public.notifications where user_id = u[1];
  assert n.type = 'report_locked' and n.url = '/sessions/-1001/report' and not n.is_read, 'author: row';
  assert n.title = 'הנקודה שלך נכנסה לדו״ח לוועדה!', 'author: title';
  assert n.body = 'הדו״ח לוועדת בדיקות נחתם — הנקודה שכתבת בין 5 המובילות, יחד עם עוד 3 אזרחים.', 'author: body';
  assert n.push_status = 'skipped' and n.push_attempts = 0, 'no device';
  select * into n from public.notifications where user_id = u[2];
  assert n.title = 'הקול שלך נכנס לדו״ח לוועדה', 'supporter: title';
  assert n.body = 'נקודה שתמכת בה נכנסה ל-5 המובילות בדו״ח לוועדת בדיקות (יחד עם 4 אזרחים). לצפייה ושיתוף.',
    'supporter: body';
  assert n.push_status = 'pending', 'two devices, one pending notification';
  select * into n from public.notifications where user_id = u[3];
  assert n.title = 'הדו״ח לוועדת בדיקות נחתם', 'participant: title';
  assert n.body = 'תודה שהשתתפת! 4 אזרחים קבעו יחד את 5 הנקודות המובילות לדיון. לצפייה בדו״ח המלא.',
    'participant: body';
  assert not exists (select 1 from public.notifications where user_id = u[4]), 'turned off';

  -- === Entering the Top 5 ===================================================
  delete from public.notifications where user_id = any(u);
  -- Six suggestions by u1..u3, created in order, each supported by u4 and u5.
  for i in 1..6 loop
    insert into public.talkbacks (session_id, author_id, body, created_at)
    values (race_s, u[1 + (i - 1) / 2], 'הצעה לבדיקה ' || i, now() - make_interval(mins => 100 - i))
    returning id into new_id;
    tb := tb || new_id;
  end loop;
  insert into public.talkback_votes (talkback_id, user_id, vote)
  select t, person, 'support' from unnest(tb[1:5]) t, unnest(u[4:5]) person;

  -- 5 people. tb1 is first, but only 5 points have support.
  assert not public.maybe_enqueue_top5_notification(tb[1], 5), 'no competition';
  insert into public.talkback_votes (talkback_id, user_id, vote) values (tb[6], u[4], 'support');
  assert not public.maybe_enqueue_top5_notification(tb[1], 6), 'not a live draft';
  assert not public.maybe_enqueue_top5_notification(tb[6], 5), 'sixth, with one supporter';
  -- tb6 in the Top 5 with a single supporter: the others are opposed.
  insert into public.talkback_votes (talkback_id, user_id, vote)
  select t, person, 'oppose' from unnest(tb[1:2]) t, unnest(u[6:7]) person;
  assert (select count(*) from public.talkbacks t
           where t.session_id = race_s and t.support_count >= 1 and t.score >= 1) = 4, 'fixture';
  assert not public.maybe_enqueue_top5_notification(tb[6], 5), 'one supporter is not enough';
  assert not public.maybe_enqueue_top5_notification(tb[2], 5), 'sixth, with two supporters';
  assert not public.maybe_enqueue_top5_notification(gen_random_uuid(), 5), 'missing';
  assert not exists (select 1 from public.notification_logs
                      where user_id = any(u) and type = 'entered_top5'), 'nothing logged';

  -- Closed in every way, then open again.
  update public.sessions set starts_at = now() + interval '2 hours' where id = race_s;
  assert not public.maybe_enqueue_top5_notification(tb[3], 5), 'closed';
  update public.sessions set starts_at = now() + interval '2 days', knesset_status_id = 193 where id = race_s;
  assert not public.maybe_enqueue_top5_notification(tb[3], 5), 'cancelled';
  update public.sessions set knesset_status_id = 192, is_classified = true where id = race_s;
  assert not public.maybe_enqueue_top5_notification(tb[3], 5), 'classified';
  update public.sessions set is_classified = false where id = race_s;

  insert into public.notification_preferences (user_id, participation_updates) values (u[2], false);
  assert not public.maybe_enqueue_top5_notification(tb[3], 5), 'turned off';
  update public.notification_preferences set participation_updates = true where user_id = u[2];
  assert public.maybe_enqueue_top5_notification(tb[3], 5), 'all conditions hold';
  assert not public.maybe_enqueue_top5_notification(tb[3], 5), 'only once';
  select * into n from public.notifications where user_id = u[2];
  assert n.type = 'entered_top5' and n.url = '/sessions/-1004' and n.push_status = 'pending', 'top 5: row';
  assert n.title = 'ההצעה שלך נכנסה ל-5 המובילות!', 'top 5: title';
  assert n.body = 'הנקודה שכתבת לוועדת בדיקות כרגע בדרך לדו״ח. שתף אותה כדי לשמור עליה בפנים לפני הנעילה.',
    'top 5: body';

  -- Out of the Top 5 and back in, also after the notification is gone.
  insert into public.talkback_votes (talkback_id, user_id, vote)
  select tb[3], person, 'oppose' from unnest(u[6:9]) person;
  assert not public.maybe_enqueue_top5_notification(tb[3], 5), 'dropped out';
  delete from public.talkback_votes where talkback_id = tb[3] and vote = 'oppose';
  delete from public.notifications where user_id = u[2];
  assert not public.maybe_enqueue_top5_notification(tb[3], 5), 'back in';
  -- Another suggestion by the same author has its own notification.
  assert public.maybe_enqueue_top5_notification(tb[4], 5), 'per suggestion';

  -- === Access ===============================================================
  begin
    insert into public.notifications (user_id, type, title, body, url)
    values (u[1], 'report_locked', 't', 'b', '//evil.example');
    raise exception 'CHECK FAILED: an external url was accepted';
  exception when check_violation then null;
  end;
  assert (select bool_and(relrowsecurity) and count(*) = 4 from pg_class
           where relnamespace = 'public'::regnamespace and relname in
             ('notification_preferences', 'push_subscriptions', 'notifications', 'notification_logs')),
    'RLS is on';
  assert not exists (select 1 from pg_policies where schemaname = 'public' and tablename in
    ('notification_preferences', 'push_subscriptions', 'notifications', 'notification_logs')), 'no policies';
  assert not has_table_privilege('authenticated', 'public.notifications', 'select')
    and not has_table_privilege('anon', 'public.push_subscriptions', 'select')
    and has_table_privilege('service_role', 'public.notifications', 'update')
    and not has_function_privilege(
      'authenticated', 'public.enqueue_report_locked_notifications(integer)', 'execute')
    and not has_function_privilege(
      'authenticated', 'public.maybe_enqueue_top5_notification(uuid, integer)', 'execute')
    and has_function_privilege(
      'service_role', 'public.maybe_enqueue_top5_notification(uuid, integer)', 'execute'), 'no browser access';

  delete from auth.users where id = u[2];
  assert not exists (select 1 from public.notifications where user_id = u[2])
    and not exists (select 1 from public.notification_logs where user_id = u[2])
    and not exists (select 1 from public.push_subscriptions where user_id = u[2]), 'account: cascades';

  raise notice 'ALL NOTIFICATION CHECKS PASSED';
end;
$$;

rollback;

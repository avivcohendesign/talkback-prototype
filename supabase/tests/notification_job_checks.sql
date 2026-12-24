-- Self-checking test of the scheduled notification jobs in the DATABASE
-- (specs/14-notifications.md, phase 2).
--
-- Run it with psql on an ISOLATED database, after the migrations. It creates
-- its own users and sessions and ROLLS BACK at the end. Success = the final
-- notice "ALL NOTIFICATION JOB CHECKS PASSED".

begin;

do $$
declare
  u uuid[] := '{}';
  new_id uuid;
  tb uuid;
  n record;
  c record;
  day constant text := to_char(now() at time zone 'Asia/Jerusalem', 'YYYY-MM-DD');
  next_day constant text := to_char((now() + interval '24 hours') at time zone 'Asia/Jerusalem', 'YYYY-MM-DD');
  closing text;
  topic text;
begin
  delete from public.user_committee_prefs;
  delete from public.user_topic_prefs;
  for i in 1..9 loop
    insert into auth.users (id) values (gen_random_uuid()) returning id into new_id;
    u := u || new_id;
  end loop;
  select id into topic from public.topics order by id limit 1;
  insert into public.committees (id, knesset_num, name) values
    (-1001, 26, 'ועדת א'), (-1002, 26, 'הוועדה לב'), (-1003, 26, 'ועדת ג'), (-1004, 26, 'ועדת ד'), (-1009, 26, 'ועדת ט');

  -- Committee 1001 has the good session and every session that must not count.
  insert into public.sessions (id, committee_id, knesset_num, starts_at, knesset_status_id, is_classified, snapshot_public) values
    (-101, -1001, 26, now() + interval '3 days', 192, false, true),
    (-102, -1002, 26, now() + interval '4 days', 192, false, true),
    (-191, -1001, 26, now() + interval '90 minutes', 192, false, true),  -- closed
    (-192, -1001, 26, now() + interval '8 days', 192, false, true),      -- too far
    (-193, -1001, 26, now() + interval '2 days', 193, false, true),      -- cancelled
    (-194, -1001, 26, now() + interval '2 days', 192, true, true),       -- classified
    (-195, -1001, 26, now() + interval '2 days', 192, false, false),     -- hidden
    (-196, -1001, 26, now() + interval '1 hour', 192, false, true);      -- locked, then moved
  perform public.lock_session_report(-196, 5);
  update public.sessions set starts_at = now() + interval '2 days' where id = -196;
  assert exists (select 1 from public.session_reports where session_id = -196), 'fixture: report';
  insert into public.session_items (id, item_id, item_type_id, session_id, ordinal, name, removed_at) values
    (-1, -1, 1, -101, 2, 'סעיף שני', null), (-2, -2, 1, -101, 1, 'תקציב   החינוך', null),
    (-3, -3, 1, -101, 0, 'הוסר', now()), (-4, -4, 1, -102, 1, repeat('א', 70), null);
  insert into public.session_topics (session_id, topic_id, source) values (-102, topic, 'manual');

  -- === Weekly digest ========================================================
  -- u1: committee. u2: committee and topic, two sessions, with a device.
  -- u3: topic only. u4: turned off. u5: follows nothing. u6: opposed there.
  -- u7: wrote there. u8: a committee without sessions. u9: had one today.
  insert into public.user_committee_prefs (user_id, committee_id)
  select person, -1001 from unnest(array[u[1], u[2], u[4], u[6], u[7], u[9]]) person
  union all select u[2], -1002 union all select u[8], -1009;
  insert into public.user_topic_prefs (user_id, topic_id) values (u[2], topic), (u[3], topic);
  insert into public.notification_preferences (user_id, topic_reminders) values (u[4], false);
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (u[2], 'https://push.example/2', 'k', 'a');
  insert into public.talkbacks (session_id, author_id, body) values (-101, u[7], 'הצעה לבדיקה') returning id into tb;
  insert into public.talkback_votes (talkback_id, user_id, vote) values (tb, u[6], 'oppose');
  insert into public.notification_logs (dedupe_key, user_id, type)
  values ('proactive_daily:' || u[9] || ':2026-12-20', u[9], 'proactive_daily');

  assert public.enqueue_weekly_digest_notifications('2026-12-20') = 3, 'digest: three people';
  assert public.enqueue_weekly_digest_notifications('2026-12-20') = 0, 'digest: once';
  assert (select array_agg(user_id order by user_id) from public.notifications where user_id = any(u))
    = (select array_agg(x order by x) from unnest(u[1:3]) x), 'digest: who';

  select * into n from public.notifications where user_id = u[1];
  assert n.type = 'weekly_digest' and n.url = '/sessions/-101' and n.push_status = 'skipped', 'digest, one: row';
  assert n.title = 'השבוע בכנסת: ישיבה אחת בנושאים שלך', 'digest, one: title';
  assert n.body = 'ועדת א: תקציב החינוך. בואו להבין ולהשפיע לפני הדיון.', n.body;
  select * into n from public.notifications where user_id = u[2];
  assert n.url = '/?view=mine' and n.push_status = 'pending', 'digest, two: row';
  assert n.title = 'השבוע בכנסת: 2 ישיבות בנושאים שלך', 'digest, two: title';
  assert n.body = 'ועדת א: תקציב החינוך ועוד. בואו להבין ולהשפיע לפני שהדיונים מתחילים.', n.body;
  select * into n from public.notifications where user_id = u[3];
  assert n.url = '/sessions/-102', 'digest: by topic';
  assert n.body = 'הוועדה לב: ' || repeat('א', 59) || '…. בואו להבין ולהשפיע לפני הדיון.', n.body;

  assert (select count(*) from public.notification_logs where user_id = any(u[1:3])
           and dedupe_key in ('weekly_digest:' || user_id || ':2026-12-20',
                              'proactive_daily:' || user_id || ':2026-12-20')) = 6, 'digest: both logs';
  assert not exists (select 1 from public.notification_logs where user_id = any(u[4:8])), 'digest: no other logs';
  -- The next week is a new one.
  assert public.enqueue_weekly_digest_notifications('2026-12-27') = 4, 'digest: next week';

  -- === 24-hour reminder =====================================================
  delete from public.notifications where user_id = any(u);
  delete from public.notification_logs where user_id = any(u);
  update public.sessions set starts_at = now() + interval '10 days' where id in (-101, -102);
  -- The edges of the window: participation closes 3 to 24 hours from now.
  update public.sessions set starts_at = now() + interval '4 hours 59 minutes' where id = -101;
  assert public.enqueue_24h_reminder_notifications(day) = 0, 'reminder: too late';
  update public.sessions set starts_at = now() + interval '26 hours 1 minute' where id = -101;
  assert public.enqueue_24h_reminder_notifications(day) = 0, 'reminder: too early';
  assert not exists (select 1 from public.notification_logs where user_id = any(u)), 'reminder: nothing logged';

  update public.sessions set starts_at = now() + interval '25 hours 59 minutes' where id = -101;
  -- u9 already had today's digest.
  insert into public.notification_logs (dedupe_key, user_id, type)
  values ('proactive_daily:' || u[9] || ':' || day, u[9], 'proactive_daily');
  assert public.enqueue_24h_reminder_notifications(day) = 2, 'reminder: u1 and u2';
  assert public.enqueue_24h_reminder_notifications(day) = 0, 'reminder: once';
  assert not exists (select 1 from public.notifications where user_id in (u[4], u[6], u[7], u[9])),
    'reminder: not off, opposed, wrote or capped';
  select * into n from public.notifications where user_id = u[1];
  assert n.type = 'reminder_24h' and n.url = '/sessions/-101' and n.push_status = 'skipped', 'reminder, one: row';
  assert n.title = '24 שעות אחרונות להשפיע', 'reminder: title';
  -- It closes 23:59 hours from now. That's tomorrow, except right at midnight.
  closing := case when to_char((now() + interval '23 hours 59 minutes') at time zone 'Asia/Jerusalem', 'YYYY-MM-DD') = day
                  then 'היום' else 'מחר' end;
  assert n.body = closing || ' נסגרת ההצבעה לוועדת א: "תקציב החינוך". בואו לקבוע מה יגיע לדו״ח.', n.body;
  assert (select push_status from public.notifications where user_id = u[2]) = 'pending', 'reminder: device';

  -- The next day: u1 heard about this session already, and u9 hears now. u9's
  -- text says today, because p_israel_date is the day it closes.
  assert public.enqueue_24h_reminder_notifications(next_day) = 1, 'reminder: per session';
  assert (select body from public.notifications where user_id = u[9]) like
    case when closing = 'מחר' then 'היום' else '%' end || ' נסגרת ההצבעה%', 'reminder: closes today';

  -- Several sessions are one notification, with each committee once.
  delete from public.notifications where user_id = any(u);
  delete from public.notification_logs where user_id = any(u);
  insert into public.user_committee_prefs (user_id, committee_id)
  select u[5], x from unnest(array[-1001, -1002, -1003, -1004]) x;
  insert into public.sessions (id, committee_id, knesset_num, starts_at, knesset_status_id, is_classified, snapshot_public)
  values (-103, -1001, 26, now() + interval '25 hours 59 minutes 10 seconds', 192, false, true);
  assert public.enqueue_24h_reminder_notifications('2000-01-01') = 6, 'reminder: also u6 and u7, who only took part in -101';
  select * into n from public.notifications where user_id = u[5];
  assert n.url = '/?view=mine', 'reminder, two: row';
  assert n.body = 'מחר נסגרות 2 ישיבות בנושאים שלך (ועדת א). זה הזמן להצביע.', n.body;
  assert (select count(*) from public.notification_logs where user_id = u[5]) = 3, 'reminder, two: logs';
  -- Many committees: three names and "and more".
  delete from public.notification_logs where user_id = u[5];
  delete from public.notifications where user_id = u[5];
  update public.sessions set starts_at = now() + interval '25 hours 59 minutes 20 seconds' where id = -102;
  insert into public.sessions (id, committee_id, knesset_num, starts_at, knesset_status_id, is_classified, snapshot_public)
  select -200 + x, -1000 + x, 26, now() + interval '25 hours 59 minutes 30 seconds' + make_interval(secs => -x), 192, false, true
    from unnest(array[-4, -3]) x;
  perform public.enqueue_24h_reminder_notifications('2000-01-02');
  select * into n from public.notifications where user_id = u[5];
  assert n.body like 'מחר נסגרות 5 ישיבות בנושאים שלך (ועדת א, הוועדה לב, ועדת ג ועוד). זה הזמן להצביע.', n.body;

  -- === Claiming =============================================================
  delete from public.notifications;
  delete from public.push_subscriptions;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  select u[1], 'https://push.example/a' || i, 'k', 'a' from generate_series(1, 7) i
  union all select u[2], 'https://push.example/b', 'k2', 'a2';
  insert into public.notifications (user_id, type, title, body, url, push_status, created_at) values
    (u[2], 'report_locked', 'first', 'b', '/', 'pending', now() - interval '50 minutes'),
    (u[2], 'weekly_digest', 'second', 'b', '/', 'pending', now() - interval '40 minutes'),
    (u[1], 'entered_top5', 'third', 'b', '/', 'pending', now() - interval '30 minutes'),
    (u[2], 'report_locked', 'fourth', 'b', '/', 'pending', now() - interval '20 minutes'),
    (u[3], 'report_locked', 'done', 'b', '/', 'sent', now() - interval '99 minutes'),
    (u[2], 'reminder_24h', 'stale', 'b', '/', 'pending', now() - interval '13 hours');
  select array_agg(x.title) as titles, array_agg(jsonb_array_length(x.subscriptions)) as devices
    into c from public.claim_pending_push_notifications(3, false) x;
  assert c.titles = array['first', 'third'] and c.devices = array[1, 5], 'claim: quiet hours, message limit, 5 devices';
  assert (select push_status from public.notifications where title = 'stale') = 'skipped', 'claim: stale reminder';
  select array_agg(x.title) as titles into c from public.claim_pending_push_notifications(5) x;
  assert c.titles = array['second', 'fourth'], 'claim: the rest, and nothing twice';
  assert not exists (select 1 from public.claim_pending_push_notifications(5)), 'claim: all are held';
  assert (select bool_and(push_attempts = 1 and push_attempted_at = now())
            from public.notifications where push_status = 'pending'), 'claim: counted';

  -- Again after 10 minutes, 3 times at most.
  update public.notifications set push_attempted_at = now() - interval '11 minutes' where push_status = 'pending';
  update public.notifications set push_status = 'sent' where title <> 'first' and push_status = 'pending';
  select * into c from public.claim_pending_push_notifications();
  assert c.title = 'first' and c.push_attempts = 2
    and c.subscriptions -> 0 ->> 'endpoint' = 'https://push.example/b'
    and c.subscriptions -> 0 ->> 'p256dh' = 'k2' and c.subscriptions -> 0 ->> 'auth' = 'a2', 'claim: second attempt';
  update public.notifications set push_attempts = 3, push_attempted_at = now() - interval '11 minutes' where title = 'first';
  assert not exists (select 1 from public.claim_pending_push_notifications()), 'claim: no fourth attempt';
  assert (select push_status from public.notifications where title = 'first') = 'failed', 'claim: gave up';

  -- A person without devices is still claimed, so that the Worker closes it.
  insert into public.notifications (user_id, type, title, body, url, push_status)
  values (u[4], 'report_locked', 'no device', 'b', '/', 'pending');
  select * into c from public.claim_pending_push_notifications();
  assert c.title = 'no device' and c.subscriptions = '[]'::jsonb, 'claim: no device';

  -- === Access ===============================================================
  assert (select bool_and(has_function_privilege('service_role', p.oid, 'execute')
            and not has_function_privilege('anon', p.oid, 'execute')
            and not has_function_privilege('authenticated', p.oid, 'execute')) and count(*) = 4
            from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in
              ('followed_sessions_to_join', 'enqueue_weekly_digest_notifications',
               'enqueue_24h_reminder_notifications', 'claim_pending_push_notifications')), 'no browser access';

  raise notice 'ALL NOTIFICATION JOB CHECKS PASSED';
end;
$$;

rollback;

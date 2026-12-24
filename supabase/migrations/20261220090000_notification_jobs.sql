-- The scheduled half of notifications (specs/14-notifications.md, phase 2).
-- Functions only: the tables are in 20261219214006_notifications.sql. Each job
-- is one call, because a Worker on the free plan may make 50 requests.

-- Open sessions that start in [p_from, p_to), once per person who follows the
-- committee or a topic and hasn't written or voted there. Internal: user ids.
--
-- snapshot_public as in due_report_sessions(): a session that the sync has
-- hidden must not be named, and its page would be a 404.
create function public.followed_sessions_to_join(p_from timestamptz, p_to timestamptz)
returns table (user_id uuid, session_id integer, starts_at timestamptz, committee_name text, title text)
language sql
stable
set search_path = ''
as $$
  with upcoming as (
    select s.id, s.committee_id, s.starts_at, btrim(c.name) as committee_name,
           -- The first agenda item, as on the session's card. Null without one.
           (select case when char_length(i.name) > 60
                        then rtrim(left(i.name, 59)) || '…' else i.name end
              from (select regexp_replace(btrim(si.name), '\s+', ' ', 'g') as name
                      from public.session_items si
                     where si.session_id = s.id and si.removed_at is null
                     order by si.ordinal, si.id
                     limit 1) i) as title
      from public.sessions s
      join public.committees c on c.id = s.committee_id
     where s.starts_at >= p_from and s.starts_at < p_to
       and s.snapshot_public and not s.is_classified and not s.is_cancelled
       and not exists (select 1 from public.session_reports r where r.session_id = s.id)
  ), followed as (
    select p.user_id, u.id
      from upcoming u
      join public.user_committee_prefs p on p.committee_id = u.committee_id
    union
    select p.user_id, u.id
      from upcoming u
      join public.session_topics st on st.session_id = u.id
      join public.user_topic_prefs p on p.topic_id = st.topic_id
  )
  select f.user_id, u.id, u.starts_at, u.committee_name, u.title
    from followed f
    join upcoming u on u.id = f.id
    left join public.notification_preferences np on np.user_id = f.user_id
   where coalesce(np.topic_reminders, true)
     and not exists (select 1 from public.talkbacks t
                      where t.session_id = u.id and t.author_id = f.user_id)
     and not exists (select 1 from public.talkback_votes v
                       join public.talkbacks t on t.id = v.talkback_id
                      where t.session_id = u.id and v.user_id = f.user_id);
$$;

-- The weekly digest. p_israel_date is the date in Israel, 'YYYY-MM-DD'. Nobody
-- gets an empty one, or two proactive notifications on one day. Safe to call
-- again. Returns how many notifications were created.
create function public.enqueue_weekly_digest_notifications(p_israel_date text)
returns integer
language sql
set search_path = ''
as $$
  with matches as (
    select f.*,
           count(*) over (partition by f.user_id) as total,
           row_number() over (partition by f.user_id order by f.starts_at, f.session_id) as place
      from public.followed_sessions_to_join(now() + interval '2 hours', now() + interval '7 days') f
  ), recipients as (
    select m.* from matches m
     where m.place = 1
       and not exists (
         select 1 from public.notification_logs l
          where l.dedupe_key = 'weekly_digest:' || m.user_id::text || ':' || p_israel_date)
  ), capped as (
    insert into public.notification_logs (dedupe_key, user_id, type)
    select 'proactive_daily:' || r.user_id::text || ':' || p_israel_date, r.user_id, 'proactive_daily'
      from recipients r
    on conflict (dedupe_key) do nothing
    returning user_id
  ), logged as (
    insert into public.notification_logs (dedupe_key, user_id, type)
    select 'weekly_digest:' || capped.user_id::text || ':' || p_israel_date, capped.user_id, 'weekly_digest'
      from capped
    on conflict (dedupe_key) do nothing
    returning user_id
  ), created as (
    insert into public.notifications (user_id, type, title, body, url, push_status)
    select r.user_id, 'weekly_digest',
           case when r.total = 1 then 'השבוע בכנסת: ישיבה אחת בנושאים שלך'
                else 'השבוע בכנסת: ' || r.total::text || ' ישיבות בנושאים שלך' end,
           r.committee_name || coalesce(': ' || r.title, '')
             || case when r.total = 1 then '. בואו להבין ולהשפיע לפני הדיון.'
                     else ' ועוד. בואו להבין ולהשפיע לפני שהדיונים מתחילים.' end,
           case when r.total = 1 then '/sessions/' || r.session_id::text else '/?view=mine' end,
           case when exists (
             select 1 from public.push_subscriptions ps where ps.user_id = r.user_id
           ) then 'pending' else 'skipped' end
      from logged
      join recipients r on r.user_id = logged.user_id
    returning 1
  )
  select count(*)::int from created;
$$;

-- One reminder a day per person, about every followed session whose
-- participation closes (2 hours before the start) 3 to 24 hours from now. Each
-- session is mentioned once. Safe to call again. Returns how many were created.
create function public.enqueue_24h_reminder_notifications(p_israel_date text)
returns integer
language sql
set search_path = ''
as $$
  with matches as (
    select f.*,
           ((f.starts_at - interval '2 hours') at time zone 'Asia/Jerusalem')::date
             = p_israel_date::date as closes_today
      from public.followed_sessions_to_join(now() + interval '5 hours', now() + interval '26 hours') f
     where not exists (
       select 1 from public.notification_logs l
        where l.dedupe_key = 'reminder_24h:' || f.user_id::text || ':' || f.session_id::text)
  ), recipients as (
    select m.user_id,
           count(*) as total,
           (array_agg(m.session_id order by m.starts_at, m.session_id))[1] as session_id,
           (array_agg(m.committee_name order by m.starts_at, m.session_id))[1] as committee_name,
           (array_agg(m.title order by m.starts_at, m.session_id))[1] as title,
           -- A reminder that waited, for example for the daily cap, can be about
           -- a session that closes today.
           case when bool_and(m.closes_today) then 'היום'
                when bool_or(m.closes_today) then 'היום ומחר'
                else 'מחר' end as closing_day
      from matches m
     group by m.user_id
  ), committees as (
    -- Each name once, the soonest first, and at most three.
    select n.user_id,
           string_agg(n.committee_name, ', ' order by n.place) filter (where n.place <= 3)
             || case when count(*) > 3 then ' ועוד' else '' end as names
      from (select m.user_id, m.committee_name,
                   row_number() over (partition by m.user_id
                                      order by min(m.starts_at), min(m.session_id)) as place
              from matches m
             group by m.user_id, m.committee_name) n
     group by n.user_id
  ), capped as (
    insert into public.notification_logs (dedupe_key, user_id, type)
    select 'proactive_daily:' || r.user_id::text || ':' || p_israel_date, r.user_id, 'proactive_daily'
      from recipients r
    on conflict (dedupe_key) do nothing
    returning user_id
  ), logged as (
    insert into public.notification_logs (dedupe_key, user_id, type)
    select 'reminder_24h:' || m.user_id::text || ':' || m.session_id::text, m.user_id, 'reminder_24h'
      from capped
      join matches m on m.user_id = capped.user_id
    on conflict (dedupe_key) do nothing
  ), created as (
    insert into public.notifications (user_id, type, title, body, url, push_status)
    select r.user_id, 'reminder_24h', '24 שעות אחרונות להשפיע',
           case when r.total = 1
             then r.closing_day || ' נסגרת ההצבעה ' || public.to_committee(r.committee_name)
                  || coalesce(': "' || r.title || '"', '') || '. בואו לקבוע מה יגיע לדו״ח.'
             else r.closing_day || ' נסגרות ' || r.total::text || ' ישיבות בנושאים שלך ('
                  || c.names || '). זה הזמן להצביע.' end,
           case when r.total = 1 then '/sessions/' || r.session_id::text else '/?view=mine' end,
           case when exists (
             select 1 from public.push_subscriptions ps where ps.user_id = r.user_id
           ) then 'pending' else 'skipped' end
      from capped
      join recipients r on r.user_id = capped.user_id
      join committees c on c.user_id = capped.user_id
    returning 1
  )
  select count(*)::int from created;
$$;

-- Takes the oldest notifications that wait for push, with the person's devices.
-- A claim holds for 10 minutes, so parallel runs never send the same one, and a
-- failed one is tried again after that. At most 3 attempts.
--
-- p_limit also bounds the messages: once the notifications taken so far have
-- p_limit devices together, no more are taken. A person's 5 latest devices
-- count. p_include_proactive is false in the quiet hours.
--
-- Also closes what is no longer worth sending: a digest or a reminder after 12
-- hours, and one whose last attempt never reported back.
create function public.claim_pending_push_notifications(
  p_limit integer default 5,
  p_include_proactive boolean default true
) returns table (
  id uuid, type text, title text, body text, url text, push_attempts integer, subscriptions jsonb
)
language sql
set search_path = ''
as $$
  with closed as (
    update public.notifications n
       set push_status = case when n.push_attempts >= 3 then 'failed' else 'skipped' end
     where n.push_status = 'pending'
       and (n.push_attempted_at is null or n.push_attempted_at < now() - interval '10 minutes')
       and (n.push_attempts >= 3
            or (n.type in ('weekly_digest', 'reminder_24h')
                and n.created_at < now() - interval '12 hours'))
  ), picked as (
    select n.id, n.user_id, n.created_at
      from public.notifications n
     where n.push_status = 'pending'
       and n.push_attempts < 3
       and (n.push_attempted_at is null or n.push_attempted_at < now() - interval '10 minutes')
       and (n.type not in ('weekly_digest', 'reminder_24h')
            or (p_include_proactive and n.created_at >= now() - interval '12 hours'))
     order by n.created_at, n.id
     limit p_limit
       for update skip locked
  ), with_devices as (
    select p.id, p.created_at, d.subscriptions,
           coalesce(sum(jsonb_array_length(d.subscriptions)) over (
             order by p.created_at, p.id rows between unbounded preceding and 1 preceding), 0) as before
      from picked p
      cross join lateral (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'id', ps.id, 'endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth)),
                 '[]'::jsonb) as subscriptions
          from (select * from public.push_subscriptions own
                 where own.user_id = p.user_id
                 order by own.updated_at desc, own.id
                 limit 5) ps
      ) d
  ), claimed as (
    update public.notifications n
       set push_attempts = n.push_attempts + 1, push_attempted_at = now()
      from with_devices w
     where n.id = w.id and w.before < p_limit
    returning n.id, n.type, n.title, n.body, n.url, n.push_attempts, n.created_at, w.subscriptions
  )
  select c.id, c.type, c.title, c.body, c.url, c.push_attempts, c.subscriptions
    from claimed c
   order by c.created_at, c.id;
$$;

revoke execute on function public.followed_sessions_to_join(timestamptz, timestamptz),
  public.enqueue_weekly_digest_notifications(text),
  public.enqueue_24h_reminder_notifications(text),
  public.claim_pending_push_notifications(integer, boolean)
  from public, anon, authenticated;
grant execute on function public.followed_sessions_to_join(timestamptz, timestamptz),
  public.enqueue_weekly_digest_notifications(text),
  public.enqueue_24h_reminder_notifications(text),
  public.claim_pending_push_notifications(integer, boolean)
  to service_role;

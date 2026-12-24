-- Notifications (specs/14-notifications.md). The whole schema, also for Web Push
-- and the scheduled reminders of the next phase, which need no migration.
--
--   * notification_preferences: what a person wants to hear about.
--   * push_subscriptions: their devices. Empty until the next phase.
--   * notifications: the in-app list, and the queue for push.
--   * notification_logs: what was already created, so nothing repeats.
--
-- Like every table here: RLS on with no policies, so only the Worker's secret
-- key reads them. Route code filters by the verified user's id.

create table public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  participation_updates boolean not null default true,
  topic_reminders boolean not null default true,
  updated_at timestamptz not null default now()
);
-- No row means the defaults: both on.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null
    check (type in ('report_locked', 'entered_top5', 'weekly_digest', 'reminder_24h')),
  title text not null,
  body text not null,
  -- A path inside the app. Never another site.
  url text not null check (url ~ '^/([^/]|$)'),
  is_read boolean not null default false,
  -- 'skipped' when the person had no device at the time.
  push_status text not null default 'skipped'
    check (push_status in ('pending', 'sent', 'skipped', 'failed')),
  push_attempts integer not null default 0 check (push_attempts >= 0),
  push_attempted_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_created_idx
  on public.notifications (user_id, created_at desc, id desc);
create index notifications_user_unread_idx
  on public.notifications (user_id) where not is_read;
create index notifications_push_pending_idx
  on public.notifications (created_at asc) where push_status = 'pending';

create table public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  dedupe_key text not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- 'proactive_daily' is the daily cap of the next phase, not a notification.
  type text not null
    check (type in ('report_locked', 'entered_top5', 'weekly_digest', 'reminder_24h', 'proactive_daily')),
  created_at timestamptz not null default now()
);

-- For the cascade when an account is deleted.
create index notification_logs_user_id_idx on public.notification_logs (user_id);

alter table public.notification_preferences enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_logs enable row level security;

revoke all on public.notification_preferences, public.push_subscriptions,
  public.notifications, public.notification_logs
  from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.notification_preferences,
  public.push_subscriptions, public.notifications, public.notification_logs
  to service_role;


-- "to the committee", by how its name starts: "ועדת הכספים" gives
-- "לוועדת הכספים", and "הוועדה לביטחון לאומי" gives "לוועדה לביטחון לאומי".
-- Mirrors toCommittee() in client/features/report/text.ts.
create function public.to_committee(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when btrim(p_name) ~ '^הוו?עדה' then regexp_replace(btrim(p_name), '^הוו?', 'לוו')
    when btrim(p_name) ~ '^ועד' then 'לו' || btrim(p_name)
    else 'לוועדת ' || btrim(p_name)
  end;
$$;

-- Tells everyone who took part that the session's report was locked. Safe to
-- call again: each person hears once per session. Does nothing without a real
-- report, so never for 'insufficient_data' or a session cancelled before its
-- lock. Returns how many notifications were created.
create function public.enqueue_report_locked_notifications(p_session_id integer)
returns integer
language sql
set search_path = ''
as $$
  with recipients as (
    select p.user_id, p.role_tier, r.participants_count,
           public.to_committee(c.name) as to_committee
      from public.session_reports r
      join public.session_report_participants p on p.session_id = r.session_id
      join public.sessions s on s.id = r.session_id
      join public.committees c on c.id = s.committee_id
      left join public.notification_preferences np on np.user_id = p.user_id
     where r.session_id = p_session_id
       and r.status = 'locked'
       and not s.is_classified
       and coalesce(np.participation_updates, true)
  ), logged as (
    insert into public.notification_logs (dedupe_key, user_id, type)
    select 'report_locked:' || recipients.user_id::text || ':' || p_session_id::text,
           recipients.user_id, 'report_locked'
      from recipients
    on conflict (dedupe_key) do nothing
    returning user_id
  ), created as (
    insert into public.notifications (user_id, type, title, body, url, push_status)
    select p.user_id, 'report_locked',
           case p.role_tier
             when 'authored_in_top5' then 'הנקודה שלך נכנסה לדו״ח לוועדה!'
             when 'supported_in_top5' then 'הקול שלך נכנס לדו״ח לוועדה'
             else 'הדו״ח ' || p.to_committee || ' נחתם'
           end,
           case p.role_tier
             when 'authored_in_top5' then
               'הדו״ח ' || p.to_committee
               || ' נחתם — הנקודה שכתבת בין 5 המובילות, יחד עם עוד '
               || greatest(p.participants_count - 1, 0)::text || ' אזרחים.'
             when 'supported_in_top5' then
               'נקודה שתמכת בה נכנסה ל-5 המובילות בדו״ח ' || p.to_committee
               || ' (יחד עם ' || p.participants_count::text
               || ' אזרחים). לצפייה ושיתוף.'
             else
               'תודה שהשתתפת! ' || p.participants_count::text
               || ' אזרחים קבעו יחד את 5 הנקודות המובילות לדיון. לצפייה בדו״ח המלא.'
           end,
           '/sessions/' || p_session_id::text || '/report',
           case when exists (
             select 1 from public.push_subscriptions ps where ps.user_id = p.user_id
           ) then 'pending' else 'skipped' end
      from logged
      join recipients p on p.user_id = logged.user_id
    returning 1
  )
  select count(*)::int from created;
$$;

-- Tells an author, once per suggestion, that it's in the Top 5 of a live draft.
-- Called after a support vote. Every condition and both inserts are one
-- statement, so parallel votes can't create two, and leaving the Top 5 and
-- coming back doesn't repeat it. Returns whether a notification was created.
create function public.maybe_enqueue_top5_notification(
  p_talkback_id uuid,
  p_min_participants integer default 5
) returns boolean
language sql
set search_path = ''
as $$
  with target as (
    select t.author_id, t.session_id, public.to_committee(c.name) as to_committee
      from public.talkbacks t
      join public.sessions s on s.id = t.session_id
      join public.committees c on c.id = s.committee_id
      left join public.notification_preferences np on np.user_id = t.author_id
     where t.id = p_talkback_id
       and t.support_count >= 2
       and public.session_is_open(t.session_id)
       and coalesce(np.participation_updates, true)
       -- Real competition: with 5 points or fewer, everyone is in.
       and (select count(*) from public.talkbacks q
             where q.session_id = t.session_id and q.support_count >= 1) > 5
       -- A live draft, like on the report page.
       and (select count(*) from public.session_participant_ids(t.session_id)) >= p_min_participants
       -- The D-15 order, like in session_report_data().
       and t.id in (
         select top.id from public.talkbacks top
          where top.session_id = t.session_id and top.support_count >= 1
          order by top.score desc, top.support_count desc, top.created_at asc, top.id asc
          limit 5)
  ), logged as (
    insert into public.notification_logs (dedupe_key, user_id, type)
    select 'entered_top5:' || target.author_id::text || ':' || p_talkback_id::text,
           target.author_id, 'entered_top5'
      from target
    on conflict (dedupe_key) do nothing
    returning user_id
  ), created as (
    insert into public.notifications (user_id, type, title, body, url, push_status)
    select target.author_id, 'entered_top5',
           'ההצעה שלך נכנסה ל-5 המובילות!',
           'הנקודה שכתבת ' || target.to_committee
           || ' כרגע בדרך לדו״ח. שתף אותה כדי לשמור עליה בפנים לפני הנעילה.',
           '/sessions/' || target.session_id::text,
           case when exists (
             select 1 from public.push_subscriptions ps where ps.user_id = target.author_id
           ) then 'pending' else 'skipped' end
      from logged
      join target on target.author_id = logged.user_id
    returning 1
  )
  select exists (select 1 from created);
$$;

revoke execute on function public.to_committee(text),
  public.enqueue_report_locked_notifications(integer),
  public.maybe_enqueue_top5_notification(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.to_committee(text),
  public.enqueue_report_locked_notifications(integer),
  public.maybe_enqueue_top5_notification(uuid, integer)
  to service_role;

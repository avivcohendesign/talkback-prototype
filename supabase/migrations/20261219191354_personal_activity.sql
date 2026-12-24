-- The Personal Area (specs/13-personal-area.md): two read-only functions about
-- one person's own participation. They add no table and change no data.
--
-- Only the Worker calls them, with the id of the verified caller. They never
-- return another person's id. p_show_demo follows SHOW_DEMO_DATA, like in
-- replace_user_preferences().

-- Sessions the person wrote or voted on that can still get a report.
--
-- Only sessions the public sees now, like due_report_sessions(): one that left
-- the public Knesset data is never locked, so it would stay here forever.
create function public.get_user_open_sessions(
  p_user_id uuid,
  p_min_participants integer default 5,
  p_show_demo boolean default false
) returns table (
  session_id integer,
  committee_id integer,
  committee_name text,
  -- The first agenda item, or the session's note. Null when there is neither.
  title text,
  starts_at timestamptz,
  lock_at timestamptz,
  has_authored boolean,
  has_supported boolean,
  -- Any vote: support, oppose or unsure.
  has_voted boolean,
  participants_count integer,
  qualifying_talkbacks_count integer,
  is_live_draft boolean,
  -- Due, and waiting for the sweep or for the first visitor to lock it.
  is_locking_pending boolean
)
language sql
stable
set search_path = ''
as $$
  with mine as (
    select t.session_id, true as authored, false as supported, false as voted
      from public.talkbacks t
     where t.author_id = p_user_id
    union all
    select t.session_id, false, v.vote = 'support', true
      from public.talkback_votes v
      join public.talkbacks t on t.id = v.talkback_id
     where v.user_id = p_user_id
  ), open_sessions as (
    select s.id, s.committee_id, s.note, s.starts_at,
           bool_or(mine.authored) as authored,
           bool_or(mine.supported) as supported,
           bool_or(mine.voted) as voted
      from mine
      join public.sessions s on s.id = mine.session_id
     where not s.is_cancelled
       and not s.is_classified
       and case when s.is_demo then p_show_demo else s.snapshot_public end
       and not exists (select 1 from public.session_reports r where r.session_id = s.id)
     group by s.id
  ), people as (
    -- The same people as session_participant_ids(), for all sessions at once.
    select everyone.session_id, count(distinct everyone.user_id)::int as n
      from (
        select t.session_id, t.author_id as user_id
          from public.talkbacks t
          join open_sessions o on o.id = t.session_id
        union all
        select t.session_id, v.user_id
          from public.talkback_votes v
          join public.talkbacks t on t.id = v.talkback_id
          join open_sessions o on o.id = t.session_id
      ) everyone
     group by everyone.session_id
  ), points as (
    select t.session_id, (count(*) filter (where t.support_count >= 1))::int as n
      from public.talkbacks t
      join open_sessions o on o.id = t.session_id
     group by t.session_id
  )
  select o.id, o.committee_id, c.name, coalesce(item.name, o.note),
         o.starts_at, o.starts_at - interval '2 hours',
         o.authored, o.supported, o.voted,
         people.n, points.n,
         people.n >= p_min_participants and points.n >= 1,
         now() >= o.starts_at - interval '2 hours'
    from open_sessions o
    join public.committees c on c.id = o.committee_id
    join people on people.session_id = o.id
    join points on points.session_id = o.id
    left join lateral (
      select i.name
        from public.session_items i
       where i.session_id = o.id and i.removed_at is null
       order by i.ordinal, i.id
       limit 1
    ) item on true
   order by o.starts_at, o.id;
$$;

-- The person's closed sessions, newest first, and two counters.
--
-- Returns { locked_count, in_top5_count, items, has_more }. The counters cover
-- all pages and count only real reports: never 'insufficient_data', and never
-- a session that was cancelled before its lock.
create function public.get_user_report_history(
  p_user_id uuid,
  p_limit integer default 20,
  p_offset integer default 0,
  p_show_demo boolean default false
) returns jsonb
language sql
stable
set search_path = ''
as $$
  with closed as (
    select r.status as entry_type, p.role_tier, r.participants_count, r.locked_at,
           s.starts_at <> r.locked_session_starts_at as rescheduled_after_lock,
           r.locked_at as sort_at,
           -- A report stays public after its session left the Knesset data.
           true as has_page,
           s.id as session_id, s.committee_id, s.note, s.starts_at, s.is_cancelled
      from public.session_report_participants p
      join public.session_reports r on r.session_id = p.session_id
      join public.sessions s on s.id = p.session_id
     where p.user_id = p_user_id
       and not s.is_classified
       and (not s.is_demo or p_show_demo)
  ), cancelled as (
    select 'cancelled_before_lock'::text, 'participated_only'::text,
           null::integer, null::timestamptz, false,
           coalesce(s.source_updated_at, s.starts_at),
           s.snapshot_public or s.is_demo,
           s.id, s.committee_id, s.note, s.starts_at, s.is_cancelled
      from public.sessions s
     where s.is_cancelled
       and not s.is_classified
       and (not s.is_demo or p_show_demo)
       and not exists (select 1 from public.session_reports r where r.session_id = s.id)
       and s.id in (
         select t.session_id from public.talkbacks t where t.author_id = p_user_id
         union
         select t.session_id
           from public.talkback_votes v
           join public.talkbacks t on t.id = v.talkback_id
          where v.user_id = p_user_id
       )
  ), page as (
    -- One more than asked for, to know whether there are more.
    select entry.*, row_number() over (order by entry.sort_at desc, entry.session_id desc) as n
      from (select * from closed union all select * from cancelled) entry
     order by entry.sort_at desc, entry.session_id desc
     limit p_limit + 1 offset p_offset
  )
  select jsonb_build_object(
    'locked_count', (select count(*) from closed where entry_type = 'locked'),
    'in_top5_count', (
      select count(*) from closed
       where entry_type = 'locked'
         and role_tier in ('authored_in_top5', 'supported_in_top5')),
    'has_more', (select count(*) > p_limit from page),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
          'session_id', page.session_id,
          'committee_id', page.committee_id,
          'committee_name', c.name,
          'title', coalesce(item.name, page.note),
          'entry_type', page.entry_type,
          'role_tier', page.role_tier,
          'participants_count', page.participants_count,
          'locked_at', page.locked_at,
          'starts_at', page.starts_at,
          'is_cancelled', page.is_cancelled,
          'rescheduled_after_lock', page.rescheduled_after_lock,
          'has_page', page.has_page
        ) order by page.n)
        from page
        join public.committees c on c.id = page.committee_id
        left join lateral (
          select i.name
            from public.session_items i
           where i.session_id = page.session_id and i.removed_at is null
           order by i.ordinal, i.id
           limit 1
        ) item on true
       where page.n <= p_offset::bigint + p_limit), '[]'::jsonb)
  );
$$;

revoke execute on function
  public.get_user_open_sessions(uuid, integer, boolean),
  public.get_user_report_history(uuid, integer, integer, boolean)
  from public, anon, authenticated;
grant execute on function
  public.get_user_open_sessions(uuid, integer, boolean),
  public.get_user_report_history(uuid, integer, integer, boolean)
  to service_role;

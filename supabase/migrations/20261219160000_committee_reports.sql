-- Committee reports (specs/12-committee-report.md).
--
--   * session_reports: one immutable snapshot per session, taken at T-2 hours.
--   * session_report_participants: who took part, and how it ended for them.
--   * Participation now closes 2 hours before the session starts, and stays
--     closed once a report exists (amends D-16).
--
-- Like every table here: RLS on with no policies, so only the Worker's secret
-- key reads them. Route code decides who sees what.

create table public.session_reports (
  session_id integer primary key references public.sessions (id) on delete cascade,
  status text not null check (status in ('locked', 'insufficient_data')),
  locked_at timestamptz not null default now(),
  -- sessions.starts_at at lock time, to detect a later reschedule.
  locked_session_starts_at timestamptz not null,
  participants_count integer not null check (participants_count >= 0),
  talkbacks_count integer not null check (talkbacks_count >= 0),
  qualifying_talkbacks_count integer not null check (qualifying_talkbacks_count >= 0),
  -- Up to 5 objects, see session_report_data(). Public: never put an author,
  -- a user id or an email in here (D-12, D-13).
  ranked_points jsonb not null default '[]'::jsonb
    check (jsonb_typeof(ranked_points) = 'array' and jsonb_array_length(ranked_points) <= 5),
  check (status = 'locked' or ranked_points = '[]'::jsonb)
);

create table public.session_report_participants (
  session_id integer not null references public.session_reports (session_id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role_tier text not null
    check (role_tier in ('authored_in_top5', 'supported_in_top5', 'participated_only')),
  authored_top5_ids uuid[] not null default '{}',
  supported_top5_ids uuid[] not null default '{}',
  -- Copied from session_reports, so "my reports, newest first" needs no join.
  locked_at timestamptz not null,
  primary key (session_id, user_id)
);

create index session_report_participants_user_locked_idx
  on public.session_report_participants (user_id, locked_at desc);

-- Looking up a person's open sessions needs talkbacks by author and votes by
-- user. Both indexes exist since the foundation migration:
-- talkbacks_author_id_session_id_idx and talkback_votes_user_id_idx.

alter table public.session_reports enable row level security;
alter table public.session_report_participants enable row level security;

-- A report never changes, so the server can add and read rows, nothing else.
-- Cascades still work: they run as the table's owner.
revoke all on public.session_reports, public.session_report_participants
  from public, anon, authenticated, service_role;
grant select, insert on public.session_reports, public.session_report_participants
  to service_role;


-- ===========================================================================
-- The participation window (D-16, amended)
-- ===========================================================================

-- Open = not cancelled, not classified, more than 2 hours before the start,
-- and no report yet. The last part keeps a session closed when it's
-- rescheduled after its report was locked. Mirrored by isParticipationOpen()
-- in shared/participation.ts.
create or replace function public.session_is_open(p_session_id integer)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select not s.is_cancelled
        and not s.is_classified
        and now() < s.starts_at - interval '2 hours'
        and not exists (select 1 from public.session_reports r where r.session_id = s.id)
       from public.sessions s
      where s.id = p_session_id),
    false
  );
$$;

-- The same as before, plus the row lock. lock_session_report() takes the
-- session row FOR UPDATE, so a write either commits before the snapshot and is
-- in it, or waits and then finds the session closed. KEY SHARE doesn't block
-- other writers or the Knesset sync.
create or replace function public.talkbacks_before_insert_fn()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.sessions s where s.id = new.session_id for key share;

  if not public.session_is_open(new.session_id) then
    raise exception 'participation_closed'
      using hint = 'The session is cancelled or classified, or participation has ended.';
  end if;

  -- Serialise concurrent inserts by the same author on the same session, so
  -- two parallel requests can't both see "2 so far" and make it 4.
  perform pg_advisory_xact_lock(
    hashtext('talkbacks:' || new.session_id::text || ':' || new.author_id::text)
  );

  if (select count(*) from public.talkbacks t
       where t.session_id = new.session_id
         and t.author_id = new.author_id) >= 3 then
    raise exception 'limit_reached'
      using hint = 'At most 3 talkbacks per user per session.';
  end if;

  return new;
end;
$$;

create or replace function public.talkback_votes_before_write_fn()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_session_id integer;
  v_author_id uuid;
begin
  if tg_op = 'DELETE' then
    -- A cascade runs inside the FK's own trigger. Never block it.
    if pg_trigger_depth() > 1 then
      return old;
    end if;
    select t.session_id into v_session_id
      from public.talkbacks t where t.id = old.talkback_id;
    if not found then
      return old;
    end if;
    perform 1 from public.sessions s where s.id = v_session_id for key share;
    if not public.session_is_open(v_session_id) then
      raise exception 'participation_closed'
        using hint = 'Votes are frozen 2 hours before the session starts.';
    end if;
    return old;
  end if;

  -- INSERT or UPDATE
  select t.session_id, t.author_id into v_session_id, v_author_id
    from public.talkbacks t where t.id = new.talkback_id;

  if v_author_id = new.user_id then
    raise exception 'own_talkback'
      using hint = 'You cannot vote on your own talkback.';
  end if;

  perform 1 from public.sessions s where s.id = v_session_id for key share;
  if not public.session_is_open(v_session_id) then
    raise exception 'participation_closed'
      using hint = 'Votes are frozen 2 hours before the session starts.';
  end if;

  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;

  return new;
end;
$$;

-- New: an author can't take a talkback back once participation closed, because
-- it may be in the report. Deleting the whole session or the author's account
-- still cascades: those deletes come from the FK's own trigger, so the depth
-- is more than 1.
create function public.talkbacks_before_delete_fn()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if pg_trigger_depth() > 1 then
    return old;
  end if;
  perform 1 from public.sessions s where s.id = old.session_id for key share;
  if not public.session_is_open(old.session_id) then
    raise exception 'participation_closed'
      using hint = 'Talkbacks cannot be deleted once participation has ended.';
  end if;
  return old;
end;
$$;

create trigger talkbacks_before_delete
  before delete on public.talkbacks
  for each row execute function public.talkbacks_before_delete_fn();


-- ===========================================================================
-- Building and locking a report
-- ===========================================================================

-- Everyone who wrote or voted on a session, once each. Internal: user ids.
create function public.session_participant_ids(p_session_id integer)
returns setof uuid
language sql
stable
set search_path = ''
as $$
  select t.author_id from public.talkbacks t where t.session_id = p_session_id
  union
  select v.user_id
    from public.talkback_votes v
    join public.talkbacks t on t.id = v.talkback_id
   where t.session_id = p_session_id;
$$;

-- The counts and the Top 5 (D-15) right now. Used by the live draft and by the
-- lock, so the two can't disagree. Public data only: no author, no user id.
create function public.session_report_data(p_session_id integer)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with people as (
    select count(*)::int as n from public.session_participant_ids(p_session_id)
  ), top as (
    select t.*, row_number() over (
        order by t.score desc, t.support_count desc, t.created_at asc, t.id asc
      ) as rank
      from public.talkbacks t
     where t.session_id = p_session_id and t.support_count >= 1
     order by t.score desc, t.support_count desc, t.created_at asc, t.id asc
     limit 5
  )
  select jsonb_build_object(
    'participants_count', people.n,
    'talkbacks_count', (
      select count(*) from public.talkbacks t where t.session_id = p_session_id),
    'qualifying_talkbacks_count', (
      select count(*) from public.talkbacks t
       where t.session_id = p_session_id and t.support_count >= 1),
    'ranked_points', coalesce((
      select jsonb_agg(jsonb_build_object(
          'rank', top.rank,
          'talkback_id', top.id,
          'text', top.body,
          'support_count', top.support_count,
          'oppose_count', top.oppose_count,
          'unsure_count', top.unsure_count,
          'score', top.score,
          'support_pct', case when people.n > 0
            then least(100, round((top.support_count::numeric / people.n) * 100)::int)
            else 0 end,
          'source_talkback_ids', jsonb_build_array(top.id)
        ) order by top.rank)
        from top), '[]'::jsonb)
  )
  from people;
$$;

-- Locks a session's report, once. Safe to call again and from two places at
-- the same time: the second caller waits and gets the stored row back.
--
-- Returns { outcome, newly_locked, report }. outcome is 'newly_locked',
-- 'already_locked', 'not_found' (missing or classified), 'cancelled' or
-- 'not_due'. report is null for the last three.
create function public.lock_session_report(
  p_session_id integer,
  p_min_participants integer default 5
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_session record;
  v_report public.session_reports;
  v_data jsonb;
  v_locked boolean;
begin
  if p_min_participants is null or p_min_participants < 1 then
    raise exception 'p_min_participants must be at least 1';
  end if;

  select s.is_classified, s.is_cancelled, s.starts_at into v_session
    from public.sessions s where s.id = p_session_id for update;
  if not found or v_session.is_classified then
    return jsonb_build_object('outcome', 'not_found', 'newly_locked', false, 'report', null);
  end if;

  select * into v_report from public.session_reports r where r.session_id = p_session_id;
  if found then
    return jsonb_build_object(
      'outcome', 'already_locked', 'newly_locked', false, 'report', to_jsonb(v_report));
  end if;

  if v_session.is_cancelled then
    return jsonb_build_object('outcome', 'cancelled', 'newly_locked', false, 'report', null);
  end if;
  if now() < v_session.starts_at - interval '2 hours' then
    return jsonb_build_object('outcome', 'not_due', 'newly_locked', false, 'report', null);
  end if;

  v_data := public.session_report_data(p_session_id);
  v_locked := (v_data ->> 'participants_count')::int >= p_min_participants
    and (v_data ->> 'qualifying_talkbacks_count')::int >= 1;

  insert into public.session_reports (
    session_id, status, locked_session_starts_at, participants_count,
    talkbacks_count, qualifying_talkbacks_count, ranked_points
  ) values (
    p_session_id,
    case when v_locked then 'locked' else 'insufficient_data' end,
    v_session.starts_at,
    (v_data ->> 'participants_count')::int,
    (v_data ->> 'talkbacks_count')::int,
    (v_data ->> 'qualifying_talkbacks_count')::int,
    case when v_locked then v_data -> 'ranked_points' else '[]'::jsonb end
  ) returning * into v_report;

  -- Everyone who took part, also when there wasn't enough for a report. Only a
  -- 'support' vote counts as supporting a point in the Top 5.
  insert into public.session_report_participants (
    session_id, user_id, role_tier, authored_top5_ids, supported_top5_ids, locked_at
  )
  select p_session_id, mine.user_id,
         case when cardinality(mine.authored) > 0 then 'authored_in_top5'
              when cardinality(mine.supported) > 0 then 'supported_in_top5'
              else 'participated_only' end,
         mine.authored, mine.supported, v_report.locked_at
    from (
      select people.user_id,
             array(
               select t.id
                 from jsonb_array_elements(v_report.ranked_points) point
                 join public.talkbacks t on t.id = (point ->> 'talkback_id')::uuid
                where t.author_id = people.user_id
                order by (point ->> 'rank')::int
             ) as authored,
             array(
               select v.talkback_id
                 from jsonb_array_elements(v_report.ranked_points) point
                 join public.talkback_votes v on v.talkback_id = (point ->> 'talkback_id')::uuid
                where v.user_id = people.user_id and v.vote = 'support'
                order by (point ->> 'rank')::int
             ) as supported
        from public.session_participant_ids(p_session_id) as people (user_id)
    ) mine;

  return jsonb_build_object(
    'outcome', 'newly_locked', 'newly_locked', true, 'report', to_jsonb(v_report));
end;
$$;

-- What the scheduled sweep still has to lock, the latest sessions first. Only
-- sessions the public can see: a lock makes the report public for good, so it
-- must not bring back a session that the Knesset sync has hidden.
create function public.due_report_sessions(p_limit integer)
returns setof integer
language sql
stable
set search_path = ''
as $$
  select s.id
    from public.sessions s
   where s.starts_at <= now() + interval '2 hours'
     and s.snapshot_public and not s.is_classified and not s.is_cancelled
     and not exists (select 1 from public.session_reports r where r.session_id = s.id)
   order by s.starts_at desc, s.id
   limit p_limit;
$$;

revoke execute on function public.talkbacks_before_delete_fn(),
  public.session_participant_ids(integer), public.session_report_data(integer),
  public.lock_session_report(integer, integer), public.due_report_sessions(integer)
  from public, anon, authenticated;
grant execute on function public.talkbacks_before_delete_fn(),
  public.session_participant_ids(integer), public.session_report_data(integer),
  public.lock_session_report(integer, integer), public.due_report_sessions(integer)
  to service_role;

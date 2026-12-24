-- Talkback (טוקבק) - Phase 1 foundation schema.
--
-- Every MVP table for all three tracks, in one migration (D-1), so the tracks
-- never write competing migrations. See specs/01-foundation.md §2.1.
--
-- Conventions (copied from the starter kit's events example):
--   * `create ... if not exists`, comments explain the why.
--   * Invariants are constraints or triggers: the database is the last place
--     bad data can be stopped, and the only one that can't be skipped.
--   * Row Level Security ON with NO policies on every table. The browser's
--     publishable key reads nothing; all access goes through the Hono server,
--     whose secret key bypasses RLS. Route code is the access control.
--   * Knesset mirror tables use the Knesset's own integer ids (D-2). Demo rows
--     use NEGATIVE ids (D-21), which real Knesset ids never are.


-- ===========================================================================
-- Knesset mirror (written only by the sync, Track A)
-- ===========================================================================

create table if not exists public.committees (
  id integer primary key,                     -- KNS_Committee.Id
  knesset_num integer not null,
  name text not null,
  type_id integer,                            -- CommitteeTypeID
  type_desc text,                             -- ועדה ראשית / מיוחדת / משנה / משותפת / ועדת הכנסת
  category_desc text,
  -- No FK: the parent may be outside the synced scope.
  parent_committee_id integer,
  start_date timestamptz,
  finish_date timestamptz,
  source_updated_at timestamptz,              -- LastUpdatedDate (bulk-touched, informational only)
  synced_at timestamptz not null default now(),
  -- Demo rows have negative ids (D-21). Generated, so it can't drift.
  is_demo boolean generated always as (id < 0) stored
);
-- We deliberately don't store KNS_Committee.IsCurrent: it's unreliable.

create index if not exists committees_knesset_num_idx
  on public.committees (knesset_num);


create table if not exists public.sessions (
  id integer primary key,                     -- KNS_CommitteeSession.Id
  -- No cascade: real sessions are never deleted, and a committee is not
  -- deleted out from under its sessions.
  committee_id integer not null references public.committees (id),
  knesset_num integer not null,
  number integer,                             -- usually null before the session happens
  starts_at timestamptz not null,
  finished_at timestamptz,
  location text,
  note text,                                  -- keeps its \n line breaks
  knesset_status_id integer not null,         -- raw StatusID: 192 active, 193 cancelled
  -- Generated from the raw value (D-5), so the two can never disagree.
  is_cancelled boolean generated always as (knesset_status_id = 193) stored,
  -- TypeID = 160. Stored, but never returned by public APIs (S-4).
  -- No default on purpose: the sync must decide, never "assume public".
  is_classified boolean not null,
  is_demo boolean generated always as (id < 0) stored,
  -- Change tracking (D-20). change_state never goes back to 'none'.
  change_state text not null default 'none'
    check (change_state in ('none', 'updated')),
  changed_fields text[] not null default '{}'
    check (changed_fields <@ array['starts_at', 'location', 'agenda']::text[]),
  changed_at timestamptz,
  content_hash text,
  source_updated_at timestamptz,
  first_seen_at timestamptz not null default now(),
  synced_at timestamptz not null default now()
);

-- The public feed: upcoming/recent, never classified.
create index if not exists sessions_public_starts_at_idx
  on public.sessions (starts_at) where not is_classified;
create index if not exists sessions_committee_id_starts_at_idx
  on public.sessions (committee_id, starts_at);


create table if not exists public.session_items (
  id integer primary key,                     -- KNS_CmtSessionItem.Id
  session_id integer not null references public.sessions (id) on delete cascade,
  item_id integer not null,                   -- the underlying bill/topic; not unique
  ordinal integer not null,
  name text not null,
  item_type_id integer not null,              -- 2 bill, 11 committee topic, 6000 action by law
  item_status_id integer,                     -- the UNDERLYING item's status
  -- Set when the item disappears from the source; cleared if it comes back (D-20).
  removed_at timestamptz,
  source_updated_at timestamptz,
  synced_at timestamptz not null default now()
);

create index if not exists session_items_session_id_ordinal_idx
  on public.session_items (session_id, ordinal);


-- Operational log of sync runs (D-24). Written by Track A.
create table if not exists public.sync_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running'
    check (status in ('running', 'ok', 'failed')),
  sessions_upserted integer check (sessions_upserted >= 0),
  items_upserted integer check (items_upserted >= 0),
  error text
);

create index if not exists sync_runs_status_started_at_idx
  on public.sync_runs (status, started_at desc);


-- ===========================================================================
-- Topics and AI output (Track B)
-- ===========================================================================

-- A closed, curated list (D-17). Slugs are NEVER renamed: saved preferences
-- and session_topics point at them. Change wording with a new migration.
create table if not exists public.topics (
  id text primary key check (id ~ '^[a-z][a-z0-9-]*$'),
  name_he text not null unique,
  sort_order integer not null
);

-- Inserted here (not in the seed) so every environment has them (D-17).
insert into public.topics (id, name_he, sort_order) values
  ('economy',         'כלכלה ותקציב',      1),
  ('health',          'בריאות',            2),
  ('education',       'חינוך',             3),
  ('security',        'ביטחון',            4),
  ('justice',         'משפט וחוקה',        5),
  ('welfare',         'רווחה ועבודה',      6),
  ('housing',         'דיור ובינוי',       7),
  ('environment',     'סביבה ואנרגיה',     8),
  ('transport',       'תחבורה',            9),
  ('local-gov',       'פנים ושלטון מקומי', 10),
  ('foreign-affairs', 'חוץ ותפוצות',       11),
  ('science-tech',    'מדע וטכנולוגיה',    12),
  ('culture-sport',   'תרבות וספורט',      13),
  ('other',           'אחר',               14)
on conflict (id) do nothing;


create table if not exists public.session_topics (
  session_id integer not null references public.sessions (id) on delete cascade,
  -- The FK is what limits Track B's classifier to the curated list.
  topic_id text not null references public.topics (id),
  source text not null check (source in ('ai', 'manual')),
  confidence real check (confidence between 0 and 1),
  primary key (session_id, topic_id)
);

-- Filtering the feed by topic.
create index if not exists session_topics_topic_id_idx
  on public.session_topics (topic_id);


create table if not exists public.session_explanations (
  session_id integer primary key references public.sessions (id) on delete cascade,
  summary_he text not null,
  provider text not null,                     -- 'mock', 'gemini'
  model text,
  -- Hash of the input, so we know to regenerate when the agenda changes.
  input_hash text not null,
  generated_at timestamptz not null default now()
);


-- ===========================================================================
-- Participation (Track C)
-- ===========================================================================

-- One entity for everything a citizen writes on a session (D-11).
-- Immutable: no editing, no updated_at. Hard-deleted by its author (D-16).
create table if not exists public.talkbacks (
  id uuid primary key default gen_random_uuid(),
  session_id integer not null references public.sessions (id) on delete cascade,
  -- Stored for ownership and cascades. NEVER returned by a public API (D-12/D-13).
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 10 and 1000),
  -- Maintained by the trigger on talkback_votes (D-6). Never written by hand.
  support_count integer not null default 0 check (support_count >= 0),
  oppose_count integer not null default 0 check (oppose_count >= 0),
  unsure_count integer not null default 0 check (unsure_count >= 0),
  -- Net score for ranking (D-15). `unsure` is neutral.
  score integer generated always as (support_count - oppose_count) stored,
  created_at timestamptz not null default now()
);

-- Chronological list per session.
create index if not exists talkbacks_session_id_created_at_idx
  on public.talkbacks (session_id, created_at);
-- Top 5 ranking (D-15): an index scan, not an aggregate.
create index if not exists talkbacks_session_id_ranking_idx
  on public.talkbacks (session_id, score desc, support_count desc, created_at asc, id);
-- The per-user limit check, and "my talkbacks".
create index if not exists talkbacks_author_id_session_id_idx
  on public.talkbacks (author_id, session_id);


create table if not exists public.talkback_votes (
  talkback_id uuid not null references public.talkbacks (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  vote text not null check (vote in ('support', 'oppose', 'unsure')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- One vote per user per talkback. Changing it is an upsert (D-14).
  primary key (talkback_id, user_id)
);

create index if not exists talkback_votes_user_id_idx
  on public.talkback_votes (user_id);


-- One row per session: the latest delivery attempt of the Top 5 report (D-19).
create table if not exists public.report_deliveries (
  session_id integer primary key references public.sessions (id) on delete cascade,
  recipient text not null,                    -- REPORT_RECIPIENT at send time
  status text not null check (status in ('sent', 'failed')),
  provider text not null,                     -- 'mock', ...
  provider_message_id text,
  top5_snapshot jsonb not null,               -- exactly what was sent, for audit
  error text,
  attempted_at timestamptz not null default now(),
  sent_at timestamptz,
  check (status <> 'sent' or sent_at is not null)
);


-- ===========================================================================
-- "שלי" preferences (Track A)
-- ===========================================================================

create table if not exists public.user_committee_prefs (
  user_id uuid not null references auth.users (id) on delete cascade,
  committee_id integer not null references public.committees (id) on delete cascade,
  primary key (user_id, committee_id)
);

create index if not exists user_committee_prefs_committee_id_idx
  on public.user_committee_prefs (committee_id);

create table if not exists public.user_topic_prefs (
  user_id uuid not null references auth.users (id) on delete cascade,
  topic_id text not null references public.topics (id),
  primary key (user_id, topic_id)
);


-- ===========================================================================
-- Participation rules, enforced in the database (D-14, D-16)
--
-- Errors raised here use SQLSTATE P0001 with the API error code as the
-- message ('participation_closed', 'limit_reached', 'own_talkback'), so a
-- handler that skipped its own check still gets a recognisable error.
-- ===========================================================================

-- The participation window (D-16), defined ONCE. Mirrored in TypeScript by
-- isParticipationOpen() in shared/participation.ts.
-- A missing session counts as closed.
create or replace function public.session_is_open(p_session_id integer)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select not s.is_cancelled and not s.is_classified and now() < s.starts_at
       from public.sessions s
      where s.id = p_session_id),
    false
  );
$$;


-- Before inserting a talkback: the window must be open, and the author may
-- have at most 3 talkbacks on this session.
create or replace function public.talkbacks_before_insert_fn()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.session_is_open(new.session_id) then
    raise exception 'participation_closed'
      using hint = 'The session is cancelled, classified, or has already started.';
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

drop trigger if exists talkbacks_before_insert on public.talkbacks;
create trigger talkbacks_before_insert
  before insert on public.talkbacks
  for each row execute function public.talkbacks_before_insert_fn();


-- Before any vote write: the window must be open, and you can't vote on your
-- own talkback.
--
-- Deletes that come from a CASCADE are always allowed: deleting your own
-- talkback (allowed any time, D-16), deleting a user (invariant 4), and demo
-- cleanup all cascade into talkback_votes, and must not be blocked by a
-- closed window. A cascade runs inside the FK's own trigger, so
-- pg_trigger_depth() > 1; and once the parent talkback is gone the lookup
-- below finds nothing.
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
    if pg_trigger_depth() > 1 then
      return old;
    end if;
    select t.session_id into v_session_id
      from public.talkbacks t where t.id = old.talkback_id;
    if not found then
      return old;
    end if;
    if not public.session_is_open(v_session_id) then
      raise exception 'participation_closed'
        using hint = 'Votes are frozen once the session starts.';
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

  if not public.session_is_open(v_session_id) then
    raise exception 'participation_closed'
      using hint = 'Votes are frozen once the session starts.';
  end if;

  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists talkback_votes_before_write on public.talkback_votes;
create trigger talkback_votes_before_write
  before insert or update or delete on public.talkback_votes
  for each row execute function public.talkback_votes_before_write_fn();


-- Keeps support/oppose/unsure_count equal to count(*) per value (invariant 3),
-- in the same transaction as the vote (D-6).
--   insert: +1 to the new value
--   delete: -1 from the old value
--   update: move 1 from the old value to the new one (if it changed)
create or replace function public.talkback_votes_count_fn()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op in ('DELETE', 'UPDATE') then
    update public.talkbacks set
      support_count = support_count - (old.vote = 'support')::int,
      oppose_count  = oppose_count  - (old.vote = 'oppose')::int,
      unsure_count  = unsure_count  - (old.vote = 'unsure')::int
    where id = old.talkback_id;
  end if;

  if tg_op in ('INSERT', 'UPDATE') then
    update public.talkbacks set
      support_count = support_count + (new.vote = 'support')::int,
      oppose_count  = oppose_count  + (new.vote = 'oppose')::int,
      unsure_count  = unsure_count  + (new.vote = 'unsure')::int
    where id = new.talkback_id;
  end if;

  return null; -- AFTER trigger: the return value is ignored
end;
$$;

drop trigger if exists talkback_votes_count on public.talkback_votes;
create trigger talkback_votes_count
  after insert or update or delete on public.talkback_votes
  for each row execute function public.talkback_votes_count_fn();


-- These functions are internal. Don't expose them through the Data API's RPC
-- endpoint to the browser keys; the server's service_role keeps access.
revoke execute on function public.session_is_open(integer) from public, anon, authenticated;
revoke execute on function public.talkbacks_before_insert_fn() from public, anon, authenticated;
revoke execute on function public.talkback_votes_before_write_fn() from public, anon, authenticated;
revoke execute on function public.talkback_votes_count_fn() from public, anon, authenticated;


-- ===========================================================================
-- Row Level Security: ON, with NO policies, on EVERY table (invariant 6).
-- Do not add policies. Decide who sees what in server/routes/.
-- ===========================================================================
alter table public.committees            enable row level security;
alter table public.sessions              enable row level security;
alter table public.session_items         enable row level security;
alter table public.sync_runs             enable row level security;
alter table public.topics                enable row level security;
alter table public.session_topics        enable row level security;
alter table public.session_explanations  enable row level security;
alter table public.talkbacks             enable row level security;
alter table public.talkback_votes        enable row level security;
alter table public.report_deliveries     enable row level security;
alter table public.user_committee_prefs  enable row level security;
alter table public.user_topic_prefs      enable row level security;

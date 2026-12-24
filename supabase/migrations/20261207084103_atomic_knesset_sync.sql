-- Additive rollout. Existing real sessions need a verified publication before
-- the new Worker displays them. Old Workers can still use the original schema.
alter table public.sessions add column snapshot_public boolean not null default false;
alter table public.sync_runs add column published_knesset_num integer;

-- All writer RPCs serialize on the same transaction lock. The monotonically
-- increasing run ID is the ownership token; expirations use the DB clock.
create function public.claim_knesset_sync() returns bigint
language plpgsql set search_path = pg_catalog, public as $$
declare
  run_id bigint;
begin
  perform pg_advisory_xact_lock(26401, 1);
  update public.sync_runs set status = 'failed', finished_at = clock_timestamp(),
    error = 'Lease expired'
    where status = 'running' and started_at <= clock_timestamp() - interval '10 minutes';
  if exists (select 1 from public.sync_runs where status = 'running') then
    return null;
  end if;
  insert into public.sync_runs (started_at)
    values (clock_timestamp()) returning id into run_id;
  return run_id;
end;
$$;

create function public.fail_knesset_sync(p_run bigint, p_error text) returns boolean
language plpgsql set search_path = pg_catalog, public as $$
begin
  perform pg_advisory_xact_lock(26401, 1);
  update public.sync_runs set status = 'failed', finished_at = clock_timestamp(),
    error = left(p_error, 120)
    where id = p_run and status = 'running'
      and started_at > clock_timestamp() - interval '10 minutes';
  return found;
end;
$$;

create function public.publish_knesset_snapshot(
  p_run bigint, p_knesset integer, p_committees jsonb, p_sessions jsonb, p_items jsonb
) returns jsonb
language plpgsql set search_path = pg_catalog, public as $$
declare
  published_at timestamptz;
  changed integer;
begin
  perform pg_advisory_xact_lock(26401, 1);
  published_at := clock_timestamp();
  if not exists (select 1 from public.sync_runs where id = p_run and status = 'running'
    and started_at > published_at - interval '10 minutes') then
    raise exception 'Invalid sync lease';
  end if;
  if p_knesset is null or p_knesset <= 0 or jsonb_array_length(p_committees) < 1
    or p_sessions is null or p_items is null or p_committees is null
    or exists (select 1 from jsonb_populate_recordset(null::public.committees, p_committees) c
      where c.id <= 0 or c.knesset_num is distinct from p_knesset)
    or exists (
      select 1 from jsonb_populate_recordset(null::public.sessions, p_sessions) s
      left join jsonb_populate_recordset(null::public.committees, p_committees) c on c.id = s.committee_id
      where s.id <= 0 or s.knesset_num is distinct from p_knesset or c.id is null
        or (s.snapshot_public and (s.is_classified or s.knesset_status_id not in (192, 193)))
    ) or exists (
      select 1 from jsonb_populate_recordset(null::public.session_items, p_items) i
      left join jsonb_populate_recordset(null::public.sessions, p_sessions) s
        on s.id = i.session_id and s.snapshot_public
      where i.id <= 0 or i.removed_at is not null or s.id is null
    ) then
    raise exception 'Invalid snapshot scope';
  end if;

  insert into public.committees (id, knesset_num, name, type_id, type_desc, category_desc, parent_committee_id, start_date, finish_date, source_updated_at, synced_at)
    select r.id, r.knesset_num, r.name, r.type_id, r.type_desc, r.category_desc, r.parent_committee_id, r.start_date, r.finish_date, r.source_updated_at, published_at
    from jsonb_populate_recordset(null::public.committees, p_committees) r
    on conflict (id) do update set
      knesset_num = excluded.knesset_num,
      name = excluded.name,
      type_id = excluded.type_id,
      type_desc = excluded.type_desc,
      category_desc = excluded.category_desc,
      parent_committee_id = excluded.parent_committee_id,
      start_date = excluded.start_date,
      finish_date = excluded.finish_date,
      source_updated_at = excluded.source_updated_at,
      synced_at = excluded.synced_at;
  with agendas as (
    select i.session_id, jsonb_agg(jsonb_build_array(i.id, i.ordinal, i.item_id,
      i.name, i.item_type_id, i.item_status_id) order by i.ordinal, i.id) as agenda
    from jsonb_populate_recordset(null::public.session_items, p_items) i
    group by i.session_id
  ), incoming as (
    select r.*, concat_ws(':', md5(to_jsonb(extract(epoch from r.starts_at))::text),
      md5(coalesce(to_jsonb(r.location)::text, 'null')),
      md5(coalesce(a.agenda, '[]'::jsonb)::text)) as hash
    from jsonb_populate_recordset(null::public.sessions, p_sessions) r
    left join agendas a on a.session_id = r.id
  ), diffs as (
    select r.*, array(
      select name from unnest(array['starts_at', 'location', 'agenda']) with ordinality as f(name, n)
      where length(s.content_hash) = 98
        and split_part(s.content_hash, ':', f.n::integer) <> split_part(r.hash, ':', f.n::integer)
      order by f.n
    ) as fields
    from incoming r left join public.sessions s on s.id = r.id
  ), updated as (
    insert into public.sessions as s (id, committee_id, knesset_num, number, starts_at, finished_at, location, note, knesset_status_id, is_classified, snapshot_public, source_updated_at,
      content_hash, change_state, changed_fields, changed_at, synced_at)
      select d.id, d.committee_id, d.knesset_num, d.number, d.starts_at, d.finished_at, d.location, d.note, d.knesset_status_id, d.is_classified, d.snapshot_public, d.source_updated_at, d.hash,
        case when cardinality(d.fields) > 0 then 'updated' else 'none' end,
        d.fields, case when cardinality(d.fields) > 0 then published_at end, published_at
      from diffs d
      on conflict (id) do update set
        committee_id = excluded.committee_id,
        knesset_num = excluded.knesset_num,
        number = excluded.number,
        starts_at = excluded.starts_at,
        finished_at = excluded.finished_at,
        location = excluded.location,
        note = excluded.note,
        knesset_status_id = excluded.knesset_status_id,
        is_classified = excluded.is_classified,
        snapshot_public = excluded.snapshot_public,
        source_updated_at = excluded.source_updated_at,
        content_hash = excluded.content_hash, synced_at = excluded.synced_at,
        change_state = coalesce(nullif(excluded.change_state, 'none'), s.change_state),
        changed_fields = case when excluded.changed_at is null then s.changed_fields else excluded.changed_fields end,
        changed_at = coalesce(excluded.changed_at, s.changed_at)
      returning changed_at
  )
  select count(*) into changed from updated where changed_at = published_at;

  insert into public.session_items (id, session_id, item_id, ordinal, name, item_type_id, item_status_id, removed_at, source_updated_at, synced_at)
    select r.id, r.session_id, r.item_id, r.ordinal, r.name, r.item_type_id, r.item_status_id, r.removed_at, r.source_updated_at, published_at
    from jsonb_populate_recordset(null::public.session_items, p_items) r
    on conflict (id) do update set
      session_id = excluded.session_id,
      item_id = excluded.item_id,
      ordinal = excluded.ordinal,
      name = excluded.name,
      item_type_id = excluded.item_type_id,
      item_status_id = excluded.item_status_id,
      removed_at = excluded.removed_at,
      source_updated_at = excluded.source_updated_at,
      synced_at = excluded.synced_at;
  -- An absent session is hidden, never labelled cancelled or deleted.
  update public.sessions set snapshot_public = false
    where id > 0 and snapshot_public and not exists (
      select 1 from jsonb_to_recordset(p_sessions) as incoming(id integer)
      where incoming.id = sessions.id
    );
  -- Only compare agendas for sessions verified public in this publication.
  update public.session_items i set removed_at = published_at
    where i.id > 0 and i.removed_at is null
      and exists (select 1 from public.sessions s where s.id = i.session_id and s.snapshot_public)
      and not exists (select 1 from jsonb_to_recordset(p_items) as incoming(id integer)
        where incoming.id = i.id);

  update public.sync_runs set status = 'ok', finished_at = clock_timestamp(),
    published_knesset_num = p_knesset, sessions_upserted = jsonb_array_length(p_sessions),
    items_upserted = jsonb_array_length(p_items)
    where id = p_run and status = 'running'
      and started_at > clock_timestamp() - interval '10 minutes';
  if not found then raise exception 'Sync lease expired before publication'; end if;
  return jsonb_build_object('sessions_changed', changed);
end;
$$;

revoke execute on function public.claim_knesset_sync(),
  public.fail_knesset_sync(bigint, text),
  public.publish_knesset_snapshot(bigint, integer, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.claim_knesset_sync(),
  public.fail_knesset_sync(bigint, text),
  public.publish_knesset_snapshot(bigint, integer, jsonb, jsonb, jsonb)
  to service_role;

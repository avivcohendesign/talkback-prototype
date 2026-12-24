-- Run separately after publication. Serialize with the existing publisher.
create function public.assign_knesset_topics(p_run bigint, p_assignments jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(26401, 1);
  if p_run is null or p_run is distinct from (
    select max(id) from public.sync_runs
    where status = 'ok' and published_knesset_num is not null
  ) then
    return false;
  end if;

  -- Only an explicit empty array may clear a session's automatic topics.
  if exists (
    select 1 from jsonb_array_elements(p_assignments) as batch(entry)
    where jsonb_typeof(entry -> 'topics') is distinct from 'array'
       or jsonb_array_length(entry -> 'topics') > 3
  ) then
    raise exception 'Invalid topic batch' using errcode = '22023';
  end if;

  -- Manual curation owns the whole session. Enforce real public visibility
  -- again under the lock, even if the caller supplies a hidden session ID.
  with eligible as (
    select s.id, batch.topics
    from jsonb_to_recordset(p_assignments) as batch(session_id integer, topics jsonb)
    join public.sessions s on s.id = batch.session_id
    where s.id > 0 and s.snapshot_public and not s.is_classified
      and not exists (
        select 1 from public.session_topics t
        where t.session_id = s.id and t.source = 'manual'
      )
  ), desired as (
    select e.id, t."topicId" as topic_id, t.confidence
    from eligible e
    cross join lateral jsonb_to_recordset(e.topics) as t("topicId" text, confidence real)
  ), saved as (
    insert into public.session_topics as current_topic (session_id, topic_id, source, confidence)
    select id, topic_id, 'ai', confidence from desired
    on conflict (session_id, topic_id) do update
      set confidence = excluded.confidence
      where current_topic.source = 'ai'
        and current_topic.confidence is distinct from excluded.confidence
  )
  -- Disjoint keys in one atomic statement. A failed insert rolls back all
  -- changes, including removal of obsolete labels and empty-agenda cleanup.
  delete from public.session_topics t
  using eligible e
  where t.session_id = e.id and t.source = 'ai'
    and not exists (
      select 1 from desired d where d.id = t.session_id and d.topic_id = t.topic_id
    );
  return true;
end;
$$;

revoke execute on function public.assign_knesset_topics(bigint, jsonb)
  from public, anon, authenticated;
grant execute on function public.assign_knesset_topics(bigint, jsonb) to service_role;

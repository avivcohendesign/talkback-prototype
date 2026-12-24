-- Isolated test database only, after the topic assignment migration.
begin;
do $$
declare
  run_id bigint;
  previous_run bigint;
  rpc regprocedure := 'public.assign_knesset_topics(bigint,jsonb)'::regprocedure;
  batch jsonb := '[
    {"session_id": 901, "topics": [{"topicId":"health","confidence":0.7}]},
    {"session_id": 902, "topics": [{"topicId":"health","confidence":0.7},{"topicId":"education","confidence":0.7}]},
    {"session_id": 903, "topics": [{"topicId":"health","confidence":0.7}]},
    {"session_id": 904, "topics": [{"topicId":"health","confidence":0.7}]},
    {"session_id": -905, "topics": [{"topicId":"health","confidence":0.7}]}
  ]';
begin
  if has_function_privilege('anon', rpc, 'EXECUTE')
    or has_function_privilege('authenticated', rpc, 'EXECUTE')
    or not has_function_privilege('service_role', rpc, 'EXECUTE')
  then raise exception 'Unexpected topic RPC permissions'; end if;

  insert into public.committees (id, knesset_num, name) values (901, 26, 'fixture');
  insert into public.sessions
    (id, committee_id, knesset_num, starts_at, knesset_status_id, is_classified, snapshot_public)
    select id, 901, 26, now(), 192, id = 903, id <> 904
    from unnest(array[901, 902, 903, 904, -905]) as fixture(id);
  insert into public.session_topics (session_id, topic_id, source)
    values (901, 'education', 'ai'), (902, 'health', 'manual');
  insert into public.sync_runs (status, published_knesset_num, finished_at)
    values ('ok', 26, now()) returning id into run_id;

  perform public.assign_knesset_topics(run_id, batch);
  perform public.assign_knesset_topics(run_id, batch);
  if (select count(*) from public.session_topics where session_id in (901,902,903,904,-905)) <> 2
    or not exists (select 1 from public.session_topics where session_id = 901 and topic_id = 'health' and source = 'ai')
    or not exists (select 1 from public.session_topics where session_id = 902 and topic_id = 'health' and source = 'manual' and confidence is null)
  then raise exception 'Invalid replacement, visibility or manual override'; end if;

  begin
    perform public.assign_knesset_topics(run_id,
      '[{"session_id":901,"topics":[{"topicId":"invalid-fixture-topic","confidence":0.7}]}]');
    raise exception 'Invalid topic accepted';
  exception when foreign_key_violation then null;
  end;
  begin
    perform public.assign_knesset_topics(run_id, '[{"session_id":901}]');
    raise exception 'Missing topics accepted';
  exception when invalid_parameter_value then null;
  end;
  if not exists (select 1 from public.session_topics where session_id = 901 and topic_id = 'health')
    then raise exception 'Failed replacement lost the previous assignment'; end if;

  previous_run := run_id;
  insert into public.sync_runs (status, published_knesset_num, finished_at)
    values ('ok', 26, now()) returning id into run_id;
  insert into public.sync_runs (status, finished_at) values ('failed', now());
  perform public.assign_knesset_topics(run_id, '[{"session_id":901,"topics":[]}]');
  if public.assign_knesset_topics(previous_run, batch)
    or exists (select 1 from public.session_topics where session_id = 901)
  then raise exception 'Empty agenda or stale publication guard failed'; end if;
end;
$$;
rollback;

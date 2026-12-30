-- Run only on a disposable local database with the foundation and new RPCs.
-- Everything in this file rolls back. A separate two-connection check covers
-- concurrent claims.
begin;

do $$
declare
  old_run bigint;
  run_id bigint;
  result jsonb;
  src jsonb;
  first_attempt bigint;
  committees jsonb := '[{"id":90101,"knesset_num":26,"name":"Fixture committee"}]';
  sessions jsonb := '[
    {"id":90102,"committee_id":90101,"knesset_num":26,"starts_at":"2026-12-08T07:00:00Z",
     "knesset_status_id":192,"is_classified":false,"snapshot_public":true},
    {"id":90104,"committee_id":90101,"knesset_num":26,"starts_at":"2026-12-08T08:00:00Z",
     "knesset_status_id":192,"is_classified":false,"snapshot_public":true}
  ]';
  items jsonb := '[{"id":90103,"session_id":90102,"item_id":1,"ordinal":1,"name":"Fixture",
    "item_type_id":11}]';
begin
  assert inet_server_addr() is null or inet_server_addr() in ('127.0.0.1'::inet, '::1'::inet),
    'Connect to a disposable local database';
  assert not exists (select 1 from public.sync_runs where status = 'running'),
    'Use an isolated database without sync jobs';
  assert has_function_privilege('service_role', 'public.claim_knesset_sync()', 'EXECUTE');
  assert not has_function_privilege('anon', 'public.claim_knesset_sync()', 'EXECUTE');
  assert not has_function_privilege('authenticated', 'public.publish_knesset_snapshot(bigint,integer,jsonb,jsonb,jsonb)', 'EXECUTE');
  assert not has_function_privilege('anon', 'public.fail_knesset_sync(bigint,text)', 'EXECUTE');
  assert not has_function_privilege('anon', 'public.explanation_source(integer)', 'EXECUTE');
  assert not has_function_privilege('authenticated', 'public.claim_explanation(integer,jsonb,text,integer,boolean)', 'EXECUTE');
  assert not has_function_privilege('authenticated', 'public.publish_explanation(bigint,integer,jsonb,text,text,text)', 'EXECUTE');
  assert not has_table_privilege('anon', 'public.sessions', 'SELECT');
  assert not has_table_privilege('authenticated', 'public.explanation_attempts', 'INSERT');
  assert (select relrowsecurity from pg_class where oid = 'public.explanation_attempts'::regclass);

  old_run := public.claim_knesset_sync();
  assert old_run is not null and public.claim_knesset_sync() is null;
  update public.sync_runs set started_at = clock_timestamp() - interval '11 minutes' where id = old_run;
  run_id := public.claim_knesset_sync();
  assert run_id <> old_run and not public.fail_knesset_sync(old_run, 'stale client');
  assert (select status = 'failed' from public.sync_runs where id = old_run);
  begin
    perform public.publish_knesset_snapshot(old_run, 26, committees, sessions, items);
    raise exception 'Expired lease accepted';
  exception when raise_exception then
    if sqlerrm <> 'Invalid sync lease' then raise; end if;
  end;

  result := public.publish_knesset_snapshot(run_id, 26, committees, sessions, items);
  assert result = '{"sessions_changed":0}'::jsonb;
  assert not public.fail_knesset_sync(run_id, 'duplicate completion');
  assert (select status = 'ok' and published_knesset_num = 26 from public.sync_runs where id = run_id);

  run_id := public.claim_knesset_sync();
  result := public.publish_knesset_snapshot(run_id, 26, committees, sessions, items);
  assert result = '{"sessions_changed":0}'::jsonb;
  assert (select count(*) = 1 from public.session_items where id = 90103);

  run_id := public.claim_knesset_sync();
  begin
    -- The missing NOT NULL item name fails after the committee/session writes.
    perform public.publish_knesset_snapshot(run_id, 26,
      jsonb_set(committees, '{0,name}', '"Uncommitted"'),
      jsonb_set(sessions, '{0,location}', '"Uncommitted"'),
      jsonb_set(items, '{0,name}', 'null'));
    raise exception 'Invalid item was accepted';
  exception when not_null_violation then null;
  end;
  assert (select name = 'Fixture committee' from public.committees where id = 90101);
  assert (select location is null from public.sessions where id = 90102);
  assert (select name = 'Fixture' and removed_at is null from public.session_items where id = 90103);
  assert public.fail_knesset_sync(run_id, 'Failed during publication');
  assert (select status = 'failed' from public.sync_runs where id = run_id);

  src := public.explanation_source(90102);
  assert src is not null;
  result := public.claim_explanation(90102, src, 'fixture-hash', 2);
  assert result ->> 'status' = 'claimed';
  first_attempt := (result ->> 'id')::bigint;
  assert public.claim_explanation(90102, src, 'fixture-hash', 2) ->> 'status' = 'busy';

  run_id := public.claim_knesset_sync();
  perform public.publish_knesset_snapshot(run_id, 26, committees, sessions,
    jsonb_set(items, '{0,name}', '"Changed agenda"'));
  assert (select changed_fields = array['agenda'] from public.sessions where id = 90102);
  assert not public.publish_explanation(first_attempt, 90102, src, 'fixture-hash', 'gemini-test', 'Fixture output');
  assert not exists (select 1 from public.session_explanations where session_id = 90102);

  src := public.explanation_source(90102);
  result := public.claim_explanation(90102, src, 'fixture-hash-2', 2);
  assert result ->> 'status' = 'claimed';
  first_attempt := (result ->> 'id')::bigint;

  run_id := public.claim_knesset_sync();
  perform public.publish_knesset_snapshot(run_id, 26, committees,
    jsonb_build_array(sessions -> 0 || '{"is_classified":true,"snapshot_public":false}'), '[]');
  assert (select is_classified and not snapshot_public from public.sessions where id = 90102);
  assert (select not is_cancelled and not snapshot_public from public.sessions where id = 90104);
  assert (select removed_at is null from public.session_items where id = 90103);
  assert public.explanation_source(90102) is null;
  assert not public.publish_explanation(first_attempt, 90102, src, 'fixture-hash-2', 'gemini-test', 'Fixture output');

  run_id := public.claim_knesset_sync();
  perform public.publish_knesset_snapshot(run_id, 27,
    '[{"id":90105,"knesset_num":27,"name":"New term"}]',
    '[{"id":90106,"committee_id":90105,"knesset_num":27,"starts_at":"2026-12-09T07:00:00Z",
       "knesset_status_id":192,"is_classified":false,"snapshot_public":true}]', '[]');
  assert (select published_knesset_num = 27 from public.sync_runs where id = run_id);
  assert (select count(*) = 1 from public.sessions where id in (90102, 90104, 90106) and snapshot_public);
  assert public.claim_explanation(90106, public.explanation_source(90106), 'fixture-hash-3', 2)
    ->> 'status' = 'quota';
  src := public.explanation_source(90106);
  result := public.claim_explanation(90106, src, 'fixture-hash-3', 3);
  first_attempt := (result ->> 'id')::bigint;
  assert not public.publish_explanation(first_attempt, 90106, src, 'wrong-hash', 'gemini-test', 'Fixture output');
  assert public.publish_explanation(first_attempt, 90106, src, 'fixture-hash-3', 'gemini-test', 'Fixture output');
  assert public.claim_explanation(90106, src, 'fixture-hash-3', 3) ->> 'status' = 'cached';
end;
$$;

-- Check RLS itself even if a future grant accidentally opens SELECT.
grant select on public.sessions to anon;
set local role anon;
do $$
begin
  assert not exists (select 1 from public.sessions), 'RLS exposed sessions';
  begin
    perform public.claim_knesset_sync();
    raise exception 'Anonymous sync claim was permitted';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
set local role service_role;
do $$
declare
  run_id bigint;
begin
  run_id := public.claim_knesset_sync();
  assert run_id is not null;
  assert public.fail_knesset_sync(run_id, 'Service-role fixture');
  assert public.explanation_source(90106) is not null;
end;
$$;
reset role;
rollback;

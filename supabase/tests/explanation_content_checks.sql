-- Isolated database only, after 20261227233124_explanation_content.sql.
-- Everything in this file rolls back.
begin;

do $$
declare
  rpc regprocedure;
  run_id bigint;
  old_run bigint;
  src jsonb;
  claim jsonb;
  -- The shape of explanationContentSchema (shared/schemas/explanations.ts).
  answer jsonb := '{
    "on_the_table": "הוועדה דנה בנושא לבדיקה.",
    "impact": "הנושא יכול להשפיע על הבדיקה.",
    "topics": ["transport", "education"],
    "points": ["א", "ב", "ג"],
    "facts": [],
    "situations": [
      {"id": "student", "quote": "x", "connection": "y", "points": [], "proposed": null},
      {"id": "driver", "quote": "x", "connection": "y", "points": [], "proposed": null}
    ]
  }';
  labels text;
  kind text;
begin
  assert inet_server_addr() is null or inet_server_addr() <<= '127.0.0.0/8'::inet
    or inet_server_addr() <<= '172.16.0.0/12'::inet or inet_server_addr() = '::1'::inet,
    'Connect to an isolated local database';

  -- === Access and the list of topics =======================================
  foreach rpc in array array[
    'public.claim_explanation(integer,jsonb,text,integer,boolean)',
    'public.set_session_labels(integer[])',
    'public.publish_session_explanation(bigint,integer,jsonb,text,text,text,jsonb,jsonb)',
    'public.refresh_session_tags(bigint)',
    'public.hide_session_explanation(integer,text)'
  ]::regprocedure[] loop
    assert has_function_privilege('service_role', rpc, 'EXECUTE'), rpc::text;
    assert not has_function_privilege('anon', rpc, 'EXECUTE'), rpc::text;
    assert not has_function_privilege('authenticated', rpc, 'EXECUTE'), rpc::text;
    assert (select not prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = rpc), rpc::text;
  end loop;
  assert to_regprocedure('public.claim_explanation(integer,jsonb,text,integer)') is null,
    'two versions side by side make the call ambiguous';
  assert not has_table_privilege('anon', 'public.session_situations', 'SELECT');
  assert not has_table_privilege('authenticated', 'public.session_situations', 'SELECT');
  assert has_table_privilege('service_role', 'public.session_situations', 'SELECT,INSERT,DELETE');
  assert (select relrowsecurity from pg_class where oid = 'public.session_situations'::regclass);
  assert not exists (select 1 from pg_policies where tablename = 'session_situations');

  assert (select count(*) = 19 and max(sort_order) = 99 and count(distinct sort_order) = 19
    from public.topics where active);
  assert (select count(*) = 18 from public.topics where active and examples_he <> '');
  assert (select array_agg(id) = '{foreign-affairs}' from public.topics where not active);

  -- === Fixtures ============================================================
  insert into public.committees (id, knesset_num, name) values (90201, 26, 'ועדה לבדיקה');
  insert into public.sessions
    (id, committee_id, knesset_num, starts_at, knesset_status_id, is_classified, snapshot_public)
    select id, 90201, 26, now() + interval '3 days', 192, false, true
    from unnest(array[90201, 90202, 90203, 90204, 90205, -90206]) as fixture (id);
  insert into public.session_items (id, session_id, item_id, ordinal, name, item_type_id)
    select id, id, 1, 1, 'נושא לבדיקה', 11
    from unnest(array[90201, 90202, 90203, 90204, 90205, -90206]) as fixture (id);

  -- === A text, its topics and its groups are saved together ================
  src := public.explanation_source(90201);
  -- The Worker that is live before the merge calls it with four arguments.
  claim := public.claim_explanation(p_session => 90201, p_source => src, p_hash => 'h1', p_limit => 100);
  assert claim ->> 'status' = 'claimed', claim::text;
  assert public.claim_explanation(90201, src, 'h1', 100) ->> 'status' = 'busy';
  assert public.claim_explanation(90201, src, 'h1', 100, true) ->> 'status' = 'busy', 'force waits too';
  -- It moved to another hour meanwhile. The text is still about its agenda.
  update public.sessions set starts_at = starts_at + interval '2 hours' where id = 90201;
  insert into public.session_topics (session_id, topic_id, source, confidence)
    values (90201, 'health', 'ai', 0.7), (90201, 'education', 'ai', 0.7);
  assert public.publish_session_explanation((claim ->> 'id')::bigint, 90201, src, 'h1', 'm', 's', answer, null);
  assert (select e.source = src - 'starts_at' and e.content = answer and e.document is null
      and e.provider = 'gemini' and e.model = 'm' and e.summary_he = 's' and e.input_hash = 'h1'
    from public.session_explanations e where session_id = 90201);
  assert (select finished_at is not null and not invalid_output
    from public.explanation_attempts where id = (claim ->> 'id')::bigint);
  select string_agg(topic_id || ':' || source || ':' || coalesce(confidence::text, '-'), ' ' order by topic_id)
    into labels from public.session_topics where session_id = 90201;
  assert labels = 'education:ai:- transport:ai:-', labels;
  select string_agg(situation_id, ' ' order by situation_id)
    into labels from public.session_situations where session_id = 90201;
  assert labels = 'driver student', labels;
  assert not public.publish_session_explanation((claim ->> 'id')::bigint, 90201, src, 'h1', 'm', 'again', answer, null),
    'an attempt is used once';

  -- The agenda changed while the text was being written: nothing is saved.
  src := public.explanation_source(90202);
  claim := public.claim_explanation(90202, src, 'h1', 100);
  update public.session_items set name = 'נושא אחר' where id = 90202;
  assert not public.publish_session_explanation((claim ->> 'id')::bigint, 90202, src, 'h1', 'm', 's', answer, null);
  assert not exists (select 1 from public.session_explanations where session_id = 90202);
  assert not exists (select 1 from public.session_topics where session_id = 90202);
  assert not exists (select 1 from public.session_situations where session_id = 90202);

  -- A bad topic takes the whole text with it.
  src := public.explanation_source(90202);
  claim := public.claim_explanation(90202, src, 'h2', 100);
  begin
    perform public.publish_session_explanation((claim ->> 'id')::bigint, 90202, src, 'h2', 'm', 's',
      jsonb_set(answer, '{topics}', '["transport", "invalid-topic"]'), null);
    raise exception 'Invalid topic accepted';
  exception when foreign_key_violation then null;
  end;
  begin
    perform public.publish_session_explanation((claim ->> 'id')::bigint, 90202, src, 'h2', 'm', 's', null, null);
    raise exception 'Missing content accepted';
  exception when invalid_parameter_value then null;
  end;
  assert not exists (select 1 from public.session_explanations where session_id = 90202);
  assert not exists (select 1 from public.session_topics where session_id = 90202);

  -- A topic that was set by hand stays, alone. The groups follow the text.
  insert into public.session_topics (session_id, topic_id, source) values (90202, 'housing', 'manual');
  assert public.publish_session_explanation((claim ->> 'id')::bigint, 90202, src, 'h2', 'm', 's', answer, null);
  assert (select array_agg(topic_id || ':' || source) = '{housing:manual}'
    from public.session_topics where session_id = 90202);
  assert (select count(*) = 2 from public.session_situations where session_id = 90202);

  -- === After every sync ====================================================
  insert into public.sync_runs (status, published_knesset_num, finished_at)
    values ('ok', 26, now()) returning id into old_run;
  insert into public.sync_runs (status, published_knesset_num, finished_at)
    values ('ok', 26, now()) returning id into run_id;
  insert into public.sync_runs (status, finished_at) values ('failed', now());
  -- No text at all, with a topic from keywords. A demo session isn't touched.
  insert into public.session_topics (session_id, topic_id, source, confidence)
    values (90203, 'health', 'ai', 0.7), (-90206, 'health', 'ai', 0.7);
  insert into public.session_situations (session_id, situation_id)
    values (90203, 'driver'), (-90206, 'driver');

  assert not public.refresh_session_tags(old_run) and not public.refresh_session_tags(null);
  assert exists (select 1 from public.session_topics where session_id = 90203), 'a stale run changes nothing';
  assert public.refresh_session_tags(run_id) and public.refresh_session_tags(run_id);
  assert not exists (select 1 from public.session_topics where session_id = 90203);
  assert not exists (select 1 from public.session_situations where session_id = 90203);
  assert exists (select 1 from public.session_topics where session_id = -90206)
    and exists (select 1 from public.session_situations where session_id = -90206);
  assert (select count(*) = 2 from public.session_topics where session_id = 90201);
  assert (select count(*) = 2 from public.session_situations where session_id = 90201);
  assert (select array_agg(topic_id || ':' || source) = '{housing:manual}'
    from public.session_topics where session_id = 90202);

  -- The hour changes: everything stays.
  update public.sessions set starts_at = starts_at + interval '1 day' where id = 90201;
  perform public.refresh_session_tags(run_id);
  assert (select count(*) = 2 from public.session_topics where session_id = 90201);
  -- Each kind of change to the agenda, and back.
  foreach kind in array array['name', 'type', 'removed', 'committee'] loop
    update public.session_items set
      name = case when kind = 'name' then 'נושא אחר' else name end,
      item_type_id = case when kind = 'type' then 2 else item_type_id end,
      removed_at = case when kind = 'removed' then now() end
      where id = 90201;
    update public.committees set name = 'ועדה אחרת' where id = 90201 and kind = 'committee';
    perform public.refresh_session_tags(run_id);
    assert not exists (select 1 from public.session_topics where session_id = 90201), kind;
    assert not exists (select 1 from public.session_situations where session_id = 90201), kind;
    assert exists (select 1 from public.session_explanations where session_id = 90201), 'the text itself stays';
    update public.session_items set name = 'נושא לבדיקה', item_type_id = 11, removed_at = null where id = 90201;
    update public.committees set name = 'ועדה לבדיקה' where id = 90201;
    perform public.refresh_session_tags(run_id);
    assert (select count(*) = 2 from public.session_topics where session_id = 90201), kind || ', back';
    assert (select count(*) = 2 from public.session_situations where session_id = 90201), kind || ', back';
  end loop;

  -- A cancelled session and a past one keep what they have.
  update public.session_items set name = 'נושא אחר' where id = 90201;
  update public.sessions set knesset_status_id = 193 where id = 90201;
  perform public.refresh_session_tags(run_id);
  assert (select count(*) = 2 from public.session_topics where session_id = 90201), 'cancelled';
  update public.sessions set knesset_status_id = 192,
    starts_at = date_trunc('day', now() at time zone 'Asia/Jerusalem') at time zone 'Asia/Jerusalem'
      - interval '1 minute' where id = 90201;
  perform public.refresh_session_tags(run_id);
  assert (select count(*) = 2 from public.session_topics where session_id = 90201), 'yesterday';
  update public.sessions set starts_at = starts_at + interval '1 minute' where id = 90201;
  perform public.refresh_session_tags(run_id);
  assert not exists (select 1 from public.session_topics where session_id = 90201), 'from midnight in Israel';
  update public.session_items set name = 'נושא לבדיקה' where id = 90201;
  update public.sessions set starts_at = now() + interval '3 days' where id = 90201;
  perform public.refresh_session_tags(run_id);

  -- === Hiding ==============================================================
  assert not public.hide_session_explanation(90203, 'אין מה להסתיר');
  assert public.hide_session_explanation(90201, 'טקסט שגוי');
  assert (select hidden_at is not null and hidden_reason = 'טקסט שגוי'
    from public.session_explanations where session_id = 90201);
  assert not exists (select 1 from public.session_situations where session_id = 90201);
  perform public.refresh_session_tags(run_id);
  assert (select count(*) = 2 from public.session_topics where session_id = 90201), 'its topics stay';
  assert not exists (select 1 from public.session_situations where session_id = 90201), 'its groups do not return';
  begin
    perform public.hide_session_explanation(90201, repeat('א', 501));
    raise exception 'Long reason accepted';
  exception when check_violation then null;
  end;
  begin
    update public.session_explanations set hidden_reason = null where session_id = 90201;
    raise exception 'Hidden without a reason';
  exception when check_violation then null;
  end;

  -- The sync finds the row, and only force writes again. The new text is visible.
  src := public.explanation_source(90201);
  assert public.claim_explanation(90201, src, 'h1', 100) ->> 'status' = 'cached';
  assert public.claim_explanation(90201, src, 'new-prompt', 100) ->> 'status' = 'cached',
    'a new prompt does not replace a hidden text';
  claim := public.claim_explanation(90201, src, 'h1', 100, true);
  assert claim ->> 'status' = 'claimed';
  assert (select hidden_at is not null from public.session_explanations where session_id = 90201),
    'nothing changes until the new text is ready';
  assert public.publish_session_explanation((claim ->> 'id')::bigint, 90201, src, 'h1', 'm', 'new', answer, null);
  assert (select hidden_at is null and hidden_reason is null and summary_he = 'new'
    from public.session_explanations where session_id = 90201);
  assert (select count(*) = 2 from public.session_situations where session_id = 90201);

  -- Hidden while another text was being written: it stays hidden.
  claim := public.claim_explanation(90201, src, 'h3', 100);
  assert public.hide_session_explanation(90201, 'טקסט שגוי');
  assert not public.publish_session_explanation((claim ->> 'id')::bigint, 90201, src, 'h3', 'm', 'late', answer, null);
  assert (select hidden_at is not null and summary_he = 'new'
    from public.session_explanations where session_id = 90201);

  -- A row from before this change isn't a text that anyone can see.
  insert into public.session_explanations (session_id, summary_he, provider, input_hash)
    values (90204, 'טקסט ישן', 'gemini', 'old');
  assert not public.hide_session_explanation(90204, 'ישן');

  -- === Claims: invalid answers, and force ==================================
  src := public.explanation_source(90205);
  insert into public.explanation_attempts (session_id, input_hash, started_at, finished_at, invalid_output) values
    (90205, 'h1', now() - interval '1 hour', now(), true),
    (90205, 'h1', now() - interval '2 hours', now(), true),
    (90205, 'h1', now() - interval '25 hours', now(), true),   -- too old
    (90205, 'h1', now() - interval '3 hours', now(), false),   -- a timeout or an outage
    (90205, 'h2', now() - interval '3 hours', now(), true),    -- another agenda
    (90204, 'h1', now() - interval '3 hours', now(), true);    -- another session
  claim := public.claim_explanation(90205, src, 'h1', 100);
  assert claim ->> 'status' = 'claimed', 'two invalid answers do not stop a third request';
  update public.explanation_attempts set finished_at = now(), invalid_output = true where id = (claim ->> 'id')::bigint;
  assert public.claim_explanation(90205, src, 'h1', 100) ->> 'status' = 'attempts', 'no fourth request';
  assert public.claim_explanation(90205, src, 'h1', 1) ->> 'status' = 'attempts',
    'reported as such also when the limit is used up';
  claim := public.claim_explanation(90205, src, 'h2', 100);
  assert claim ->> 'status' = 'claimed', 'a changed agenda starts again';
  update public.explanation_attempts set finished_at = now() where id = (claim ->> 'id')::bigint;

  update public.sessions set synced_at = now() - interval '3 hours' where id = 90205;
  assert public.claim_explanation(90205, src, 'h9', 100) ->> 'status' = 'changed', 'an old sync';
  assert public.claim_explanation(90205, src, 'h1', 1, true) ->> 'status' = 'quota', 'force keeps the limit';
  assert public.claim_explanation(90205, src || '{"committee_name": "x"}', 'h1', 100, true) ->> 'status' = 'changed';
  claim := public.claim_explanation(90205, src, 'h1', 100, true);
  assert claim ->> 'status' = 'claimed', 'force works at any hour, also after three invalid answers';
end;
$$;

rollback;

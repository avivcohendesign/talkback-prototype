-- Disposable local PostgreSQL only, with two synthetic auth.users fixtures.
begin;
do $$
declare
  first_user uuid;
  second_user uuid;
  rpc regprocedure := 'public.replace_user_preferences(uuid,integer[],text[],boolean)'::regprocedure;
begin
  assert inet_server_addr() is null or inet_server_addr() in ('127.0.0.1'::inet, '::1'::inet);
  assert has_function_privilege('service_role', rpc, 'EXECUTE');
  assert not has_function_privilege('anon', rpc, 'EXECUTE');
  assert not has_function_privilege('authenticated', rpc, 'EXECUTE');
  select id into strict first_user from auth.users order by id limit 1;
  select id into strict second_user from auth.users order by id offset 1 limit 1;
  insert into public.committees(id, knesset_num, name)
    values (901, 26, 'one'), (902, 26, 'two'), (-903, 26, 'demo');

  assert public.replace_user_preferences(second_user, '{902}', '{justice}', false);
  assert public.replace_user_preferences(first_user, '{}', '{}', false);
  assert public.replace_user_preferences(first_user, '{-903}', '{}', true);
  assert exists (select from public.user_committee_prefs where user_id = first_user and committee_id = -903);
  assert public.replace_user_preferences(first_user, '{901,902}', '{health,justice}', false);
  assert public.replace_user_preferences(first_user, '{901}', '{health}', false);
  assert public.replace_user_preferences(first_user, '{901}', '{health}', false);
  assert not public.replace_user_preferences(first_user, '{-903}', '{}', false);
  assert not public.replace_user_preferences(first_user, '{99999}', '{}', false);
  assert not public.replace_user_preferences(first_user, '{}', '{unknown-fixture}', false);
  assert not public.replace_user_preferences(first_user, '{901,901}', '{}', false);
  assert not public.replace_user_preferences(first_user, '{}', '{health,health}', false);
  assert not public.replace_user_preferences(first_user, null, '{}', false);

  -- Fail the second insert after both deletes and the first insert.
  alter table public.user_topic_prefs add constraint fixture_failure
    check (topic_id <> 'education') not valid;
  begin
    perform public.replace_user_preferences(first_user, '{902}', '{education}', false);
    raise exception 'Expected second insert to fail';
  exception when check_violation then null;
  end;
  assert (select array_agg(committee_id) from public.user_committee_prefs where user_id = first_user)
    is not distinct from array[901];
  assert (select array_agg(topic_id) from public.user_topic_prefs where user_id = first_user)
    is not distinct from array['health'];
  assert public.replace_user_preferences(first_user, '{}', '{}', false);
  assert not exists (select from public.user_committee_prefs where user_id = first_user);
  assert not exists (select from public.user_topic_prefs where user_id = first_user);
  assert exists (select from public.user_committee_prefs where user_id = second_user and committee_id = 902);
  assert exists (select from public.user_topic_prefs where user_id = second_user and topic_id = 'justice');
end;
$$;
rollback;

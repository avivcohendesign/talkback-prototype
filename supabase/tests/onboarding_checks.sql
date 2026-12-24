-- Self-checking test of the onboarding record in the DATABASE
-- (specs/15-onboarding.md).
--
-- Run it with psql on an ISOLATED database, after the migrations. It creates
-- its own users and ROLLS BACK at the end. Success = the final notice
-- "ALL ONBOARDING CHECKS PASSED".

begin;

do $$
declare
  alice uuid;
  bob uuid;
  first_at timestamptz;
  every_privilege constant text[] :=
    array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger'];
  p text;
begin
  insert into auth.users (id) values (gen_random_uuid()) returning id into alice;
  insert into auth.users (id) values (gen_random_uuid()) returning id into bob;

  -- === The record ===========================================================
  assert not exists (select 1 from public.user_onboarding where user_id in (alice, bob)),
    'a new account has no row';

  insert into public.user_onboarding (user_id) values (alice)
  returning completed_at into first_at;
  assert first_at is not null and first_at = now(), 'the time is filled in';
  assert not exists (select 1 from public.user_onboarding where user_id = bob),
    'one account finishing leaves the other without a row';

  -- A second time is refused, so the first time stays.
  begin
    insert into public.user_onboarding (user_id, completed_at)
    values (alice, now() + interval '1 day');
    raise exception 'CHECK FAILED: a second row for the same account was accepted';
  exception when unique_violation then null;
  end;
  assert (select completed_at from public.user_onboarding where user_id = alice) = first_at,
    'the first time is kept';

  begin
    insert into public.user_onboarding (user_id) values (gen_random_uuid());
    raise exception 'CHECK FAILED: a row without an account was accepted';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.user_onboarding (user_id, completed_at) values (bob, null);
    raise exception 'CHECK FAILED: a row without a time was accepted';
  exception when not_null_violation then null;
  end;

  -- === Access ===============================================================
  assert (select relrowsecurity from pg_class where oid = 'public.user_onboarding'::regclass),
    'RLS is on';
  assert not exists (select 1 from pg_policies
                      where schemaname = 'public' and tablename = 'user_onboarding'),
    'no policies';
  foreach p in array every_privilege loop
    assert not has_table_privilege('anon', 'public.user_onboarding', p),
      'anon: ' || p;
    assert not has_table_privilege('authenticated', 'public.user_onboarding', p),
      'authenticated: ' || p;
    assert not has_table_privilege('public', 'public.user_onboarding', p),
      'everyone: ' || p;
    assert has_table_privilege('service_role', 'public.user_onboarding', p)
      = (p in ('select', 'insert')), 'service_role: ' || p;
  end loop;

  -- The same, as the roles themselves. The Worker's key is service_role, and
  -- the browser's keys are anon and authenticated.
  set local role service_role;
  assert (select completed_at from public.user_onboarding where user_id = alice) = first_at,
    'the server reads';
  insert into public.user_onboarding (user_id) values (bob);
  begin
    update public.user_onboarding set completed_at = now() where user_id = alice;
    raise exception 'CHECK FAILED: the server changed the time';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.user_onboarding where user_id = alice;
    raise exception 'CHECK FAILED: the server deleted a row';
  exception when insufficient_privilege then null;
  end;

  set local role authenticated;
  begin
    perform 1 from public.user_onboarding;
    raise exception 'CHECK FAILED: a signed-in browser read the table';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.user_onboarding (user_id) values (alice);
    raise exception 'CHECK FAILED: a signed-in browser wrote to the table';
  exception when insufficient_privilege then null;
  end;

  set local role anon;
  begin
    perform 1 from public.user_onboarding;
    raise exception 'CHECK FAILED: a guest read the table';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- === Deleting the account =================================================
  delete from auth.users where id = alice;
  assert not exists (select 1 from public.user_onboarding where user_id = alice),
    'account: cascades';
  assert exists (select 1 from public.user_onboarding where user_id = bob),
    'the other account keeps its row';

  raise notice 'ALL ONBOARDING CHECKS PASSED';
end;
$$;

rollback;

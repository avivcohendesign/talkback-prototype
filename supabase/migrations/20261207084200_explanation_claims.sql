-- AI claims count attempts, including upstream failures, so costs stay bounded.
create table public.explanation_attempts (
  id bigint generated always as identity primary key,
  session_id integer not null references public.sessions(id) on delete cascade,
  input_hash text not null,
  started_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz
);
create index explanation_attempts_started_at_idx on public.explanation_attempts (started_at desc);
create index explanation_attempts_pending_idx on public.explanation_attempts (session_id, started_at desc)
  where finished_at is null;
alter table public.explanation_attempts enable row level security;
revoke all on public.explanation_attempts from public, anon, authenticated;
revoke all on sequence public.explanation_attempts_id_seq from public, anon, authenticated;
grant select, insert, update on public.explanation_attempts to service_role;
grant usage on sequence public.explanation_attempts_id_seq to service_role;

-- Same representation at claim, read and commit. JSONB equality also covers
-- the ordered active agenda and the committee name.
create function public.explanation_source(p_session integer) returns jsonb
language sql stable set search_path = pg_catalog, public as $$
  select jsonb_build_object(
    'committee_name', c.name,
    'starts_at', to_char(s.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('name', i.name, 'itemTypeId', i.item_type_id)
        order by i.ordinal, i.id)
      from public.session_items i where i.session_id = s.id and i.removed_at is null
    ), '[]'::jsonb)
  )
  from public.sessions s join public.committees c on c.id = s.committee_id
  where s.id = p_session and s.id > 0 and s.snapshot_public
    and not s.is_classified and s.knesset_status_id = 192;
$$;

create function public.claim_explanation(
  p_session integer, p_source jsonb, p_hash text, p_limit integer
) returns jsonb
language plpgsql set search_path = pg_catalog, public as $$
declare
  attempt bigint;
  checked_at timestamptz;
begin
  perform pg_advisory_xact_lock(26401, 1);
  checked_at := clock_timestamp();
  if p_source is null or p_source is distinct from public.explanation_source(p_session)
    or not exists (select 1 from public.sessions where id = p_session
      and synced_at > checked_at - interval '2 hours') then
    return jsonb_build_object('status', 'changed');
  end if;
  if exists (select 1 from public.session_explanations where session_id = p_session
    and provider = 'gemini' and input_hash = p_hash) then
    return jsonb_build_object('status', 'cached');
  end if;
  if exists (select 1 from public.explanation_attempts where session_id = p_session
    and finished_at is null and started_at > checked_at - interval '2 minutes') then
    return jsonb_build_object('status', 'busy');
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 or
    (select count(*) from public.explanation_attempts where started_at >
      checked_at - interval '24 hours') >= p_limit then
    return jsonb_build_object('status', 'quota');
  end if;
  insert into public.explanation_attempts (session_id, input_hash, started_at)
    values (p_session, p_hash, checked_at)
    returning id into attempt;
  return jsonb_build_object('status', 'claimed', 'id', attempt);
end;
$$;

create function public.publish_explanation(
  p_attempt bigint, p_session integer, p_source jsonb, p_hash text, p_model text, p_summary text
) returns boolean
language plpgsql set search_path = pg_catalog, public as $$
begin
  perform pg_advisory_xact_lock(26401, 1);
  update public.explanation_attempts set finished_at = clock_timestamp()
    where id = p_attempt and session_id = p_session and input_hash = p_hash and finished_at is null
      and started_at > clock_timestamp() - interval '2 minutes';
  if not found or p_source is null
    or p_source is distinct from public.explanation_source(p_session) then
    return false;
  end if;
  insert into public.session_explanations (session_id, summary_he, provider, model, input_hash, generated_at)
    values (p_session, p_summary, 'gemini', p_model, p_hash, clock_timestamp())
    on conflict (session_id) do update set summary_he = excluded.summary_he, provider = excluded.provider,
      model = excluded.model, input_hash = excluded.input_hash, generated_at = excluded.generated_at;
  return true;
end;
$$;

revoke execute on function public.explanation_source(integer),
  public.claim_explanation(integer, jsonb, text, integer),
  public.publish_explanation(bigint, integer, jsonb, text, text, text)
  from public, anon, authenticated;
grant execute on function public.explanation_source(integer),
  public.claim_explanation(integer, jsonb, text, integer),
  public.publish_explanation(bigint, integer, jsonb, text, text, text)
  to service_role;

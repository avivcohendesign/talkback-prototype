-- Explanations from the agenda title, 18 topics and life situations
-- (specs/16-personalization.md, part 1).
--
-- Additive for the Worker that is live while this is applied: it still calls
-- claim_explanation with four arguments, publish_explanation and
-- assign_knesset_topics. A later migration can drop the last two.

-- === Topics ==================================================================

-- examples_he is sent to the model and shown when choosing topics. An inactive
-- topic is no longer offered or assigned, but old sessions still point at it.
alter table public.topics
  add column examples_he text,
  add column active boolean not null default true;

insert into public.topics (id, name_he, examples_he, sort_order) values
  ('economy', 'מחירים, מיסים ותקציב', 'יוקר המחיה, מס הכנסה, תקציב המדינה', 1),
  ('work', 'עבודה ועסקים', 'זכויות עובדים, עסקים קטנים, פנסיה', 2),
  ('housing', 'דיור ותכנון', 'שכירות, מחירי דירות, התחדשות עירונית', 3),
  ('transport', 'תחבורה', 'כבישים, אוטובוסים, דוחות תנועה', 4),
  ('education', 'חינוך והשכלה גבוהה', 'גני ילדים, בתי ספר, אוניברסיטאות', 5),
  ('health', 'בריאות', 'בתי חולים, קופות חולים, תרופות', 6),
  ('welfare', 'רווחה', 'קצבאות, ביטוח לאומי, שירותים חברתיים', 7),
  ('local-gov', 'שלטון מקומי ופריפריה', 'עיריות, הנגב והגליל, שירותים לתושבים', 8),
  ('environment', 'סביבה, אנרגיה וחקלאות', 'זיהום אוויר, חשמל וגז, חקלאות', 9),
  ('military', 'צבא, מילואים ועורף', 'גיוס, מילואים, מיגון', 10),
  ('security', 'ביטחון וחוץ', 'ביטחון המדינה, יחסי חוץ, הסכמים', 11),
  ('policing', 'משטרה ופשיעה', 'עבודת המשטרה, מניעת פשיעה, כלי נשק', 12),
  ('justice', 'משפט וזכויות', 'בתי משפט, זכויות אזרח, הגנת הפרטיות', 13),
  ('government', 'ממשל ובחירות', 'בחירות, עבודת הכנסת, משרדי הממשלה', 14),
  ('gender-equality', 'מעמד האישה ושוויון מגדרי', 'שוויון בעבודה, אלימות נגד נשים, ייצוג', 15),
  ('immigration', 'עלייה והגירה', 'קליטת עולים, עובדים זרים, אזרחות', 16),
  ('culture-sport', 'תרבות, מורשת ושירותי דת', 'תיאטרון, ספורט, שירותי דת', 17),
  ('science-tech', 'תקשורת וטכנולוגיה', 'סלולר ואינטרנט, שידורים, בינה מלאכותית', 18),
  ('other', 'אחר', null, 99)
on conflict (id) do update set
  name_he = excluded.name_he,
  examples_he = excluded.examples_he,
  sort_order = excluded.sort_order;

update public.topics set active = false where id = 'foreign-affairs';

-- Carry over what people follow, once. One statement, so that a topic which is
-- added here isn't carried over again: foreign-affairs gives security, and that
-- must not give military too.
insert into public.user_topic_prefs (user_id, topic_id)
select p.user_id, carried.to_id
from public.user_topic_prefs p
join (values
  ('welfare', 'work'),
  ('security', 'military'),
  ('foreign-affairs', 'security'),
  ('foreign-affairs', 'immigration')
) as carried (from_id, to_id) on carried.from_id = p.topic_id
on conflict do nothing;

delete from public.user_topic_prefs where topic_id = 'foreign-affairs';

-- === Explanations ============================================================

alter table public.session_explanations
  -- The model's answer after the checks. Null on rows from before this change,
  -- and those are no longer shown.
  add column content jsonb,
  -- explanation_source() without starts_at, for the agenda the text is about.
  add column source jsonb,
  -- The official text it was made from, or null when it was made from the title.
  add column document jsonb,
  -- Set by hand when a text is wrong. The row stays, so no sync writes it again.
  add column hidden_at timestamptz,
  add column hidden_reason text,
  add constraint session_explanations_hidden_check check (
    (hidden_at is null) = (hidden_reason is null)
    and char_length(hidden_reason) between 1 and 500
  );

-- Set on every answer that couldn't be used. claim_explanation counts them.
alter table public.explanation_attempts
  add column invalid_output boolean not null default false;
create index explanation_attempts_invalid_idx
  on public.explanation_attempts (session_id, started_at desc) where invalid_output;

-- The groups of people that a session concerns. The list of groups is in code
-- (shared/situations.ts), so there is no foreign key for it. This says nothing
-- about any person: what a person marks never leaves their device.
create table public.session_situations (
  session_id integer not null references public.sessions (id) on delete cascade,
  situation_id text not null,
  primary key (session_id, situation_id)
);
alter table public.session_situations enable row level security;
revoke all on public.session_situations from public, anon, authenticated;
grant select, insert, update, delete on public.session_situations to service_role;

-- === Functions ===============================================================

-- As before, with p_force and the new status 'attempts'. The old version is
-- dropped, because two versions side by side make the call ambiguous.
drop function public.claim_explanation(integer, jsonb, text, integer);

create function public.claim_explanation(
  p_session integer, p_source jsonb, p_hash text, p_limit integer, p_force boolean default false
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  forced boolean := coalesce(p_force, false);
  attempt bigint;
  checked_at timestamptz;
begin
  perform pg_advisory_xact_lock(26401, 1);
  checked_at := clock_timestamp();
  if p_source is null or p_source is distinct from public.explanation_source(p_session)
    or (not forced and not exists (select 1 from public.sessions where id = p_session
      and synced_at > checked_at - interval '2 hours')) then
    return jsonb_build_object('status', 'changed');
  end if;
  -- A text that was hidden by hand stays, also when the prompt changed since.
  -- The caller checked this too, but someone may have hidden it a moment ago.
  if not forced and exists (select 1 from public.session_explanations where session_id = p_session
    and ((provider = 'gemini' and input_hash = p_hash)
      or (hidden_at is not null and content is not null and source = p_source - 'starts_at'))) then
    return jsonb_build_object('status', 'cached');
  end if;
  if exists (select 1 from public.explanation_attempts where session_id = p_session
    and finished_at is null and started_at > checked_at - interval '2 minutes') then
    return jsonb_build_object('status', 'busy');
  end if;
  -- An agenda that the model keeps failing on must not use up the daily limit.
  if not forced and (select count(*) from public.explanation_attempts where session_id = p_session
    and input_hash = p_hash and invalid_output and started_at > checked_at - interval '24 hours') >= 3 then
    return jsonb_build_object('status', 'attempts');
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

-- Internal, for the two functions below, which hold the lock. Sets the topics
-- and the groups of these sessions to what their saved text says. A session
-- without a text for its present agenda is left without them.
create function public.set_session_labels(p_sessions integer[]) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  current_texts integer[];
begin
  select coalesce(array_agg(e.session_id), '{}') into current_texts
  from public.session_explanations e
  where e.session_id = any (p_sessions) and e.content is not null
    and e.source = public.explanation_source(e.session_id) - 'starts_at';

  -- A topic that was set by hand protects the topics of its session.
  with unprotected as (
    select s.id from unnest(p_sessions) as s (id)
    where not exists (
      select 1 from public.session_topics t where t.session_id = s.id and t.source = 'manual'
    )
  ), wanted as (
    select distinct e.session_id, topic.id as topic_id
    from public.session_explanations e
    join unprotected on unprotected.id = e.session_id
    cross join lateral jsonb_array_elements_text(e.content -> 'topics') as topic (id)
    where e.session_id = any (current_texts)
  ), removed as (
    delete from public.session_topics t using unprotected
    where t.session_id = unprotected.id and t.source = 'ai' and not exists (
      select 1 from wanted w where w.session_id = t.session_id and w.topic_id = t.topic_id
    )
  )
  insert into public.session_topics as saved (session_id, topic_id, source)
  select session_id, topic_id, 'ai' from wanted
  on conflict (session_id, topic_id) do update set confidence = null
    where saved.confidence is not null;

  -- A hidden text gives topics, but no groups.
  with wanted as (
    select distinct e.session_id, person.value ->> 'id' as situation_id
    from public.session_explanations e
    cross join lateral jsonb_array_elements(e.content -> 'situations') as person (value)
    where e.session_id = any (current_texts) and e.hidden_at is null
  ), removed as (
    delete from public.session_situations g
    where g.session_id = any (p_sessions) and not exists (
      select 1 from wanted w where w.session_id = g.session_id and w.situation_id = g.situation_id
    )
  )
  insert into public.session_situations (session_id, situation_id)
  select session_id, situation_id from wanted
  on conflict do nothing;
end;
$$;

-- Saves a text with its topics and groups, all or nothing. Returns false, and
-- saves nothing, when the agenda changed while the text was being written. The
-- start time isn't part of the agenda: a session that only moved keeps its text.
create function public.publish_session_explanation(
  p_attempt bigint, p_session integer, p_source jsonb, p_hash text, p_model text,
  p_summary text, p_content jsonb, p_document jsonb
) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  began_at timestamptz;
begin
  perform pg_advisory_xact_lock(26401, 1);
  if jsonb_typeof(p_content) is distinct from 'object' then
    raise exception 'Invalid explanation content' using errcode = '22023';
  end if;
  update public.explanation_attempts set finished_at = clock_timestamp()
    where id = p_attempt and session_id = p_session and input_hash = p_hash and finished_at is null
      and started_at > clock_timestamp() - interval '2 minutes'
    returning started_at into began_at;
  if not found or p_source is null
    or (p_source - 'starts_at') is distinct from
      (public.explanation_source(p_session) - 'starts_at') then
    return false;
  end if;
  -- Someone hid the text while this one was being written. It stays hidden.
  if exists (select 1 from public.session_explanations
    where session_id = p_session and hidden_at > began_at) then
    return false;
  end if;
  insert into public.session_explanations
    (session_id, summary_he, provider, model, input_hash, generated_at, content, source, document)
    values (p_session, p_summary, 'gemini', p_model, p_hash, clock_timestamp(), p_content,
      p_source - 'starts_at', p_document)
    on conflict (session_id) do update set summary_he = excluded.summary_he,
      provider = excluded.provider, model = excluded.model, input_hash = excluded.input_hash,
      generated_at = excluded.generated_at, content = excluded.content, source = excluded.source,
      document = excluded.document, hidden_at = null, hidden_reason = null;
  perform public.set_session_labels(array[p_session]);
  return true;
end;
$$;

-- Runs after every sync, instead of assign_knesset_topics. The labels are set
-- again, and not only removed, because an agenda can change and change back.
-- Past and cancelled sessions keep what they have.
create function public.refresh_session_tags(p_run bigint) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(26401, 1);
  if p_run is null or p_run is distinct from (
    select max(id) from public.sync_runs
    where status = 'ok' and published_knesset_num is not null
  ) then
    return false;
  end if;
  perform public.set_session_labels(array(
    select s.id from public.sessions s
    where s.id > 0 and s.snapshot_public and not s.is_classified and not s.is_cancelled
      and s.starts_at >= date_trunc('day', now() at time zone 'Asia/Jerusalem')
        at time zone 'Asia/Jerusalem'
  ));
  return true;
end;
$$;

-- Takes a wrong text off the page. Returns false when there is no text.
create function public.hide_session_explanation(p_session integer, p_reason text) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(26401, 1);
  update public.session_explanations
    set hidden_at = clock_timestamp(), hidden_reason = p_reason
    where session_id = p_session and content is not null;
  if not found then
    return false;
  end if;
  delete from public.session_situations where session_id = p_session;
  return true;
end;
$$;

revoke execute on function
  public.claim_explanation(integer, jsonb, text, integer, boolean),
  public.set_session_labels(integer[]),
  public.publish_session_explanation(bigint, integer, jsonb, text, text, text, jsonb, jsonb),
  public.refresh_session_tags(bigint),
  public.hide_session_explanation(integer, text)
  from public, anon, authenticated;
grant execute on function
  public.claim_explanation(integer, jsonb, text, integer, boolean),
  public.set_session_labels(integer[]),
  public.publish_session_explanation(bigint, integer, jsonb, text, text, text, jsonb, jsonb),
  public.refresh_session_tags(bigint),
  public.hide_session_explanation(integer, text)
  to service_role;

-- Isolated database only, with every migration BEFORE
-- 20261227233124_explanation_content.sql, and not that one: it runs here.
-- Run it with psql, which knows \ir. Everything rolls back.
begin;

create temporary table followed (name text, topic_id text) on commit drop;
insert into followed values
  ('welfare', 'welfare'),
  ('security', 'security'),
  ('foreign', 'foreign-affairs'),
  ('all three', 'welfare'), ('all three', 'security'), ('all three', 'foreign-affairs'),
  ('other topics', 'health'), ('other topics', 'other');

create temporary table people on commit drop as
  select name, gen_random_uuid() as id from (select distinct name from followed) names;
insert into auth.users (id, email) select id, id || '@example.invalid' from people;
insert into public.user_topic_prefs (user_id, topic_id)
  select people.id, followed.topic_id from followed join people using (name);

-- What the live Worker saved before the change, and must stay readable.
insert into public.committees (id, knesset_num, name) values (90200, 26, 'Carry-over fixture');
insert into public.sessions
  (id, committee_id, knesset_num, starts_at, knesset_status_id, is_classified, snapshot_public)
  values (90200, 90200, 26, now(), 192, false, true);
insert into public.session_topics (session_id, topic_id, source)
  values (90200, 'foreign-affairs', 'ai');
insert into public.session_explanations (session_id, summary_he, provider, input_hash)
  values (90200, 'טקסט ישן', 'gemini', 'old');

\ir ../migrations/20261227233124_explanation_content.sql

do $$
declare
  after jsonb;
begin
  select jsonb_object_agg(name, topics) into after from (
    select people.name, jsonb_agg(p.topic_id order by p.topic_id) as topics
    from people join public.user_topic_prefs p on p.user_id = people.id
    group by people.name
  ) saved;
  -- Each once: the primary key would refuse a second one.
  assert after = '{
    "welfare": ["welfare", "work"],
    "security": ["military", "security"],
    "foreign": ["immigration", "security"],
    "all three": ["immigration", "military", "security", "welfare", "work"],
    "other topics": ["health", "other"]
  }'::jsonb, format('carried over: %s', after);

  assert (select not active from public.topics where id = 'foreign-affairs');
  assert exists (select 1 from public.session_topics
    where session_id = 90200 and topic_id = 'foreign-affairs'), 'old sessions keep their topic';
  assert exists (select 1 from public.session_explanations
    where session_id = 90200 and content is null and hidden_at is null);
end;
$$;

rollback;

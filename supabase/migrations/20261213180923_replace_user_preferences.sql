-- Only the authenticated Worker route supplies the user ID and demo policy.
create function public.replace_user_preferences(
  p_user_id uuid, p_committee_ids integer[], p_topic_ids text[], p_show_demo boolean
) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  -- Serialize full replacements even when this user has no preference rows yet.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  -- Comparing counts also rejects duplicates and null elements.
  if p_user_id is null or p_committee_ids is null or p_topic_ids is null
    or cardinality(p_committee_ids) > 100 or cardinality(p_topic_ids) > 50
    or cardinality(p_committee_ids) <> (
      select count(*) from public.committees
      where id = any(p_committee_ids) and (not is_demo or p_show_demo)
    )
    or cardinality(p_topic_ids) <> (
      select count(*) from public.topics where id = any(p_topic_ids)
    )
  then
    return false;
  end if;

  delete from public.user_committee_prefs where user_id = p_user_id;
  delete from public.user_topic_prefs where user_id = p_user_id;
  insert into public.user_committee_prefs (user_id, committee_id)
    select p_user_id, unnest(p_committee_ids);
  insert into public.user_topic_prefs (user_id, topic_id)
    select p_user_id, unnest(p_topic_ids);
  return true;
end;
$$;

revoke execute on function public.replace_user_preferences(uuid, integer[], text[], boolean)
  from public, anon, authenticated;
grant execute on function public.replace_user_preferences(uuid, integer[], text[], boolean)
  to service_role;

begin;
-- Archived sessions of the given courses that started before a cursor,
-- newest first, with their attendance. The academy server decides the
-- courses and learners a caller may see; null learners means all of them.
create function public.academy_archive_read(
 courses text[], learners text[], older_than timestamptz, limit_count integer)
returns jsonb language sql stable security invoker set search_path='' as $$
 with picked as (
   select a.data from public.academy_archive a
   where a.kind='session' and a.data->>'course' = any(courses)
     and (a.data->>'start')::timestamptz < older_than
   order by (a.data->>'start')::timestamptz desc
   limit least(greatest(limit_count,1),500))
 select coalesce((select jsonb_agg(data) from picked),'[]'::jsonb) ||
   coalesce((select jsonb_agg(a.data) from public.academy_archive a
     where a.kind='attendance'
       and a.data->>'ref' in (select data->>'id' from picked)
       and (learners is null or a.data->>'student' = any(learners))),'[]'::jsonb)
$$;
revoke all on function public.academy_archive_read(text[],text[],timestamptz,integer) from public,anon,authenticated;
grant execute on function public.academy_archive_read(text[],text[],timestamptz,integer) to service_role;
commit;

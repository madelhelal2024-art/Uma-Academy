begin;
-- Learners read only what the server view shows them: no lessons in hidden
-- units, nothing linked to such a lesson or to a draft lesson, and no quiz
-- before it opens. Staff reads are unchanged. Mirrors hiddenUnit() and the
-- quiz opening check in lib/domain.ts.
create function academy_private.lesson_hidden(lesson jsonb) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((
   select (c.data->'unitHidden'->>((lesson->>'unitIndex')::int))::boolean
   from public.academy_records c
   where c.kind='course' and c.id::text=lesson->>'course'), false)
$$;
create function academy_private.learner_visible(row_kind text, row_data jsonb) returns boolean
language sql stable security definer set search_path='' as $$
 select (case
   when row_kind not in ('lesson','resource','assignment','quiz','session','announcement') then true
   when row_kind='lesson' then not academy_private.lesson_hidden(row_data)
   else coalesce((
     select case when l.data->>'unitIndex' is null then true
       else not academy_private.lesson_hidden(l.data) and l.data->>'status'<>'Draft' end
     from public.academy_records l
     where l.kind='lesson' and l.id::text=row_data->>'ref'), true)
 end)
 and (row_kind<>'quiz' or row_data->>'start' is null or (row_data->>'start')::timestamptz<=now())
$$;
revoke all on function academy_private.lesson_hidden(jsonb),academy_private.learner_visible(text,jsonb) from public,anon;
grant execute on function academy_private.lesson_hidden(jsonb),academy_private.learner_visible(text,jsonb) to authenticated;
create policy learner_visibility on public.academy_records as restrictive for select to authenticated using (
 (select academy_private.current_role_name())<>'student' or academy_private.learner_visible(kind,data)
);
commit;

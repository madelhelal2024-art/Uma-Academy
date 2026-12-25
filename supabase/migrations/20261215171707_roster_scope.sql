begin;
-- Match the server's current roster when reading results via the Data API.
create function academy_private.roster_access(course_id text, learner_id text)
returns boolean language sql stable security definer set search_path='' as $$
 select academy_private.current_role_name()='teacher'
  and academy_private.in_course(course_id)
  and exists (
    select 1 from public.academy_records e
    where e.kind='enrollment' and e.data->>'status'='Active'
      and e.data->>'course'=course_id and e.data->>'student'=learner_id
  )
$$;
revoke all on function academy_private.roster_access(text,text) from public,anon;
grant execute on function academy_private.roster_access(text,text) to authenticated;
create policy restrict_roster on public.academy_records as restrictive for select to authenticated using (
 (select academy_private.current_role_name())='admin' or (
    (kind <> 'enrollment' or data->>'status'='Active')
    and (
      kind not in ('attendance','evaluation','submission')
      or (select academy_private.current_role_name()) <> 'teacher'
      or academy_private.roster_access(data->>'course',data->>'student')
    )
 )
);
commit;

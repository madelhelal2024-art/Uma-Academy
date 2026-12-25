begin;
-- The built-in event trigger is run by PostgreSQL, not by application clients.
do $$
begin
 if to_regprocedure('public.rls_auto_enable()') is not null then
   revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
 end if;
end $$;
create policy revision_backend_only on academy_private.version for all to service_role using (true) with check(true);
commit;

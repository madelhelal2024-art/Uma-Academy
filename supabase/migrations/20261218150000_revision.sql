-- The current revision, so the server can reuse a snapshot it already holds.
create function public.academy_revision() returns bigint language sql stable security invoker set search_path='' as $$
 select revision from academy_private.version
$$;
revoke all on function public.academy_revision() from public,anon,authenticated;
grant execute on function public.academy_revision() to service_role;

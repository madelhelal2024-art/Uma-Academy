begin;
-- Apply only what a request changed, under the same revision lock as
-- academy_commit. New rows go before every stored row, in payload order, so
-- the snapshot keeps its order without renumbering existing positions.
create function public.academy_apply(payload jsonb) returns boolean
language plpgsql security invoker set search_path='' as $$
declare lowest integer; added integer;
begin
 if jsonb_typeof(payload->'inserts') is distinct from 'array'
   or jsonb_typeof(payload->'upserts') is distinct from 'array'
   or jsonb_typeof(payload->'deletes') is distinct from 'array'
   or jsonb_typeof(payload->'users') is distinct from 'array' then return false; end if;
 update academy_private.version set revision=revision+1 where revision=(payload->>'version')::bigint;
 if not found then return false; end if;
 insert into public.academy_profiles(id,name,email,role,enabled,epoch)
 select (v->>'id')::uuid,v->>'name',v->>'email',v->>'role',(v->>'enabled')::boolean,(v->>'epoch')::int
 from jsonb_array_elements(payload->'users') v
 on conflict(id) do update set name=excluded.name,email=excluded.email,role=excluded.role,enabled=excluded.enabled,epoch=excluded.epoch;
 delete from public.academy_records a
 where a.id::text in (select jsonb_array_elements_text(payload->'deletes'));
 update public.academy_records r set kind=v->>'kind',data=v
 from jsonb_array_elements(payload->'upserts') v
 where r.id=(v->>'id')::uuid;
 select coalesce(min(position),0) into lowest from public.academy_records;
 added := jsonb_array_length(payload->'inserts');
 insert into public.academy_records(id,kind,data,position)
 select (v->>'id')::uuid,v->>'kind',v,lowest-added+(idx::int-1)
 from jsonb_array_elements(payload->'inserts') with ordinality x(v,idx);
 return true;
end
$$;
revoke all on function public.academy_apply(jsonb) from public,anon,authenticated;
grant execute on function public.academy_apply(jsonb) to service_role;
commit;

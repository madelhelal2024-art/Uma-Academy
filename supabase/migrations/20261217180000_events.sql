begin;
-- Audit entries and notifications grow with every action and are only read
-- by their recipient or, for audit, by administrators. They leave the shared
-- snapshot and are loaded per request with a limit.
create table public.academy_events(
 id uuid primary key,
 kind text not null check(kind in ('audit','notice')),
 recipient uuid,
 data jsonb not null check((data->>'id')::uuid=id and data->>'kind'=kind and jsonb_typeof(data)='object'),
 created timestamptz not null default now()
);
create index academy_events_recipient on public.academy_events(recipient,created desc) where kind='notice';
create index academy_events_audit on public.academy_events(created desc) where kind='audit';
alter table public.academy_events enable row level security;
revoke all on public.academy_events from anon,authenticated,public;
grant select on public.academy_events to authenticated;
grant select,insert,update,delete on public.academy_events to service_role;
create policy own_notices_or_admin on public.academy_events for select to authenticated using (
 (select academy_private.current_role_name()) is not null and (
  (kind='notice' and recipient=(select auth.uid()))
  or (select academy_private.current_role_name())='admin'));

-- Move what is already stored.
insert into public.academy_events(id,kind,recipient,data,created)
select id,kind,
 case when kind='notice' and data->>'ref' ~ '^[0-9a-f-]{36}$' then (data->>'ref')::uuid end,
 data, coalesce((data->>'created')::timestamptz, now())
from public.academy_records where kind in ('audit','notice');
delete from public.academy_records where kind in ('audit','notice');

-- A recipient's latest notices and, for administrators, the latest audit.
create function public.academy_events_for(recipient uuid, include_audit boolean, limit_count integer)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(data order by created desc),'[]'::jsonb) from (
  (select data,created from public.academy_events e
   where e.kind='notice' and e.recipient=academy_events_for.recipient
   order by created desc limit least(greatest(limit_count,1),500))
  union all
  (select data,created from public.academy_events e
   where include_audit and e.kind='audit'
   order by created desc limit least(greatest(limit_count,1),500))
 ) picked
$$;
revoke all on function public.academy_events_for(uuid,boolean,integer) from public,anon,authenticated;
grant execute on function public.academy_events_for(uuid,boolean,integer) to service_role;

-- Same contract as before; rows of an event kind go to academy_events.
create or replace function public.academy_apply(payload jsonb) returns boolean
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
 delete from public.academy_events a
 where a.id::text in (select jsonb_array_elements_text(payload->'deletes'));
 update public.academy_records r set kind=v->>'kind',data=v
 from jsonb_array_elements(payload->'upserts') v
 where r.id=(v->>'id')::uuid and v->>'kind' not in ('audit','notice');
 update public.academy_events e set data=v
 from jsonb_array_elements(payload->'upserts') v
 where e.id=(v->>'id')::uuid and v->>'kind' in ('audit','notice');
 insert into public.academy_events(id,kind,recipient,data,created)
 select (v->>'id')::uuid,v->>'kind',
  case when v->>'kind'='notice' and v->>'ref' ~ '^[0-9a-f-]{36}$' then (v->>'ref')::uuid end,
  v,coalesce((v->>'created')::timestamptz,now())
 from jsonb_array_elements(payload->'inserts') v
 where v->>'kind' in ('audit','notice');
 select coalesce(min(position),0) into lowest from public.academy_records;
 select count(*) into added from jsonb_array_elements(payload->'inserts') v where v->>'kind' not in ('audit','notice');
 insert into public.academy_records(id,kind,data,position)
 select id,kind,v,lowest-added+(row_number() over (order by idx))::int-1
 from (select (v->>'id')::uuid id,v->>'kind' kind,v,idx
       from jsonb_array_elements(payload->'inserts') with ordinality x(v,idx)
       where v->>'kind' not in ('audit','notice')) kept;
 return true;
end
$$;
commit;

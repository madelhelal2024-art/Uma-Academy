-- Apply only to a dedicated academy project. This migration never resets an existing schema.
begin;
create schema academy_private;
revoke all on schema academy_private from public,anon,authenticated;
grant usage on schema academy_private to authenticated,service_role;
create table public.academy_profiles (
 id uuid primary key references auth.users(id) on delete restrict,
 name text not null check(length(name) between 1 and 120),
 email text not null unique check(email=lower(email)),
 role text not null check(role in ('admin','teacher','student')),
 enabled boolean not null default false, epoch integer not null default 1 check(epoch>0)
);
create table public.academy_records(
 id uuid primary key,
 kind text not null,
 data jsonb not null check((data->>'id')::uuid=id and data->>'kind'=kind and jsonb_typeof(data)='object'),
 position integer not null
);
create index academy_kinds on public.academy_records(kind);
create index academy_course_scope on public.academy_records((data->>'course'),(data->>'student'));
create unique index academy_one_enrollment on public.academy_records((data->>'course'),(data->>'student')) where kind='enrollment' and data->>'status'='Active';
create unique index academy_one_submission on public.academy_records((data->>'ref'),(data->>'student')) where kind='submission';
create unique index academy_one_attendance on public.academy_records((data->>'ref'),(data->>'student')) where kind='attendance';
create unique index academy_one_publication on public.academy_records((data->>'slug')) where kind='publication';
create table academy_private.version(id boolean primary key default true check(id), revision bigint not null default 0);
insert into academy_private.version default values;
alter table public.academy_profiles enable row level security;
alter table public.academy_records enable row level security;
alter table academy_private.version enable row level security;
revoke all on public.academy_profiles,public.academy_records,academy_private.version from anon,authenticated,public;
grant select on public.academy_profiles,public.academy_records to authenticated;
grant select,insert,update,delete on public.academy_profiles,public.academy_records,academy_private.version to service_role;
-- Private lookup for recursive membership policies. No user-supplied subject.
create function academy_private.current_role_name() returns text language sql stable security definer set search_path='' as $$
 select role from public.academy_profiles where id=auth.uid() and enabled
$$;
create function academy_private.in_course(course text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(
 select 1 from public.academy_records c
 where auth.uid() is not null and c.id::text=course and c.kind='course' and c.data->>'status'='Published'
 and ((academy_private.current_role_name()='teacher' and c.data->>'teacher'=auth.uid()::text)
 or (academy_private.current_role_name()='student' and exists (
 select 1 from public.academy_records e where e.kind='enrollment' and e.data->>'status'='Active' and e.data->>'student'=auth.uid()::text and e.data->>'course'=course))))
$$;
revoke all on function academy_private.in_course(text),academy_private.current_role_name() from public,anon;
grant execute on function academy_private.in_course(text),academy_private.current_role_name() to authenticated;
create policy own_active_profile on public.academy_profiles for select to authenticated using (
 (id=(select auth.uid()) and enabled) or (select academy_private.current_role_name())='admin');
create policy scoped_read on public.academy_records for select to authenticated using (
 (select academy_private.current_role_name()) is not null and (
 (select academy_private.current_role_name())='admin'
 or (kind='course' and academy_private.in_course(id::text))
 or (kind in ('resource','lesson','assignment','quiz','announcement','session') and data->>'status'<>'Draft' and academy_private.in_course(data->>'course'))
 or (kind in ('attendance','evaluation','submission','enrollment') and academy_private.in_course(data->>'course')
     and (data->>'student'=(select auth.uid())::text or (select academy_private.current_role_name())='teacher'))
 or (kind in ('notice','message') and (data->>'ref'=(select auth.uid())::text or data->>'author'=(select auth.uid())::text))
 or (kind in ('certificate','subscription','payment','order','goal','note','ticket') and data->>'student'=(select auth.uid())::text)
 ));
-- Trusted server only. Compare the version under lock before applying one complete transaction.
create function public.academy_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$
select jsonb_build_object('version',(select revision from academy_private.version),
 'users',coalesce((select jsonb_agg(to_jsonb(p)) from public.academy_profiles p),'[]'::jsonb),
 'rows',coalesce((select jsonb_agg(data order by position) from public.academy_records),'[]'::jsonb))
$$;
create function public.academy_commit(payload jsonb) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if jsonb_typeof(payload->'rows') is distinct from 'array' or jsonb_typeof(payload->'users') is distinct from 'array' then return false; end if;
 update academy_private.version set revision=revision+1 where revision=(payload->>'version')::bigint;
 if not found then return false;end if;
 insert into public.academy_profiles(id,name,email,role,enabled,epoch)
 select (v->>'id')::uuid,v->>'name',v->>'email',v->>'role',(v->>'enabled')::boolean,(v->>'epoch')::int from jsonb_array_elements(payload->'users') v
 on conflict(id) do update set name=excluded.name,email=excluded.email,role=excluded.role,enabled=excluded.enabled,epoch=excluded.epoch;
 delete from public.academy_records a where not exists (select 1 from jsonb_array_elements(payload->'rows') i where i->>'id'=a.id::text);
 update public.academy_records r set kind=v->>'kind',data=v,position=idx
 from jsonb_array_elements(payload->'rows') with ordinality x(v,idx)
 where r.id=(v->>'id')::uuid and (r.data is distinct from v or r.position<>idx);
 insert into public.academy_records(id,kind,data,position)
 select (v->>'id')::uuid,v->>'kind',v,idx from jsonb_array_elements(payload->'rows') with ordinality x(v,idx)
 where not exists(select 1 from public.academy_records a where a.id=(v->>'id')::uuid);
 return true;
end
$$;
revoke all on function public.academy_snapshot(),public.academy_commit(jsonb) from public,anon,authenticated;
grant execute on function public.academy_snapshot(),public.academy_commit(jsonb) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('academy','academy',false,4000000,array['image/png','image/jpeg','image/webp','application/pdf']);
-- No direct object grants. The file route checks ownership on each request.
commit;

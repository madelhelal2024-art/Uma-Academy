// The academy's tables and functions on its own PostgreSQL server, made on the
// first connection. Same as supabase/migrations, without Supabase's roles: only
// this server connects. tests/postgres.test.mjs keeps the functions identical.
export const SCHEMA = String.raw`create schema academy_private;
create table public.academy_profiles (
 id uuid primary key,
 name text not null check(length(name) between 1 and 120),
 email text not null unique check(email=lower(email)),
 role text not null check(role in ('admin','teacher','student','parent','secretary','head','accountant')),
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
create table public.academy_events(
 id uuid primary key,
 kind text not null check(kind in ('audit','notice')),
 recipient uuid,
 data jsonb not null check((data->>'id')::uuid=id and data->>'kind'=kind and jsonb_typeof(data)='object'),
 created timestamptz not null default now()
);
create index academy_events_recipient on public.academy_events(recipient,created desc) where kind='notice';
create index academy_events_audit on public.academy_events(created desc) where kind='audit';
create table public.academy_archive(
 id uuid primary key,
 kind text not null check(kind in ('session','attendance')),
 data jsonb not null check((data->>'id')::uuid=id and data->>'kind'=kind),
 archived timestamptz not null default now()
);
create index academy_archive_course on public.academy_archive((data->>'course'),(data->>'start'));
create index academy_archive_student on public.academy_archive((data->>'student')) where kind='attendance';
create index academy_archive_teacher on public.academy_archive((data->>'teacher')) where kind='session';
create table academy_private.rate (
 key text primary key check (key ~ '^[0-9a-f]{64}$'),
 hits integer not null,
 reset_at timestamptz not null
);
create table academy_private.board (
 owner text not null check (owner ~ '^[A-Za-z0-9_-]{1,64}$'),
 student text not null check (student ~ '^[A-Za-z0-9_-]{0,64}$'),
 surface text not null check (surface ~ '^[a-z][a-z0-9]{0,15}$'),
 data jsonb not null check (pg_column_size(data) <= 400000),
 updated_at timestamptz not null default now(),
 primary key (owner, student, surface)
);
-- Passwords, hashed (lib/passwords.ts). Supabase Auth keeps them elsewhere.
create table academy_private.credentials(id uuid primary key, hash text not null, updated_at timestamptz not null default now());
-- When the daily archive last ran: there is no scheduler here.
create table academy_private.upkeep(id boolean primary key default true check(id), archived_at timestamptz not null default now());
insert into academy_private.upkeep default values;

create or replace function public.academy_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$
select jsonb_build_object('version',(select revision from academy_private.version),
 'users',coalesce((select jsonb_agg(to_jsonb(p)) from public.academy_profiles p),'[]'::jsonb),
 'rows',coalesce((select jsonb_agg(data order by position) from public.academy_records),'[]'::jsonb))
$$;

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

create or replace function public.academy_revision() returns bigint language sql stable security invoker set search_path='' as $$
 select revision from academy_private.version
$$;

create or replace function public.academy_events_for(recipient uuid, include_audit boolean, limit_count integer)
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

create or replace function public.academy_archive_old(horizon_days integer default 60)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare sessions_moved integer; attendance_moved integer; lowest integer;
begin
 if horizon_days < 30 then raise exception 'Archive horizon must be at least 30 days'; end if;
 drop table if exists pg_temp.old_sessions, pg_temp.old_attendance, pg_temp.tallies;
 create temp table old_sessions on commit drop as
 select s.id, s.data from public.academy_records s
 where s.kind='session'
   and (s.data->>'end')::timestamptz < now() - make_interval(days => horizon_days)
   and not exists (
     select 1 from public.academy_records e
     join public.academy_records sub on sub.kind='subscription'
       and sub.data->>'student'=e.data->>'student'
       and sub.data->>'status'='Active'
       and sub.data->>'mode'='Classes'
       and (sub.data->>'end')::timestamptz > now()
       and (sub.data->>'created')::timestamptz <= (s.data->>'start')::timestamptz
     where e.kind='enrollment' and e.data->>'status'='Active'
       and e.data->>'course'=s.data->>'course');
 create temp table old_attendance on commit drop as
 select a.id, a.data from public.academy_records a
 join old_sessions o on a.data->>'ref'=o.id::text
 where a.kind='attendance';
 select count(*) into sessions_moved from old_sessions;
 select count(*) into attendance_moved from old_attendance;
 if sessions_moved=0 then
   return jsonb_build_object('sessions',0,'attendance',0);
 end if;

 create temp table tallies on commit drop as
 select person,
   sum(completed)::numeric completed, sum(scheduled)::numeric scheduled,
   sum(present)::integer present, sum(marked)::integer marked,
   sum(classes)::integer classes
 from (
   select o.data->>'teacher' person,
     case when o.data->>'status'='Completed' then extract(epoch from
       ((o.data->>'end')::timestamptz-(o.data->>'start')::timestamptz))/60 else 0 end completed,
     case when o.data->>'status'='Scheduled' then extract(epoch from
       ((o.data->>'end')::timestamptz-(o.data->>'start')::timestamptz))/60 else 0 end scheduled,
     0 present, 0 marked, (o.data->>'status'='Completed')::integer classes
   from old_sessions o where o.data->>'teacher' is not null
   union all
   select a.data->>'student', 0, 0, (a.data->>'status' in ('Present','Late'))::integer, 1, 0
   from old_attendance a where a.data->>'student' is not null
 ) t group by person;

 update public.academy_records r set data = r.data || jsonb_build_object(
   'completedMinutes', coalesce((r.data->>'completedMinutes')::numeric,0)+t.completed,
   'scheduledMinutes', coalesce((r.data->>'scheduledMinutes')::numeric,0)+t.scheduled,
   'present', coalesce((r.data->>'present')::integer,0)+t.present,
   'marked', coalesce((r.data->>'marked')::integer,0)+t.marked,
   'completedClasses', coalesce((r.data->>'completedClasses')::integer,0)+t.classes,
   'updated', now())
 from tallies t where r.kind='tally' and r.data->>'ref'=t.person;

 select coalesce(min(position),0) into lowest from public.academy_records;
 insert into public.academy_records(id,kind,data,position)
 select md5('tally:'||t.person)::uuid, 'tally', jsonb_build_object(
   'id', md5('tally:'||t.person)::uuid, 'kind', 'tally', 'title', 'Archived totals',
   'status', 'Archived', 'author', t.person, 'ref', t.person,
   'created', now(), 'updated', now(),
   'completedMinutes', t.completed, 'scheduledMinutes', t.scheduled,
   'present', t.present, 'marked', t.marked, 'completedClasses', t.classes),
   lowest - (row_number() over (order by t.person))::integer
 from tallies t
 where not exists (select 1 from public.academy_records r where r.kind='tally' and r.data->>'ref'=t.person);

 insert into public.academy_archive(id,kind,data)
 select id,'session',data from old_sessions
 union all select id,'attendance',data from old_attendance;
 delete from public.academy_records
 where id in (select id from old_sessions union all select id from old_attendance);
 -- Requests holding the previous snapshot must reload before saving.
 update academy_private.version set revision=revision+1;
 return jsonb_build_object('sessions',sessions_moved,'attendance',attendance_moved);
end
$$;

create or replace function public.academy_archive_read(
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

create or replace function public.academy_rate_hit(rate_key text, cap integer, window_ms integer)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  total integer;
begin
  if rate_key !~ '^[0-9a-f]{64}$' or cap < 1 or window_ms < 1000 or window_ms > 86400000 then
    raise exception 'invalid limit';
  end if;
  insert into academy_private.rate as r (key, hits, reset_at)
  values (rate_key, 1, now() + make_interval(secs => window_ms / 1000.0))
  on conflict (key) do update set
    hits = case when r.reset_at < now() then 1 else r.hits + 1 end,
    reset_at = case when r.reset_at < now() then excluded.reset_at else r.reset_at end
  returning hits into total;
  -- Now and then, forget limits that ended a day ago.
  if random() < 0.01 then
    delete from academy_private.rate where reset_at < now() - interval '1 day';
  end if;
  return total <= cap;
end;
$$;

create or replace function public.academy_board_read(board_owner text, board_student text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    jsonb_object_agg(surface, jsonb_build_object('data', data, 't', floor(extract(epoch from updated_at) * 1000))),
    '{}'::jsonb)
  from academy_private.board
  where owner = board_owner and student = board_student;
$$;

create or replace function public.academy_board_write(board_owner text, board_student text, pages jsonb)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  item record;
begin
  if jsonb_typeof(pages) <> 'object' then raise exception 'invalid pages'; end if;
  if (select count(*) from jsonb_object_keys(pages)) > 40 then raise exception 'too many pages'; end if;
  for item in select key, value from jsonb_each(pages) loop
    if item.value is null or jsonb_typeof(item.value) = 'null' then
      delete from academy_private.board
      where owner = board_owner and student = board_student and surface = item.key;
    else
      insert into academy_private.board as b (owner, student, surface, data, updated_at)
      values (board_owner, board_student, item.key, item.value, now())
      on conflict (owner, student, surface) do update set data = excluded.data, updated_at = now();
    end if;
  end loop;
  return true;
end;
$$;
`;

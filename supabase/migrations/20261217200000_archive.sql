begin;
-- Sessions and attendance are most of the stored data. Once a session ended
-- more than the horizon ago it leaves the shared snapshot for this archive,
-- unless an active class subscription of an enrolled learner still counts it.
-- Totals per person stay in the snapshot as one `tally` row each.
create table public.academy_archive(
 id uuid primary key,
 kind text not null check(kind in ('session','attendance')),
 data jsonb not null check((data->>'id')::uuid=id and data->>'kind'=kind and jsonb_typeof(data)='object'),
 archived timestamptz not null default now()
);
create index academy_archive_course on public.academy_archive((data->>'course'),(data->>'start'));
create index academy_archive_student on public.academy_archive((data->>'student')) where kind='attendance';
create index academy_archive_teacher on public.academy_archive((data->>'teacher')) where kind='session';
alter table public.academy_archive enable row level security;
revoke all on public.academy_archive from anon,authenticated,public;
grant select,insert,update,delete on public.academy_archive to service_role;

create function public.academy_archive_old(horizon_days integer default 60)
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
   select a.data->>'student', 0, 0, (a.data->>'status'='Present')::integer, 1, 0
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
revoke all on function public.academy_archive_old(integer) from public,anon,authenticated;
grant execute on function public.academy_archive_old(integer) to service_role;
commit;

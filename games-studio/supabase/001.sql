create schema games_studio;
revoke all on schema games_studio from public,anon,authenticated;
create table games_studio.revision(singleton boolean primary key default true check(singleton), seq bigint not null default 0);
insert into games_studio.revision default values;
alter table games_studio.revision enable row level security;
create table games_studio.records(
 id uuid primary key, kind text not null, tenant uuid not null, body jsonb not null,
 check(body->>'id'=id::text and body->>'kind'=kind and body->>'org'=tenant::text)
);
create index gs_tenant on games_studio.records(tenant,kind);
create index gs_owner on games_studio.records((body->>'owner'),kind);
create unique index gs_pin on games_studio.records((body->>'pin')) where kind='game_rooms';
create unique index gs_account on games_studio.records((body->>'email')) where kind='profiles';
alter table games_studio.records enable row level security;
revoke all on all tables in schema games_studio from public,anon,authenticated;
-- Only opaque invalidations are public. Never include a PIN, player or payload.
create table public.gs_signals(key uuid primary key, tick bigint not null);
alter table public.gs_signals enable row level security;
revoke all on public.gs_signals from public,anon,authenticated;
grant select on public.gs_signals to anon, authenticated;
create policy read_gs_pulse on public.gs_signals for select to anon,authenticated using(true);
alter publication supabase_realtime add table public.gs_signals;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('gs-media','gs-media',false,2500000,array['image/png','image/jpeg','image/webp','audio/mpeg','audio/ogg','audio/webm','video/mp4']);
create policy gs_server_only on storage.objects as restrictive for all to anon,authenticated using(bucket_id <> 'gs-media') with check(bucket_id <> 'gs-media');
create function public.gs_read() returns jsonb language sql security definer stable set search_path = '' as $$
 select jsonb_build_object('v',seq,'rows',coalesce((select jsonb_agg(body) from games_studio.records),'[]'::jsonb)) from games_studio.revision
$$;
create function public.gs_commit(expected bigint,changes jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
declare x jsonb;
begin
 update games_studio.revision set seq=seq+1 where seq=expected;
 if not found then return false; end if;
 for x in select value from jsonb_array_elements(changes) loop
  insert into games_studio.records(id,kind,tenant,body) values ((x->>'id')::uuid,x->>'kind',(x->>'org')::uuid,x)
  on conflict(id) do update set body=excluded.body;
  if x->>'kind'='game_rooms' then
   insert into public.gs_signals values ((x->>'signal')::uuid,expected+1) on conflict(key) do update set tick=excluded.tick;
  end if;
 end loop;
 return true;
end$$;
revoke all on function public.gs_read(),public.gs_commit(bigint,jsonb) from public,anon,authenticated;
grant execute on function public.gs_read(),public.gs_commit(bigint,jsonb) to service_role;

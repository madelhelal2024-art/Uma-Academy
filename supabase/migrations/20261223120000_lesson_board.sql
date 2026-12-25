-- The lesson board's pages (drawing, typed text, word marks, paper) for each
-- teacher, and for each of their learners or no learner (student = '').
-- Kept apart from the academy state: pages are large and read only when the
-- board opens. Reached only by the academy server (service role), which
-- checks that the teacher teaches the learner.
create table if not exists academy_private.board (
  owner text not null check (owner ~ '^[A-Za-z0-9_-]{1,64}$'),
  student text not null check (student ~ '^[A-Za-z0-9_-]{0,64}$'),
  surface text not null check (surface ~ '^[a-z][a-z0-9]{0,15}$'),
  data jsonb not null check (pg_column_size(data) <= 400000),
  updated_at timestamptz not null default now(),
  primary key (owner, student, surface)
);
alter table academy_private.board enable row level security;
revoke all on academy_private.board from public, anon, authenticated;
grant select, insert, update, delete on academy_private.board to service_role;

-- Every page of one board, with the time each was last saved (ms).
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

-- Saves the pages given ({surface: data}); a null page is deleted.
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
revoke all on function public.academy_board_read(text, text) from public, anon, authenticated;
revoke all on function public.academy_board_write(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.academy_board_read(text, text) to service_role;
grant execute on function public.academy_board_write(text, text, jsonb) to service_role;

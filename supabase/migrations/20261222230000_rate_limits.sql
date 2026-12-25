-- Request limits shared by every server instance (sign-in, sign-up,
-- password reset, checkout, the assistant). Keys arrive already hashed
-- (SHA-256), so no email or IP address is stored here.
create table if not exists academy_private.rate (
  key text primary key check (key ~ '^[0-9a-f]{64}$'),
  hits integer not null,
  reset_at timestamptz not null
);
alter table academy_private.rate enable row level security;
revoke all on academy_private.rate from public, anon, authenticated;
grant select, insert, update, delete on academy_private.rate to service_role;

-- Counts one hit and says whether it is still within the limit.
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
revoke all on function public.academy_rate_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.academy_rate_hit(text, integer, integer) to service_role;

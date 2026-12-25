-- Nightly archive of sessions and attendance that ended over 60 days ago.
-- Run once on the hosted project after the migrations. It is not a migration
-- because pg_cron is not available in the local PGlite test database.
create extension if not exists pg_cron;
select cron.schedule(
  'academy-archive',
  '47 3 * * *', -- 03:47 UTC daily
  $$select public.academy_archive_old(60)$$
);

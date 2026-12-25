begin;
-- The secretariat, heads of department and accountants work through the server view only.
-- RLS keeps its default deny for them: no branch of scoped_read matches these
-- roles, so each reads only their own profile directly.
alter table public.academy_profiles drop constraint academy_profiles_role_check;
alter table public.academy_profiles add constraint academy_profiles_role_check
  check (role in ('admin','teacher','student','parent','secretary','head','accountant'));
commit;

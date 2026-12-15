create role anon;
create role authenticated;
create role service_role bypassrls;
create table public.users(id uuid primary key);
create table public.enrollments(id uuid primary key,user_id uuid references public.users(id) on delete cascade);

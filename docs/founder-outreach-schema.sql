-- Draft for local review and Supabase CLI migration generation; do not apply directly to production.
create table public.founder_messages (
  send_date date not null,
  scope_key text not null,
  enrollment_id uuid references public.enrollments(id) on delete cascade,
  note text,
  youtube_id text,
  primary key (send_date, scope_key),
  check ((scope_key = 'all' and enrollment_id is null) or
         (enrollment_id is not null and scope_key = enrollment_id::text)),
  check (note is not null or youtube_id is not null),
  check (note is null or char_length(note) between 1 and 100),
  check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$')
);
alter table public.founder_messages enable row level security;
revoke all on public.founder_messages from public, anon, authenticated;
grant select, insert, update, delete on public.founder_messages to service_role;
create index founder_messages_enrollment_idx on public.founder_messages(enrollment_id);

-- Draft for local review and Supabase CLI migration generation; do not apply directly to production.
create table public.founder_messages (
  send_date date not null,
  scope_key text not null,
  enrollment_id uuid references public.enrollments(id) on delete cascade,
  note text,
  youtube_id text,
  video_path text,
  primary key (send_date, scope_key),
  check ((scope_key = 'all' and enrollment_id is null) or
         (enrollment_id is not null and scope_key = enrollment_id::text)),
  check (note is not null or youtube_id is not null or video_path is not null),
  check (youtube_id is null or video_path is null),
  check (video_path is null or video_path ~ '^[0-9a-f]{32}\.(mp4|mov|webm)
  check (note is null or char_length(note) between 1 and 100),
  check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$')
);
alter table public.founder_messages enable row level security;
revoke all on public.founder_messages from public, anon, authenticated;
grant select, insert, update, delete on public.founder_messages to service_role;
create index founder_messages_enrollment_idx on public.founder_messages(enrollment_id);
),
  check (note is null or char_length(note) between 1 and 100),
  check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$')
);
alter table public.founder_messages enable row level security;
revoke all on public.founder_messages from public, anon, authenticated;
grant select, insert, update, delete on public.founder_messages to service_role;
create index founder_messages_enrollment_idx on public.founder_messages(enrollment_id);

create table public.founder_video_access (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  video_path text not null check (video_path ~ '^[0-9a-f]{32}\.(mp4|mov|webm)$'),
  expires_at timestamptz not null
);
alter table public.founder_video_access enable row level security;
revoke all on public.founder_video_access from public,anon,authenticated;
grant select,insert,update,delete on public.founder_video_access to service_role;
create index founder_video_access_enrollment_idx on public.founder_video_access(enrollment_id);
-- Create private founder-videos bucket through Storage API/dashboard, max 50 MiB,
-- allowed MIME types video/mp4, video/quicktime, video/webm. No public policies.

create table public.founder_extra_consent (
  user_id uuid primary key references public.users(id) on delete cascade,
  consented_at timestamptz
);
create table public.founder_extra_sends (
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  send_date date not null,
  state text not null default 'reserved' check (state in ('reserved','sent','unknown')),
  primary key (enrollment_id,send_date)
);
alter table public.founder_extra_consent enable row level security;
alter table public.founder_extra_sends enable row level security;
revoke all on public.founder_extra_consent,public.founder_extra_sends from public,anon,authenticated;
grant select,insert,update,delete on public.founder_extra_consent,public.founder_extra_sends to service_role;

create table public.founder_video_verifications (
  nonce_hash text primary key,
  code text not null unique check (code ~ '^[A-F0-9]{12}$'),
  token_hash text not null references public.founder_video_access(token_hash) on delete cascade,
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  expires_at timestamptz not null,
  approved_at timestamptz
);
alter table public.founder_video_verifications enable row level security;
revoke all on public.founder_video_verifications from public,anon,authenticated;
grant select,insert,update,delete on public.founder_video_verifications to service_role;
create index founder_video_verifications_token_idx on public.founder_video_verifications(token_hash);

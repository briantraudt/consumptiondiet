-- Separate private session table: approval is tied to a browser nonce and the enrolled phone.
create table public.withings_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  oauth_state_hash text unique check (oauth_state_hash is null or oauth_state_hash ~ '^[0-9a-f]{64}$'),
  oauth_expires_at timestamptz
);
create index withings_sessions_expires_idx on public.withings_sessions(expires_at);
create index withings_sessions_user_idx on public.withings_sessions(user_id);

create table public.withings_connections (
  id uuid primary key,
  user_id uuid not null unique references public.users(id) on delete cascade,
  provider_user text not null unique check (provider_user ~ '^[0-9]{1,30}$'),
  token_ciphertext text not null,
  connected_at timestamptz not null default now(),
  last_sync_at timestamptz,
  webhook_ready boolean not null default false,
  sync_state text not null default 'pending' check (sync_state in ('pending','ok','error')),
  lease_id uuid,
  lease_until timestamptz,
  readings jsonb not null default '[]'::jsonb check (jsonb_typeof(readings) = 'array' and jsonb_array_length(readings) <= 200)
);
alter table public.withings_sessions enable row level security;
alter table public.withings_connections enable row level security;
revoke all on public.withings_sessions,public.withings_connections from public,anon,authenticated;
grant select,insert,update,delete on public.withings_sessions,public.withings_connections to service_role;

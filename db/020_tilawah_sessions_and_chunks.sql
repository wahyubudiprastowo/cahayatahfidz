create table if not exists tilawah_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  child_id uuid not null references children(id) on delete cascade,
  module text not null check (module in ('tilawah', 'hafalan')),
  surah_number integer not null check (surah_number between 1 and 114),
  start_ayah integer not null check (start_ayah >= 1),
  end_ayah integer check (end_ayah is null or end_ayah >= start_ayah),
  status text not null default 'active' check (status in ('active', 'completed', 'cancelled', 'expired')),
  source text not null default 'browser_recorder',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists tilawah_sessions_child_created_idx on tilawah_sessions (child_id, created_at desc);
create index if not exists tilawah_sessions_user_status_idx on tilawah_sessions (user_id, status, created_at desc);

create table if not exists tilawah_audio_chunks (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references tilawah_sessions(id) on delete cascade,
  chunk_index integer not null check (chunk_index >= 0),
  object_key text,
  mime_type text not null,
  byte_size bigint not null default 0 check (byte_size >= 0),
  storage_provider text not null default 'metadata_only',
  transcript text,
  confidence numeric check (confidence is null or (confidence >= 0 and confidence <= 1)),
  sequence_status text not null default 'pending',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (session_id, chunk_index)
);

create index if not exists tilawah_chunks_session_idx on tilawah_audio_chunks (session_id, chunk_index);

alter table recordings add column if not exists session_id uuid references tilawah_sessions(id) on delete set null;
alter table recordings add column if not exists module text check (module is null or module in ('tilawah', 'hafalan'));
alter table recordings add column if not exists surah_number integer;
alter table recordings add column if not exists ayah_number integer;
create index if not exists recordings_session_idx on recordings (session_id, created_at desc);

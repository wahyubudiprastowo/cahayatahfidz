-- Durable processing boundary for Tilawah chunks.
-- A chunk is uniquely identified by (session_id, chunk_index); the content
-- fingerprint prevents a client retry from replacing it with different audio.
alter table tilawah_audio_chunks
  add column if not exists processing_status text not null default 'observed';
alter table tilawah_audio_chunks
  add column if not exists content_sha256 text;
alter table tilawah_audio_chunks
  add column if not exists processing_attempts integer not null default 0;
alter table tilawah_audio_chunks
  add column if not exists processing_started_at timestamptz;
alter table tilawah_audio_chunks
  add column if not exists last_processing_error text;
alter table tilawah_audio_chunks
  add column if not exists updated_at timestamptz not null default now();

alter table tilawah_audio_chunks
  drop constraint if exists tilawah_audio_chunks_processing_status_check;
alter table tilawah_audio_chunks
  add constraint tilawah_audio_chunks_processing_status_check
  check (processing_status in ('uploaded', 'queued', 'processing', 'observed', 'reviewed', 'finalized', 'failed'));

create index if not exists tilawah_chunks_processing_idx
  on tilawah_audio_chunks (processing_status, processing_started_at, updated_at);

create table if not exists tilawah_audio_jobs (
  id uuid primary key default gen_random_uuid(),
  chunk_id uuid not null unique references tilawah_audio_chunks(id) on delete cascade,
  session_id uuid not null references tilawah_sessions(id) on delete cascade,
  status text not null default 'queued',
  attempts integer not null default 0 check (attempts >= 0),
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  completed_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tilawah_audio_jobs_status_check
    check (status in ('queued', 'processing', 'observed', 'failed'))
);

create index if not exists tilawah_audio_jobs_claim_idx
  on tilawah_audio_jobs (status, available_at, locked_at, created_at);

-- Existing chunks were already processed by the previous synchronous path.
update tilawah_audio_chunks
   set processing_status = case
     when state = 'finalized' then 'finalized'
     when state = 'rejected' then 'failed'
     else 'observed'
   end,
       updated_at = coalesce(updated_at, created_at)
 where processing_status = 'observed';

insert into tilawah_audio_jobs (chunk_id, session_id, status, attempts, completed_at)
select c.id, c.session_id, 'observed', greatest(c.processing_attempts, 1), c.updated_at
  from tilawah_audio_chunks c
 where not exists (select 1 from tilawah_audio_jobs j where j.chunk_id = c.id);

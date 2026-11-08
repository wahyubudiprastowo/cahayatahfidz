-- Tilawah Coach state boundary: machine observations are not final reviews.
alter table tilawah_sessions
  add column if not exists review_status text not null default 'observed';

alter table tilawah_sessions
  drop constraint if exists tilawah_sessions_review_status_check;
alter table tilawah_sessions
  add constraint tilawah_sessions_review_status_check
  check (review_status in ('observed', 'ready_for_review', 'finalized', 'rejected'));

alter table tilawah_audio_chunks
  add column if not exists state text not null default 'observed';
alter table tilawah_audio_chunks
  add column if not exists alignment_state jsonb not null default '{}'::jsonb;

alter table tilawah_audio_chunks
  drop constraint if exists tilawah_audio_chunks_state_check;
alter table tilawah_audio_chunks
  add constraint tilawah_audio_chunks_state_check
  check (state in ('observed', 'finalized', 'rejected'));

create index if not exists tilawah_sessions_review_status_idx
  on tilawah_sessions (user_id, review_status, updated_at desc);
create index if not exists tilawah_chunks_state_idx
  on tilawah_audio_chunks (session_id, state, chunk_index);

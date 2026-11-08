-- Audio retention is separate from human review: an unreviewed session must
-- never be marked as teacher-approved merely because its audio expired.
alter table tilawah_sessions
  add column if not exists audio_retention_state text not null default 'active';
alter table tilawah_sessions
  add column if not exists audio_retention_claimed_at timestamptz;
alter table tilawah_sessions
  add column if not exists audio_purged_at timestamptz;
alter table tilawah_sessions
  drop constraint if exists tilawah_sessions_audio_retention_state_check;
alter table tilawah_sessions
  add constraint tilawah_sessions_audio_retention_state_check
  check (audio_retention_state in ('active', 'deleting', 'purged'));
create index if not exists tilawah_sessions_audio_retention_idx
  on tilawah_sessions (audio_retention_state, created_at, human_reviewed_at)
  where audio_purged_at is null;

-- Standalone Hafalan recordings do not have a linked Tilawah session. They
-- receive the same bounded pending window without deleting verified grades.
alter table recordings
  add column if not exists audio_retention_state text not null default 'active';
alter table recordings
  add column if not exists audio_retention_claimed_at timestamptz;
alter table recordings
  add column if not exists audio_purged_at timestamptz;
alter table recordings
  add column if not exists evaluation_verified_at timestamptz;
alter table recordings
  drop constraint if exists recordings_audio_retention_state_check;
alter table recordings
  add constraint recordings_audio_retention_state_check
  check (audio_retention_state in ('active', 'deleting', 'purged'));
create index if not exists recordings_audio_retention_idx
  on recordings (audio_retention_state, created_at)
  where session_id is null and audio_purged_at is null;

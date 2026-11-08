-- P0 integrity boundary: distinguish client observations from server-verified
-- learning outcomes. Existing rows remain usable as observed history.
alter table learning_events add column if not exists source text not null default 'client';
alter table learning_events add column if not exists status text not null default 'observed';
alter table learning_events add column if not exists verified_at timestamptz;
alter table learning_events add column if not exists verified_by text;
alter table learning_events drop constraint if exists learning_events_status_check;
alter table learning_events add constraint learning_events_status_check
  check (status in ('observed', 'processing', 'verified', 'rejected'));

alter table recordings add column if not exists evaluation_status text not null default 'observed';
alter table recordings add column if not exists transcript text;
alter table recordings add column if not exists evaluation_metadata jsonb not null default '{}'::jsonb;
alter table recordings drop constraint if exists recordings_evaluation_status_check;
alter table recordings add constraint recordings_evaluation_status_check
  check (evaluation_status in ('observed', 'processing', 'verified', 'rejected'));

create index if not exists learning_events_verified_child_time_idx
  on learning_events (child_id, status, created_at desc);
create index if not exists recordings_evaluation_status_idx
  on recordings (child_id, evaluation_status, created_at desc);

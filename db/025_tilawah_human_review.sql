alter table tilawah_sessions
  add column if not exists human_review_status text not null default 'unreviewed';
alter table tilawah_sessions
  add column if not exists human_reviewer_user_id uuid references users(id) on delete set null;
alter table tilawah_sessions
  add column if not exists human_score integer;
alter table tilawah_sessions
  add column if not exists human_notes text;
alter table tilawah_sessions
  add column if not exists human_reviewed_at timestamptz;

alter table tilawah_sessions
  drop constraint if exists tilawah_sessions_human_review_status_check;
alter table tilawah_sessions
  add constraint tilawah_sessions_human_review_status_check
  check (human_review_status in ('unreviewed', 'approved', 'needs_revision'));
alter table tilawah_sessions
  drop constraint if exists tilawah_sessions_human_score_check;
alter table tilawah_sessions
  add constraint tilawah_sessions_human_score_check
  check (human_score is null or (human_score between 0 and 100));

create index if not exists tilawah_sessions_human_review_idx
  on tilawah_sessions (child_id, human_review_status, human_reviewed_at desc);

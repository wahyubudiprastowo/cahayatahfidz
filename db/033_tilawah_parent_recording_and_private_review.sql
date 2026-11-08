-- Recording is a parent-controlled feature. Existing children start disabled.
alter table children add column if not exists tilawah_recording_enabled boolean not null default false;

-- A Coach observation does not imply a teacher booking.
alter table tilawah_sessions add column if not exists review_mode text not null default 'family_observation';
alter table tilawah_sessions drop constraint if exists tilawah_sessions_review_mode_check;
alter table tilawah_sessions add constraint tilawah_sessions_review_mode_check
  check (review_mode in ('family_observation', 'private_coaching', 'legacy_review'));

update tilawah_sessions set review_mode = 'legacy_review'
 where human_review_status in ('approved', 'needs_revision');

-- Preserve completed human reviews, but stop presenting pending ordinary
-- recordings as teacher work. A private booking will require its own service.
update tilawah_sessions set review_status = 'observed'
 where human_review_status = 'unreviewed' and review_status = 'ready_for_review';

create index if not exists tilawah_private_review_queue_idx
  on tilawah_sessions (child_id, created_at desc)
  where review_mode = 'private_coaching' and review_status = 'ready_for_review';

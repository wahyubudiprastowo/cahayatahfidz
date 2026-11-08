-- Do not treat browser-submitted duel results as production-verified scores.
alter table duel_matches add column if not exists validation_status text not null default 'observed';
alter table duel_matches drop constraint if exists duel_matches_validation_status_check;
alter table duel_matches add constraint duel_matches_validation_status_check
  check (validation_status in ('observed', 'verified', 'rejected'));
create index if not exists duel_matches_validation_idx
  on duel_matches (child_id, validation_status, finished_at desc);

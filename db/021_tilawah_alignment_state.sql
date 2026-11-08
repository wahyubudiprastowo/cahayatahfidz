alter table tilawah_sessions add column if not exists last_global_word integer;
alter table tilawah_sessions add column if not exists last_observed_ayah integer;
alter table tilawah_sessions add column if not exists consecutive_low_confidence integer not null default 0;

alter table tilawah_audio_chunks add column if not exists matched_ayah integer;
alter table tilawah_audio_chunks add column if not exists global_start_word integer;
alter table tilawah_audio_chunks add column if not exists global_end_word integer;
alter table tilawah_audio_chunks add column if not exists alignment_confidence numeric;

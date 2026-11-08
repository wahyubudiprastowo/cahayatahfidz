-- Two recovered sessions had database keys for all live windows, but their
-- R2 uploads were interrupted before any object existed. Keep the attempt in
-- history while removing the false ready-for-review state.
update tilawah_sessions s
   set review_status = 'observed',
       metadata = s.metadata || jsonb_build_object('audioUnavailable', true),
       updated_at = now()
 where s.status = 'completed' and s.review_status = 'ready_for_review'
   and s.human_review_status = 'unreviewed'
   and s.metadata ? 'reviewRecovery'
   and s.created_at >= timestamptz '2026-10-25 23:30:00+00'
   and s.created_at < timestamptz '2026-10-25 23:55:00+00'
   and not exists (
     select 1 from tilawah_audio_chunks c where c.session_id = s.id
       and c.processing_status in ('observed', 'reviewed', 'finalized')
   );

update tilawah_audio_chunks c
   set object_key = null, storage_provider = 'metadata_only', byte_size = 0,
       processing_status = 'failed', processing_started_at = null,
       last_processing_error = 'audio_missing_in_r2', updated_at = now()
  from tilawah_sessions s
 where c.session_id = s.id and s.metadata->>'audioUnavailable' = 'true'
   and s.metadata ? 'reviewRecovery' and c.processing_status <> 'observed';

update tilawah_audio_jobs j
   set status = 'failed', attempts = greatest(attempts, 3), locked_at = null,
       last_error = 'audio_missing_in_r2', updated_at = now()
  from tilawah_sessions s
 where j.session_id = s.id and s.metadata->>'audioUnavailable' = 'true'
   and s.metadata ? 'reviewRecovery' and j.status <> 'observed';

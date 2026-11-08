-- Recover completed sessions whose audio reached R2 but finalization failed.
-- This only opens the human-review path; it never creates an AI score.
update tilawah_sessions s
   set review_status = 'ready_for_review',
       metadata = s.metadata || jsonb_build_object('reviewRecovery', jsonb_build_object(
         'reason', 'stored_audio_without_finalization', 'recoveredAt', now())),
       updated_at = now()
 where s.status = 'completed'
   and s.review_status = 'observed'
   and s.human_review_status = 'unreviewed'
   and s.audio_retention_state = 'active'
   and s.created_at >= now() - interval '7 days'
   and exists (
     select 1 from tilawah_audio_chunks c
      where c.session_id = s.id and c.object_key is not null
        and c.storage_provider = 'cloudflare_r2'
   );

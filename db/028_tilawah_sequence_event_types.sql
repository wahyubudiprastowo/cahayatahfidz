-- Keep the production constraint in sync with alignment events emitted by the
-- Coach worker. Existing databases already ran migration 019.
alter table tilawah_sequence_observations
  drop constraint if exists tilawah_sequence_observations_event_type_check;

alter table tilawah_sequence_observations
  add constraint tilawah_sequence_observations_event_type_check
  check (event_type in ('skip_ayah', 'wrong_ayah', 'word_mismatch', 'page_mismatch', 'backward_reading', 'low_confidence', 'out_of_order_word'));

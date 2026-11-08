-- Observation-only sequence events. No event automatically fails a recitation.
create table if not exists tilawah_sequence_observations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  child_id uuid not null references children(id) on delete cascade,
  surah_number integer not null check (surah_number between 1 and 114),
  page_number integer check (page_number between 1 and 604),
  expected_ayah integer check (expected_ayah >= 1),
  observed_ayah integer check (observed_ayah >= 1),
  event_type text not null check (event_type in ('skip_ayah', 'wrong_ayah', 'word_mismatch', 'page_mismatch', 'backward_reading', 'low_confidence', 'out_of_order_word')),
  confidence numeric(5,4) check (confidence is null or (confidence >= 0 and confidence <= 1)),
  skipped_ayah_count integer not null default 0 check (skipped_ayah_count >= 0),
  source text not null default 'observation',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists tilawah_sequence_child_time_idx on tilawah_sequence_observations (child_id, created_at desc);
create index if not exists tilawah_sequence_type_time_idx on tilawah_sequence_observations (event_type, created_at desc);


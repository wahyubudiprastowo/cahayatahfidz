create table if not exists tilawah_voice_profiles (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null unique references children(id) on delete cascade,
  status text not null default 'collecting' check (status in ('collecting', 'active')),
  sample_count integer not null default 0 check (sample_count >= 0),
  confidence_bias numeric not null default 0 check (confidence_bias between -0.08 and 0.08),
  avg_signal_level numeric,
  avg_silence_ratio numeric,
  avg_clipping_ratio numeric,
  calibration_version integer not null default 1,
  last_reviewed_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists tilawah_voice_profiles_status_idx
  on tilawah_voice_profiles (status, updated_at desc);

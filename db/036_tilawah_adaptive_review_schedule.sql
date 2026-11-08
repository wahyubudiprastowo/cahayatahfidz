create table if not exists tilawah_adaptive_review_schedule (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references children(id) on delete cascade,
  surah_number integer not null check (surah_number between 1 and 114),
  ayah_number integer not null check (ayah_number >= 1),
  priority text not null default 'normal' check (priority in ('critical','high','normal','maintenance')),
  issue_count integer not null default 0 check (issue_count >= 0),
  confidence numeric check (confidence is null or (confidence >= 0 and confidence <= 1)),
  interval_days integer not null default 4 check (interval_days between 1 and 90),
  due_at timestamptz not null,
  last_observed_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  review_status text not null default 'observed' check (review_status in ('observed','approved','needs_revision')),
  repetition_count integer not null default 1 check (repetition_count >= 1),
  source_session_id uuid references tilawah_sessions(id) on delete set null,
  reason text not null,
  metadata jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (child_id, surah_number, ayah_number)
);

create index if not exists tilawah_review_schedule_due_idx
  on tilawah_adaptive_review_schedule (child_id, due_at asc);


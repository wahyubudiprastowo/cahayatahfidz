-- Server-authoritative calendar state, scoped to the owning account and child.
-- The document is intentionally JSONB because the calendar contains several
-- versioned product concepts (adab, targets, goals and exams) that evolve
-- independently. The row/version boundary gives us one atomic sync point.
create table if not exists calendar_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  child_id uuid not null references children(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_states_state_object check (jsonb_typeof(state) = 'object'),
  constraint calendar_states_child_unique unique (child_id)
);

create index if not exists calendar_states_user_updated_idx
  on calendar_states (user_id, updated_at desc);

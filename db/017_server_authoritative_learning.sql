-- Server-authoritative learning state.
-- Client events may request a reward, but balances and daily limits are decided
-- by the Worker and recorded immutably here.
create table if not exists reward_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  child_id uuid not null references children(id) on delete cascade,
  event_type text not null,
  reference_type text,
  reference_id text,
  xp_delta integer not null default 0 check (xp_delta >= 0),
  stars_delta integer not null default 0 check (stars_delta >= 0),
  description text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists reward_ledger_reference_idx
  on reward_ledger (child_id, reference_type, reference_id)
  where reference_type is not null and reference_id is not null;
create index if not exists reward_ledger_child_time_idx
  on reward_ledger (child_id, created_at desc);
create index if not exists reward_ledger_event_time_idx
  on reward_ledger (event_type, created_at desc);

create table if not exists mastery_states (
  child_id uuid not null references children(id) on delete cascade,
  node_id text not null,
  state jsonb not null default '{}'::jsonb,
  version bigint not null default 1,
  updated_at timestamptz not null default now(),
  primary key (child_id, node_id),
  constraint mastery_states_state_object check (jsonb_typeof(state) = 'object')
);

create index if not exists mastery_states_child_updated_idx
  on mastery_states (child_id, updated_at desc);

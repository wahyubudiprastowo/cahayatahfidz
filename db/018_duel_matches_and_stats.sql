-- Server audit trail for duel matches and aggregateable game statistics.
-- A client may submit a result, but the API clamps values, verifies child
-- ownership, and makes the submission idempotent. Full answer validation is
-- added when the production match transport is server-owned.
create table if not exists duel_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  child_id uuid not null references children(id) on delete cascade,
  opponent_child_id uuid references children(id) on delete set null,
  opponent_name text,
  room_code text,
  category text not null default 'mix',
  outcome text not null check (outcome in ('win', 'loss', 'draw', 'abandoned')),
  self_score integer not null default 0 check (self_score >= 0 and self_score <= 10000),
  opponent_score integer not null default 0 check (opponent_score >= 0 and opponent_score <= 10000),
  points_awarded integer not null default 0 check (points_awarded >= 0 and points_awarded <= 100),
  source text not null default 'websocket',
  client_event_key text,
  metadata jsonb not null default '{}'::jsonb,
  started_at timestamptz,
  finished_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, client_event_key)
);

create index if not exists duel_matches_child_time_idx on duel_matches (child_id, finished_at desc);
create index if not exists duel_matches_category_time_idx on duel_matches (category, finished_at desc);
create index if not exists duel_matches_outcome_idx on duel_matches (outcome, finished_at desc);


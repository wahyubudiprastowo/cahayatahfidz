create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id, updated_at desc);

alter table recordings add column if not exists storage_provider text not null default 'metadata_only';
alter table recordings add column if not exists duration_seconds numeric;
alter table recordings add column if not exists score numeric;

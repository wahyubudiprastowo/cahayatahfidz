-- Safe payment administration: preserve records by archiving instead of hard delete.
alter table payments add column if not exists receipt_reviewed_at timestamptz;
alter table payments add column if not exists receipt_reviewed_by uuid references users(id) on delete set null;
alter table payments add column if not exists archived_at timestamptz;

create index if not exists payments_active_created_idx on payments (created_at desc) where archived_at is null;

create table if not exists promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  kind text not null default 'trial' check (kind in ('trial', 'pro')),
  duration_days integer not null check (duration_days between 1 and 3650),
  max_redemptions integer not null default 1 check (max_redemptions between 1 and 100000),
  redeemed_count integer not null default 0 check (redeemed_count >= 0),
  active boolean not null default true,
  expires_at timestamptz,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists promo_code_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_code_id uuid not null references promo_codes(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  unique (promo_code_id, user_id)
);

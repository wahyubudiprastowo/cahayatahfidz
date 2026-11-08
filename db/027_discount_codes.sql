-- Server-authoritative discount codes. Base plan prices remain in the shared catalog.
create table if not exists discount_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  plan_key text,
  discount_percent integer not null check (discount_percent between 1 and 90),
  max_redemptions integer not null default 1 check (max_redemptions between 1 and 100000),
  redeemed_count integer not null default 0 check (redeemed_count >= 0),
  reserved_count integer not null default 0 check (reserved_count >= 0),
  active boolean not null default true,
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (plan_key is null or plan_key in ('1_month', '3_months', '1_year', 'lifetime'))
);

create table if not exists discount_code_redemptions (
  id uuid primary key default gen_random_uuid(),
  discount_code_id uuid not null references discount_codes(id) on delete cascade,
  payment_id uuid not null references payments(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  status text not null default 'reserved' check (status in ('reserved', 'settled', 'released')),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique (payment_id)
);

alter table payments add column if not exists base_amount_minor integer;
alter table payments add column if not exists discount_code text;
alter table payments add column if not exists discount_percent integer;
alter table payments add column if not exists discount_amount_minor integer;

create index if not exists discount_codes_active_idx
  on discount_codes (active, starts_at, expires_at, plan_key);
create index if not exists discount_redemptions_code_status_idx
  on discount_code_redemptions (discount_code_id, status);
create index if not exists payments_discount_code_idx
  on payments (discount_code) where discount_code is not null;

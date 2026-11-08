-- Cahaya Tahfiz initial production schema.
-- Run this migration against Neon. It intentionally contains no demo users,
-- passwords, payment records, or admin credentials.

create extension if not exists pgcrypto;

create type account_tier as enum ('guest', 'free', 'pro');
create type user_role as enum ('user', 'affiliate', 'guru', 'finance', 'admin', 'super_admin');
create type subscription_status as enum ('trialing', 'active', 'past_due', 'expired', 'cancelled');
create type payment_status as enum ('pending', 'paid', 'failed', 'expired', 'refunded');
create type affiliate_lead_status as enum ('clicked', 'registered_free', 'checkout_started', 'payment_pending', 'pro_active', 'expired', 'cancelled');

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text not null unique,
  email text,
  display_name text,
  phone text,
  role user_role not null default 'user',
  tier account_tier not null default 'free',
  is_suspended boolean not null default false,
  suspended_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create index if not exists users_email_idx on users (lower(email));
create index if not exists users_tier_idx on users (tier);

create table if not exists children (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  name text not null,
  birth_year integer,
  learning_level text not null default 'pemula',
  total_stars integer not null default 0,
  total_xp integer not null default 0,
  streak_days integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists children_user_idx on children (user_id);

create table if not exists learning_progress (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references children(id) on delete cascade,
  feature_key text not null,
  resource_key text not null,
  progress jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (child_id, feature_key, resource_key)
);

create index if not exists learning_progress_child_idx on learning_progress (child_id);

create table if not exists subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  provider text not null,
  provider_customer_id text,
  provider_subscription_id text unique,
  plan_key text not null,
  status subscription_status not null default 'trialing',
  starts_at timestamptz,
  ends_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists subscriptions_user_status_idx on subscriptions (user_id, status);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id),
  subscription_id uuid references subscriptions(id),
  provider text not null,
  provider_payment_id text unique,
  invoice_number text not null unique,
  plan_key text not null,
  amount_minor bigint not null check (amount_minor >= 0),
  currency char(3) not null default 'IDR',
  status payment_status not null default 'pending',
  referral_code text,
  paid_at timestamptz,
  raw_event jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payments_user_idx on payments (user_id, created_at desc);
create index if not exists payments_referral_idx on payments (referral_code);

create table if not exists affiliate_partners (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references users(id) on delete cascade,
  code text not null unique,
  commission_percent numeric(5,2) not null default 10 check (commission_percent >= 0 and commission_percent <= 100),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists affiliate_clicks (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references affiliate_partners(id),
  visitor_id text not null,
  landing_path text,
  created_at timestamptz not null default now()
);

create index if not exists affiliate_clicks_code_time_idx on affiliate_clicks (affiliate_id, created_at desc);

create table if not exists affiliate_leads (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references affiliate_partners(id),
  user_id uuid references users(id) on delete set null,
  referral_code text not null,
  status affiliate_lead_status not null default 'clicked',
  first_clicked_at timestamptz not null default now(),
  registered_at timestamptz,
  converted_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists affiliate_leads_affiliate_status_idx on affiliate_leads (affiliate_id, status);
create unique index if not exists affiliate_leads_user_affiliate_idx
  on affiliate_leads (affiliate_id, user_id)
  where user_id is not null;

create table if not exists affiliate_commissions (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references affiliate_partners(id),
  payment_id uuid not null unique references payments(id),
  amount_minor bigint not null check (amount_minor >= 0),
  commission_percent numeric(5,2) not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'paid', 'void')),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists recordings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  child_id uuid references children(id) on delete cascade,
  object_key text not null unique,
  mime_type text not null,
  byte_size bigint not null check (byte_size >= 0),
  created_at timestamptz not null default now()
);

create table if not exists admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references users(id),
  action text not null,
  target_user_id uuid references users(id),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_logs_created_idx on admin_audit_logs (created_at desc);

create table if not exists clerk_webhook_events (
  event_id text primary key,
  event_type text not null,
  received_at timestamptz not null default now()
);

-- Server-side affiliate accounting and explicit payment transaction fees.
alter table payments add column if not exists transaction_fee_minor bigint not null default 0 check (transaction_fee_minor >= 0);
alter table payments add column if not exists affiliate_commission_minor bigint not null default 0 check (affiliate_commission_minor >= 0);

create table if not exists affiliate_payouts (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references affiliate_partners(id),
  amount_minor bigint not null check (amount_minor >= 20000),
  bank_name text not null,
  account_number text not null,
  account_holder text not null,
  status text not null default 'requested' check (status in ('requested', 'approved', 'paid', 'rejected', 'cancelled')),
  payout_reference text,
  admin_notes text,
  requested_at timestamptz not null default now(),
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists affiliate_payouts_affiliate_status_idx on affiliate_payouts (affiliate_id, status, created_at desc);

alter table affiliate_commissions add column if not exists payout_id uuid references affiliate_payouts(id);
create index if not exists affiliate_commissions_payout_idx on affiliate_commissions (payout_id, status);

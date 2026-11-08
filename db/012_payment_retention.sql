-- Retention policy for archived payment rows.
-- Payment rows linked to affiliate commissions are intentionally retained so
-- commission and payout reconciliation never loses its source transaction.
create table if not exists payment_retention_log (
  id uuid primary key default gen_random_uuid(),
  original_payment_id uuid not null unique,
  invoice_number text not null,
  user_id uuid,
  amount_minor bigint not null,
  status text not null,
  archived_at timestamptz not null,
  deleted_at timestamptz not null default now()
);

create index if not exists payment_retention_log_deleted_idx
  on payment_retention_log (deleted_at desc);

create index if not exists payments_archived_retention_idx
  on payments (archived_at)
  where archived_at is not null;

-- Preserve the selected Midtrans channel so a pending checkout can be resumed
-- instead of creating duplicate invoices during retries.
alter table payments add column if not exists payment_method text;
create index if not exists payments_pending_dedupe_idx
  on payments (user_id, plan_key, payment_method, created_at desc)
  where status = 'pending' and archived_at is null;

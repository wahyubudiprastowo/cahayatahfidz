-- Idempotency ledger for transactional emails sent by the Worker.
-- Keeps welcome/payment emails from being sent repeatedly on token refreshes.
create table if not exists transactional_email_log (
  user_id uuid not null references users(id) on delete cascade,
  email_type text not null,
  recipient text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, email_type)
);

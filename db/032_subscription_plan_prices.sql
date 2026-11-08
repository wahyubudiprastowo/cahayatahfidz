-- Public price labels and payable amounts share one server-owned source.
-- Existing payments retain their recorded amount_minor.
create table if not exists subscription_plan_prices (
  plan_key text primary key check (plan_key in ('1_month', '3_months', '1_year', 'lifetime')),
  price_idr integer not null check (price_idr between 1000 and 100000000),
  original_price_idr integer check (original_price_idr is null or original_price_idr > price_idr),
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);

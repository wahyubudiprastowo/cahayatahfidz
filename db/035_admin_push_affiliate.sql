alter table affiliate_partners add column if not exists custom_slug text;
alter table affiliate_partners add column if not exists link_prefix text not null default 'reff';
create unique index if not exists affiliate_partners_custom_slug_unique on affiliate_partners (lower(custom_slug)) where custom_slug is not null;
alter table affiliate_partners add constraint affiliate_custom_slug_format check (custom_slug is null or custom_slug ~ '^[a-z0-9][a-z0-9_-]{2,24}$');
alter table affiliate_partners add constraint affiliate_link_prefix_valid check (link_prefix in ('reff', 'aff', 'ref'));

create table if not exists push_delivery_jobs (
  id uuid primary key default gen_random_uuid(),
  broadcast_id uuid not null references admin_broadcasts(id) on delete cascade,
  subscription_id uuid not null references push_subscriptions(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','processing','delivered','failed')),
  attempts int not null default 0,
  available_at timestamptz not null default now(),
  claimed_at timestamptz,
  delivered_at timestamptz,
  response_status int,
  last_error text,
  created_at timestamptz not null default now(),
  unique (broadcast_id, subscription_id)
);
create index if not exists push_delivery_jobs_ready_idx on push_delivery_jobs (available_at, created_at) where status in ('queued','processing');

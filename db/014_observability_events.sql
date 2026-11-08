create table if not exists user_login_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  session_id text,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists user_login_events_user_time_idx on user_login_events (user_id, created_at desc);

create table if not exists learning_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  child_id uuid references children(id) on delete cascade,
  event_type text not null,
  feature_key text,
  resource_key text,
  value_numeric numeric,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table learning_events add column if not exists event_key text;
create index if not exists learning_events_time_type_idx on learning_events (created_at desc, event_type);
create index if not exists learning_events_child_time_idx on learning_events (child_id, created_at desc);
create unique index if not exists learning_events_event_key_idx on learning_events (user_id, event_key) where event_key is not null;

alter table payments add column if not exists rrn text;
alter table payments add column if not exists receipt_hash text;
alter table payments add column if not exists receipt_url text;
create index if not exists payments_rrn_idx on payments (lower(rrn)) where rrn is not null;
create index if not exists payments_receipt_hash_idx on payments (receipt_hash) where receipt_hash is not null;

create table if not exists app_settings (
  setting_key text primary key,
  setting_value jsonb not null default '{}'::jsonb,
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists daily_encouragements (
  id uuid primary key default gen_random_uuid(),
  quote_key text not null unique,
  source text,
  arabic_text text,
  translation_indo text not null,
  encouragement_message text not null,
  category text not null,
  recommended_time text not null,
  tag_label text not null,
  active boolean not null default true,
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);

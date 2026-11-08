create table if not exists admin_alert_states (
  alert_id text primary key,
  is_dismissed boolean not null default false,
  is_resolved boolean not null default false,
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create index if not exists admin_alert_states_updated_idx on admin_alert_states (updated_at desc);

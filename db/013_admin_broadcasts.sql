-- Production-backed announcements. Read counters are intentionally omitted
-- until a per-user delivery/read model is added.
create table if not exists admin_broadcasts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null,
  audience text not null default 'all',
  content text not null,
  badge text,
  priority text not null default 'normal',
  media_type text not null default 'none',
  media_url text,
  media_caption text,
  action_label text,
  action_target text,
  is_push_notification boolean not null default false,
  status text not null default 'published',
  author_admin text not null,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index if not exists admin_broadcasts_active_idx
  on admin_broadcasts (status, created_at desc);

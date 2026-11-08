-- Teacher access is assignment-scoped: a guru can review only children assigned
-- to that account. Admin/finance permissions remain separate.
alter type user_role add value if not exists 'guru';

create table if not exists teacher_child_assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_user_id uuid not null references users(id) on delete cascade,
  child_id uuid not null references children(id) on delete cascade,
  assigned_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (teacher_user_id, child_id)
);

create index if not exists teacher_assignments_teacher_idx on teacher_child_assignments (teacher_user_id, created_at desc);
create index if not exists teacher_assignments_child_idx on teacher_child_assignments (child_id);

create table if not exists teacher_reviews (
  id uuid primary key default gen_random_uuid(),
  teacher_user_id uuid not null references users(id) on delete restrict,
  child_id uuid not null references children(id) on delete cascade,
  feature_key text not null,
  resource_key text not null,
  score integer check (score between 0 and 100),
  grade text,
  notes text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists teacher_reviews_child_idx on teacher_reviews (child_id, created_at desc);
create index if not exists teacher_reviews_teacher_idx on teacher_reviews (teacher_user_id, created_at desc);

alter table payments add column if not exists child_id uuid references children(id) on delete set null;
create index if not exists payments_child_idx on payments (child_id, created_at desc);

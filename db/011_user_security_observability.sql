alter table users add column if not exists last_seen_ip text;
create index if not exists users_last_seen_ip_idx on users (last_seen_ip, last_seen_at desc);

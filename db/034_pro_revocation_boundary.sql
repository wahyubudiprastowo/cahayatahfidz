-- A late/replayed payment webhook from an older invoice cannot restore PRO
-- after an administrator has explicitly revoked that entitlement.
alter table users add column if not exists pro_revoked_at timestamptz;

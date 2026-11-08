-- Promote the sole existing, active admin only when no super admin exists.
-- The CLI-confirmed Clerk owner is the sole admin in the current production data.
with candidate as (
  select id from users
  where role = 'admin' and is_suspended = false
    and (select count(*) from users where role = 'admin' and is_suspended = false) = 1
    and not exists (select 1 from users where role = 'super_admin')
), promoted as (
  update users set role = 'super_admin', updated_at = now()
  where id = (select id from candidate)
  returning id
)
insert into admin_audit_logs (actor_user_id, action, target_user_id, metadata)
select id, 'bootstrap_sole_super_admin', id, '{"source":"schema_migration","guard":"sole_active_admin"}'::jsonb
from promoted;

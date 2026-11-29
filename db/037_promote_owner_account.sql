-- Promote the verified Cahaya Tahfidz owner account.
-- Idempotent: safe to run again after Neon quota/service recovery.
with promoted as (
  update users
     set role = 'super_admin',
         tier = 'pro',
         updated_at = now()
   where lower(email) = lower('wahyubudiprastowo@gmail.com')
     and is_suspended = false
   returning id
)
insert into admin_audit_logs (actor_user_id, action, target_user_id, metadata)
select id,
       'promote_owner_account',
       id,
       '{"source":"037_promote_owner_account.sql","role":"super_admin","tier":"pro"}'::jsonb
  from promoted;

-- Restore the previously delegated admin account without ever demoting it.
with restored as (
  update users
     set role = case when role = 'super_admin' then role else 'admin' end,
         updated_at = now()
   where lower(email) = lower('brightacademyindonesia@gmail.com')
     and is_suspended = false
   returning id
)
insert into admin_audit_logs (actor_user_id, action, target_user_id, metadata)
select id,
       'restore_brightacademy_admin_account',
       id,
       '{"source":"037_promote_owner_account.sql","role":"admin"}'::jsonb
  from restored;

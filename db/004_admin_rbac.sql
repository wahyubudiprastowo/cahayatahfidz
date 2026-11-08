-- Explicit finance role for payment/subscription operations.
-- Existing installations already have user_role, so add the value safely.
alter type user_role add value if not exists 'finance';

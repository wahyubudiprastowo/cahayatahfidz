-- Track provider submission separately from the business payout status.
-- `approved` means the payout was accepted for processing by the application;
-- it must never be presented as money already received by the affiliate.
alter table affiliate_payouts
  add column if not exists provider_status text not null default 'not_sent';

alter table affiliate_payouts
  drop constraint if exists affiliate_payouts_provider_status_check;

alter table affiliate_payouts
  add constraint affiliate_payouts_provider_status_check
  check (provider_status in ('not_sent', 'submitted', 'pending', 'paid', 'failed', 'manual_paid'));

create index if not exists affiliate_payouts_provider_status_idx
  on affiliate_payouts (provider_status, requested_at desc);

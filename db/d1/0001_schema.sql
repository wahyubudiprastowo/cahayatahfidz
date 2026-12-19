-- Cahaya Tahfidz Cloudflare D1 (SQLite) unified schema
-- Consolidated from db/001_*.sql through db/037_*.sql

create table if not exists users (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  clerk_user_id text not null unique,
  email text,
  display_name text,
  phone text,
  role text not null default 'user' check (role in ('user', 'affiliate', 'guru', 'finance', 'admin', 'super_admin')),
  tier text not null default 'free' check (tier in ('guest', 'free', 'pro')),
  is_suspended integer not null default 0,
  suspended_reason text,
  last_seen_ip text,
  pro_revoked_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at text
);

create index if not exists users_email_idx on users (lower(email));
create index if not exists users_tier_idx on users (tier);
create index if not exists users_last_seen_ip_idx on users (last_seen_ip, last_seen_at desc);

create table if not exists children (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references users(id) on delete cascade,
  name text not null,
  birth_year integer,
  learning_level text not null default 'pemula',
  total_stars integer not null default 0,
  total_xp integer not null default 0,
  streak_days integer not null default 0,
  tilawah_recording_enabled integer not null default 0,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists children_user_idx on children (user_id);

create table if not exists learning_progress (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  child_id text not null references children(id) on delete cascade,
  feature_key text not null,
  resource_key text not null,
  progress text not null default '{}',
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (child_id, feature_key, resource_key)
);

create index if not exists learning_progress_child_idx on learning_progress (child_id);

create table if not exists subscriptions (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references users(id) on delete cascade,
  provider text not null,
  provider_customer_id text,
  provider_subscription_id text unique,
  plan_key text not null,
  status text not null default 'trialing' check (status in ('trialing', 'active', 'past_due', 'expired', 'cancelled')),
  starts_at text,
  ends_at text,
  cancelled_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists subscriptions_user_status_idx on subscriptions (user_id, status);

create table if not exists payments (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references users(id),
  subscription_id text references subscriptions(id),
  child_id text references children(id) on delete set null,
  provider text not null,
  provider_payment_id text unique,
  invoice_number text not null unique,
  plan_key text not null,
  amount_minor integer not null check (amount_minor >= 0),
  transaction_fee_minor integer not null default 0 check (transaction_fee_minor >= 0),
  affiliate_commission_minor integer not null default 0 check (affiliate_commission_minor >= 0),
  currency text not null default 'IDR',
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'expired', 'refunded')),
  referral_code text,
  payment_method text,
  rrn text,
  receipt_hash text,
  receipt_url text,
  base_amount_minor integer,
  discount_code text,
  discount_percent integer,
  discount_amount_minor integer,
  paid_at text,
  receipt_reviewed_at text,
  receipt_reviewed_by text references users(id) on delete set null,
  archived_at text,
  raw_event text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists payments_user_idx on payments (user_id, created_at desc);
create index if not exists payments_referral_idx on payments (referral_code);
create index if not exists payments_active_created_idx on payments (created_at desc) where archived_at is null;
create index if not exists payments_child_idx on payments (child_id, created_at desc);
create index if not exists payments_pending_dedupe_idx on payments (user_id, plan_key, payment_method, created_at desc) where status = 'pending' and archived_at is null;
create index if not exists payments_archived_retention_idx on payments (archived_at) where archived_at is not null;
create index if not exists payments_rrn_idx on payments (lower(rrn)) where rrn is not null;
create index if not exists payments_receipt_hash_idx on payments (receipt_hash) where receipt_hash is not null;
create index if not exists payments_discount_code_idx on payments (discount_code) where discount_code is not null;

create table if not exists affiliate_partners (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null unique references users(id) on delete cascade,
  code text not null unique,
  custom_slug text,
  link_prefix text not null default 'reff' check (link_prefix in ('reff', 'aff', 'ref')),
  commission_percent real not null default 10 check (commission_percent >= 0 and commission_percent <= 100),
  enabled integer not null default 1,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create unique index if not exists affiliate_partners_custom_slug_unique on affiliate_partners (lower(custom_slug)) where custom_slug is not null;

create table if not exists affiliate_clicks (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  affiliate_id text not null references affiliate_partners(id),
  visitor_id text not null,
  landing_path text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists affiliate_clicks_code_time_idx on affiliate_clicks (affiliate_id, created_at desc);

create table if not exists affiliate_leads (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  affiliate_id text not null references affiliate_partners(id),
  user_id text references users(id) on delete set null,
  referral_code text not null,
  status text not null default 'clicked' check (status in ('clicked', 'registered_free', 'checkout_started', 'payment_pending', 'pro_active', 'expired', 'cancelled')),
  first_clicked_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  registered_at text,
  converted_at text,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists affiliate_leads_affiliate_status_idx on affiliate_leads (affiliate_id, status);
create unique index if not exists affiliate_leads_user_affiliate_idx on affiliate_leads (affiliate_id, user_id) where user_id is not null;

create table if not exists affiliate_payouts (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  affiliate_id text not null references affiliate_partners(id),
  amount_minor integer not null check (amount_minor >= 20000),
  bank_name text not null,
  account_number text not null,
  account_holder text not null,
  status text not null default 'requested' check (status in ('requested', 'approved', 'paid', 'rejected', 'cancelled')),
  provider_status text not null default 'not_sent' check (provider_status in ('not_sent', 'submitted', 'pending', 'paid', 'failed', 'manual_paid')),
  payout_reference text,
  admin_notes text,
  requested_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  processed_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists affiliate_payouts_affiliate_status_idx on affiliate_payouts (affiliate_id, status, created_at desc);
create index if not exists affiliate_payouts_provider_status_idx on affiliate_payouts (provider_status, requested_at desc);

create table if not exists affiliate_commissions (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  affiliate_id text not null references affiliate_partners(id),
  payment_id text not null unique references payments(id),
  payout_id text references affiliate_payouts(id),
  amount_minor integer not null check (amount_minor >= 0),
  commission_percent real not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'paid', 'void')),
  paid_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists affiliate_commissions_payout_idx on affiliate_commissions (payout_id, status);

create table if not exists tilawah_sessions (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references users(id) on delete cascade,
  child_id text not null references children(id) on delete cascade,
  module text not null check (module in ('tilawah', 'hafalan')),
  surah_number integer not null check (surah_number between 1 and 114),
  start_ayah integer not null check (start_ayah >= 1),
  end_ayah integer check (end_ayah is null or end_ayah >= start_ayah),
  status text not null default 'active' check (status in ('active', 'completed', 'cancelled', 'expired')),
  review_status text not null default 'observed' check (review_status in ('observed', 'ready_for_review', 'finalized', 'rejected')),
  review_mode text not null default 'family_observation' check (review_mode in ('family_observation', 'private_coaching', 'legacy_review')),
  human_review_status text not null default 'unreviewed' check (human_review_status in ('unreviewed', 'approved', 'needs_revision')),
  human_reviewer_user_id text references users(id) on delete set null,
  human_score integer check (human_score is null or (human_score between 0 and 100)),
  human_notes text,
  human_reviewed_at text,
  audio_retention_state text not null default 'active' check (audio_retention_state in ('active', 'deleting', 'purged')),
  audio_retention_claimed_at text,
  audio_purged_at text,
  last_global_word integer,
  last_observed_ayah integer,
  consecutive_low_confidence integer not null default 0,
  source text not null default 'browser_recorder',
  metadata text not null default '{}',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  completed_at text
);

create index if not exists tilawah_sessions_child_created_idx on tilawah_sessions (child_id, created_at desc);
create index if not exists tilawah_sessions_user_status_idx on tilawah_sessions (user_id, status, created_at desc);
create index if not exists tilawah_sessions_review_status_idx on tilawah_sessions (user_id, review_status, updated_at desc);
create index if not exists tilawah_sessions_human_review_idx on tilawah_sessions (child_id, human_review_status, human_reviewed_at desc);
create index if not exists tilawah_sessions_audio_retention_idx on tilawah_sessions (audio_retention_state, created_at, human_reviewed_at) where audio_purged_at is null;
create index if not exists tilawah_private_review_queue_idx on tilawah_sessions (child_id, created_at desc) where review_mode = 'private_coaching' and review_status = 'ready_for_review';

create table if not exists tilawah_audio_chunks (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  session_id text not null references tilawah_sessions(id) on delete cascade,
  chunk_index integer not null check (chunk_index >= 0),
  object_key text,
  mime_type text not null,
  byte_size integer not null default 0 check (byte_size >= 0),
  storage_provider text not null default 'metadata_only',
  transcript text,
  confidence real check (confidence is null or (confidence >= 0 and confidence <= 1)),
  sequence_status text not null default 'pending',
  state text not null default 'observed' check (state in ('observed', 'finalized', 'rejected')),
  alignment_state text not null default '{}',
  matched_ayah integer,
  global_start_word integer,
  global_end_word integer,
  alignment_confidence real,
  processing_status text not null default 'observed' check (processing_status in ('uploaded', 'queued', 'processing', 'observed', 'reviewed', 'finalized', 'failed')),
  content_sha256 text,
  processing_attempts integer not null default 0,
  processing_started_at text,
  last_processing_error text,
  metadata text not null default '{}',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (session_id, chunk_index)
);

create index if not exists tilawah_chunks_session_idx on tilawah_audio_chunks (session_id, chunk_index);
create index if not exists tilawah_chunks_state_idx on tilawah_audio_chunks (session_id, state, chunk_index);
create index if not exists tilawah_chunks_processing_idx on tilawah_audio_chunks (processing_status, processing_started_at, updated_at);

create table if not exists tilawah_audio_jobs (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  chunk_id text not null unique references tilawah_audio_chunks(id) on delete cascade,
  session_id text not null references tilawah_sessions(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'processing', 'observed', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  available_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  locked_at text,
  completed_at text,
  last_error text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists tilawah_audio_jobs_claim_idx on tilawah_audio_jobs (status, available_at, locked_at, created_at);

create table if not exists recordings (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references users(id) on delete cascade,
  child_id text references children(id) on delete cascade,
  session_id text references tilawah_sessions(id) on delete set null,
  object_key text not null unique,
  mime_type text not null,
  byte_size integer not null check (byte_size >= 0),
  storage_provider text not null default 'metadata_only',
  duration_seconds real,
  score real,
  module text check (module is null or module in ('tilawah', 'hafalan')),
  surah_number integer,
  ayah_number integer,
  evaluation_status text not null default 'observed' check (evaluation_status in ('observed', 'processing', 'verified', 'rejected')),
  transcript text,
  evaluation_metadata text not null default '{}',
  audio_retention_state text not null default 'active' check (audio_retention_state in ('active', 'deleting', 'purged')),
  audio_retention_claimed_at text,
  audio_purged_at text,
  evaluation_verified_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists recordings_session_idx on recordings (session_id, created_at desc);
create index if not exists recordings_evaluation_status_idx on recordings (child_id, evaluation_status, created_at desc);
create index if not exists recordings_audio_retention_idx on recordings (audio_retention_state, created_at) where session_id is null and audio_purged_at is null;

create table if not exists admin_audit_logs (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  actor_user_id text references users(id),
  action text not null,
  target_user_id text references users(id),
  metadata text not null default '{}',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists admin_audit_logs_created_idx on admin_audit_logs (created_at desc);

create table if not exists clerk_webhook_events (
  event_id text primary key,
  event_type text not null,
  received_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table if not exists transactional_email_log (
  user_id text not null references users(id) on delete cascade,
  email_type text not null,
  recipient text,
  sent_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (user_id, email_type)
);

create table if not exists teacher_child_assignments (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  teacher_user_id text not null references users(id) on delete cascade,
  child_id text not null references children(id) on delete cascade,
  assigned_by text references users(id) on delete set null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (teacher_user_id, child_id)
);

create index if not exists teacher_assignments_teacher_idx on teacher_child_assignments (teacher_user_id, created_at desc);
create index if not exists teacher_assignments_child_idx on teacher_child_assignments (child_id);

create table if not exists teacher_reviews (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  teacher_user_id text not null references users(id) on delete restrict,
  child_id text not null references children(id) on delete cascade,
  feature_key text not null,
  resource_key text not null,
  score integer check (score between 0 and 100),
  grade text,
  notes text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists teacher_reviews_child_idx on teacher_reviews (child_id, created_at desc);
create index if not exists teacher_reviews_teacher_idx on teacher_reviews (teacher_user_id, created_at desc);

create table if not exists promo_codes (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  code text not null unique,
  kind text not null default 'trial' check (kind in ('trial', 'pro')),
  duration_days integer not null check (duration_days between 1 and 3650),
  max_redemptions integer not null default 1 check (max_redemptions between 1 and 100000),
  redeemed_count integer not null default 0 check (redeemed_count >= 0),
  active integer not null default 1,
  expires_at text,
  created_by text references users(id) on delete set null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table if not exists promo_code_redemptions (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  promo_code_id text not null references promo_codes(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  redeemed_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (promo_code_id, user_id)
);

create table if not exists admin_alert_states (
  alert_id text primary key,
  is_dismissed integer not null default 0,
  is_resolved integer not null default 0,
  updated_by text references users(id) on delete set null,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists admin_alert_states_updated_idx on admin_alert_states (updated_at desc);

create table if not exists payment_retention_log (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  original_payment_id text not null unique,
  invoice_number text not null,
  user_id text,
  amount_minor integer not null,
  status text not null,
  archived_at text not null,
  deleted_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists payment_retention_log_deleted_idx on payment_retention_log (deleted_at desc);

create table if not exists admin_broadcasts (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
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
  is_push_notification integer not null default 0,
  status text not null default 'published',
  author_admin text not null,
  created_by text references users(id) on delete set null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  sent_at text
);

create index if not exists admin_broadcasts_active_idx on admin_broadcasts (status, created_at desc);

create table if not exists user_login_events (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references users(id) on delete cascade,
  session_id text,
  ip_address text,
  user_agent text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists user_login_events_user_time_idx on user_login_events (user_id, created_at desc);

create table if not exists learning_events (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references users(id) on delete cascade,
  child_id text references children(id) on delete cascade,
  event_type text not null,
  feature_key text,
  resource_key text,
  value_numeric real,
  metadata text not null default '{}',
  event_key text,
  source text not null default 'client',
  status text not null default 'observed' check (status in ('observed', 'processing', 'verified', 'rejected')),
  verified_at text,
  verified_by text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists learning_events_time_type_idx on learning_events (created_at desc, event_type);
create index if not exists learning_events_child_time_idx on learning_events (child_id, created_at desc);
create unique index if not exists learning_events_event_key_idx on learning_events (user_id, event_key) where event_key is not null;
create index if not exists learning_events_verified_child_time_idx on learning_events (child_id, status, created_at desc);

create table if not exists app_settings (
  setting_key text primary key,
  setting_value text not null default '{}',
  updated_by text references users(id) on delete set null,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table if not exists daily_encouragements (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  quote_key text not null unique,
  source text,
  arabic_text text,
  translation_indo text not null,
  encouragement_message text not null,
  category text not null,
  recommended_time text not null,
  tag_label text not null,
  active integer not null default 1,
  updated_by text references users(id) on delete set null,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table if not exists push_subscriptions (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id, updated_at desc);

create table if not exists push_delivery_jobs (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  broadcast_id text not null references admin_broadcasts(id) on delete cascade,
  subscription_id text not null references push_subscriptions(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'processing', 'delivered', 'failed')),
  attempts integer not null default 0,
  available_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  claimed_at text,
  delivered_at text,
  response_status integer,
  last_error text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (broadcast_id, subscription_id)
);

create index if not exists push_delivery_jobs_ready_idx on push_delivery_jobs (available_at, created_at) where status in ('queued', 'processing');

create table if not exists calendar_states (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references users(id) on delete cascade,
  child_id text not null references children(id) on delete cascade,
  state text not null default '{}' check (json_type(state) = 'object'),
  version integer not null default 1,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (child_id)
);

create index if not exists calendar_states_user_updated_idx on calendar_states (user_id, updated_at desc);

create table if not exists reward_ledger (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references users(id) on delete cascade,
  child_id text not null references children(id) on delete cascade,
  event_type text not null,
  reference_type text,
  reference_id text,
  xp_delta integer not null default 0 check (xp_delta >= 0),
  stars_delta integer not null default 0 check (stars_delta >= 0),
  description text not null default '',
  metadata text not null default '{}',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create unique index if not exists reward_ledger_reference_idx on reward_ledger (child_id, reference_type, reference_id) where reference_type is not null and reference_id is not null;
create index if not exists reward_ledger_child_time_idx on reward_ledger (child_id, created_at desc);
create index if not exists reward_ledger_event_time_idx on reward_ledger (event_type, created_at desc);

create table if not exists mastery_states (
  child_id text not null references children(id) on delete cascade,
  node_id text not null,
  state text not null default '{}' check (json_type(state) = 'object'),
  version integer not null default 1,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (child_id, node_id)
);

create index if not exists mastery_states_child_updated_idx on mastery_states (child_id, updated_at desc);

create table if not exists duel_matches (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references users(id) on delete cascade,
  child_id text not null references children(id) on delete cascade,
  opponent_child_id text references children(id) on delete set null,
  opponent_name text,
  room_code text,
  category text not null default 'mix',
  outcome text not null check (outcome in ('win', 'loss', 'draw', 'abandoned')),
  self_score integer not null default 0 check (self_score >= 0 and self_score <= 10000),
  opponent_score integer not null default 0 check (opponent_score >= 0 and opponent_score <= 10000),
  points_awarded integer not null default 0 check (points_awarded >= 0 and points_awarded <= 100),
  source text not null default 'websocket',
  client_event_key text,
  validation_status text not null default 'observed' check (validation_status in ('observed', 'verified', 'rejected')),
  metadata text not null default '{}',
  started_at text,
  finished_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (user_id, client_event_key)
);

create index if not exists duel_matches_child_time_idx on duel_matches (child_id, finished_at desc);
create index if not exists duel_matches_category_time_idx on duel_matches (category, finished_at desc);
create index if not exists duel_matches_outcome_idx on duel_matches (outcome, finished_at desc);
create index if not exists duel_matches_validation_idx on duel_matches (child_id, validation_status, finished_at desc);

create table if not exists tilawah_sequence_observations (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  user_id text not null references users(id) on delete cascade,
  child_id text not null references children(id) on delete cascade,
  surah_number integer not null check (surah_number between 1 and 114),
  page_number integer check (page_number between 1 and 604),
  expected_ayah integer check (expected_ayah >= 1),
  observed_ayah integer check (observed_ayah >= 1),
  event_type text not null check (event_type in ('skip_ayah', 'wrong_ayah', 'word_mismatch', 'page_mismatch', 'backward_reading', 'low_confidence', 'out_of_order_word')),
  confidence real check (confidence is null or (confidence >= 0 and confidence <= 1)),
  skipped_ayah_count integer not null default 0 check (skipped_ayah_count >= 0),
  source text not null default 'observation',
  metadata text not null default '{}',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists tilawah_sequence_child_time_idx on tilawah_sequence_observations (child_id, created_at desc);
create index if not exists tilawah_sequence_type_time_idx on tilawah_sequence_observations (event_type, created_at desc);

create table if not exists tilawah_voice_profiles (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  child_id text not null unique references children(id) on delete cascade,
  status text not null default 'collecting' check (status in ('collecting', 'active')),
  sample_count integer not null default 0 check (sample_count >= 0),
  confidence_bias real not null default 0 check (confidence_bias between -0.08 and 0.08),
  avg_signal_level real,
  avg_silence_ratio real,
  avg_clipping_ratio real,
  calibration_version integer not null default 1,
  last_reviewed_at text,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists tilawah_voice_profiles_status_idx on tilawah_voice_profiles (status, updated_at desc);

create table if not exists discount_codes (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  code text not null unique,
  plan_key text check (plan_key is null or plan_key in ('1_month', '3_months', '1_year', 'lifetime')),
  discount_percent integer not null check (discount_percent between 1 and 90),
  max_redemptions integer not null default 1 check (max_redemptions between 1 and 100000),
  redeemed_count integer not null default 0 check (redeemed_count >= 0),
  reserved_count integer not null default 0 check (reserved_count >= 0),
  active integer not null default 1,
  starts_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at text,
  created_by text references users(id) on delete set null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create index if not exists discount_codes_active_idx on discount_codes (active, starts_at, expires_at, plan_key);

create table if not exists discount_code_redemptions (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  discount_code_id text not null references discount_codes(id) on delete cascade,
  payment_id text not null unique references payments(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  status text not null default 'reserved' check (status in ('reserved', 'settled', 'released')),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  settled_at text
);

create index if not exists discount_redemptions_code_status_idx on discount_code_redemptions (discount_code_id, status);

create table if not exists subscription_plan_prices (
  plan_key text primary key check (plan_key in ('1_month', '3_months', '1_year', 'lifetime')),
  price_idr integer not null check (price_idr between 1000 and 100000000),
  original_price_idr integer check (original_price_idr is null or original_price_idr > price_idr),
  updated_by text references users(id) on delete set null,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table if not exists tilawah_adaptive_review_schedule (
  id text primary key default (
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))
  ),
  child_id text not null references children(id) on delete cascade,
  surah_number integer not null check (surah_number between 1 and 114),
  ayah_number integer not null check (ayah_number >= 1),
  priority text not null default 'normal' check (priority in ('critical', 'high', 'normal', 'maintenance')),
  issue_count integer not null default 0 check (issue_count >= 0),
  confidence real check (confidence is null or (confidence >= 0 and confidence <= 1)),
  interval_days integer not null default 4 check (interval_days between 1 and 90),
  due_at text not null,
  last_observed_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_reviewed_at text,
  review_status text not null default 'observed' check (review_status in ('observed', 'approved', 'needs_revision')),
  repetition_count integer not null default 1 check (repetition_count >= 1),
  source_session_id text references tilawah_sessions(id) on delete set null,
  reason text not null,
  metadata text not null default '{}',
  version integer not null default 1,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (child_id, surah_number, ayah_number)
);

create index if not exists tilawah_review_schedule_due_idx on tilawah_adaptive_review_schedule (child_id, due_at asc);

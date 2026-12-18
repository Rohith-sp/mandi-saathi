-- SMS delivery tracking. The gateway message id is already stored in
-- sms_log.provider_id; the sms-status cron polls it and records the outcome.
alter table sms_log
  add column if not exists delivered_at timestamptz,
  add column if not exists last_checked_at timestamptz;

create index if not exists sms_log_pending_status_idx
  on sms_log (created_at)
  where status in ('queued', 'sent') and provider_id is not null;

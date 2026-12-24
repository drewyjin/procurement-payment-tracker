-- Aging reminders: a payment still
-- sitting in a non-final status gets a reminder every 3 days, to whoever
-- currently needs to act (FD if not yet approved, Accountant once cleared),
-- plus the original submitter. This timestamp makes the "every 3 days"
-- check idempotent regardless of exactly when the daily cron runs -- it's
-- always "3+ days since the last reminder (or since submission, if none
-- sent yet)", not tied to wall-clock scheduling.

alter table public.payments add column last_reminder_at timestamptz;

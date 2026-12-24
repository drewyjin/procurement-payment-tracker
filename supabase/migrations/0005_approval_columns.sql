-- Columns to record the maker-checker actions: who approved / paid, and when.

alter table public.payments add column if not exists fd_approved_by text;
alter table public.payments add column if not exists fd_approval_date timestamptz;
alter table public.payments add column if not exists paid_by text;
alter table public.payments add column if not exists payment_date timestamptz;
alter table public.payments add column if not exists rejection_reason text;

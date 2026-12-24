-- Foreign-currency handling: a payment can be invoiced in a foreign currency
-- (e.g. RMB) but is paid in the branch's local currency at the bank's rate.
-- The actual local amount is only known at payment time.

-- Each branch's local (paid/reported) currency.
alter table public.branches add column if not exists local_currency text;

-- On the payment: a snapshot of the branch's local currency, and the actual
-- local-currency amount the bank debited (filled at payment for foreign payments).
alter table public.payments add column if not exists local_currency text;
alter table public.payments add column if not exists local_amount numeric;

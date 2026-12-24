-- A Named Individual funding source means the individual personally paid
-- (cash, e-wallet, their own bank transfer, etc.) -- neither "Bank transfer
-- (Accountant executes)" nor "Company card" describes that truthfully.
-- Adds a third Payment Method: the individual's own account, which HQ later
-- reimburses into (their bank details go in Notes/Remarks so the Accountant
-- knows where to send it).

alter table public.payments drop constraint payments_payment_method_check;
alter table public.payments add constraint payments_payment_method_check
  check (payment_method in ('bank_transfer', 'company_card', 'individual_account'));

-- Branch budget tracker.

-- Initial Branch Valuation (IBV), in the branch's own local currency. The
-- Setup Cost Cap, Contingency Reserve and Overshoot Buffer are all derived
-- from this in the app (src/lib/policy.ts), not stored.
alter table public.branches add column if not exists ibv numeric;

-- A rough, editable estimate of the local-currency amount for a foreign-
-- currency payment, entered before the real bank-settled figure is known.
-- Used only to give the budget dashboard a realistic running
-- total instead of excluding pending foreign payments entirely -- it never
-- feeds FD-threshold checks or the reimbursement-owed ledger, both of which
-- stay strictly on the real, bank-confirmed amount.
alter table public.payments add column if not exists estimated_local_amount numeric;

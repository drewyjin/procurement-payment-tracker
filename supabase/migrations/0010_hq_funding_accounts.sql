-- HQ Funding Accounts as a managed reference table, replacing
-- free-text entry on the payment form -- typed
-- names drift (e.g. "HQ-001" vs "HQ 001").

create table public.hq_funding_accounts (
  id uuid primary key default gen_random_uuid(),
  account_id text unique not null,
  hq_entity text,
  description text,
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now()
);

alter table public.hq_funding_accounts enable row level security;

-- Same pattern as Branches & Payment Categories: any signed-in user can
-- read (needed for the payment form dropdown), Setup managers (Admin +
-- Procurement) can manage the list.
create policy "Signed-in users can read hq funding accounts" on public.hq_funding_accounts
  for select using (auth.role() = 'authenticated');
create policy "Setup managers insert hq funding accounts" on public.hq_funding_accounts
  for insert with check (public.current_user_role() in ('admin', 'procurement'));
create policy "Setup managers update hq funding accounts" on public.hq_funding_accounts
  for update using (public.current_user_role() in ('admin', 'procurement'));
create policy "Setup managers delete hq funding accounts" on public.hq_funding_accounts
  for delete using (public.current_user_role() in ('admin', 'procurement'));

-- Backfill from whatever's already been typed on real payments, so nothing
-- already in use silently vanishes from the new dropdown.
insert into public.hq_funding_accounts (account_id, status)
select distinct hq_funding_account, 'Active'
from public.payments
where hq_funding_account is not null and hq_funding_account <> ''
on conflict (account_id) do nothing;

-- Company Cards as a managed reference table, so a Company Card payment can
-- record *which* physical card was used (e.g. "1234 -- Alex" vs "5678 --
-- Sam"), distinct from the HQ Funding Account -- the account that
-- ultimately settles a card can change over time, so the card is not linked to
-- a fixed account here; the existing per-payment HQ Funding Account field
-- stays the source of truth for which account paid.

create table public.company_cards (
  id uuid primary key default gen_random_uuid(),
  card_label text unique not null,
  holder_name text,
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now()
);

alter table public.company_cards enable row level security;

-- Same pattern as HQ Funding Accounts: any signed-in user can read (needed
-- for the payment form dropdown), Setup managers (Admin + Procurement) can
-- manage the list.
create policy "Signed-in users can read company cards" on public.company_cards
  for select using (auth.role() = 'authenticated');
create policy "Setup managers insert company cards" on public.company_cards
  for insert with check (public.current_user_role() in ('admin', 'procurement'));
create policy "Setup managers update company cards" on public.company_cards
  for update using (public.current_user_role() in ('admin', 'procurement'));
create policy "Setup managers delete company cards" on public.company_cards
  for delete using (public.current_user_role() in ('admin', 'procurement'));

-- Learned from migration 0010/0011: RLS policies alone aren't enough, the
-- role also needs the base grant to touch the table at all.
grant select, insert, update, delete on public.company_cards to authenticated;

alter table public.payments add column company_card text;

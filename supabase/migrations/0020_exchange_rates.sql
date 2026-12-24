-- Reporting-currency roll-up.
-- Rates are stored relative to MYR as the anchor -- "units of this currency
-- per 1 MYR". Converting between any two currencies A -> B is then
-- just (amount / rate[A]) * rate[B], with MYR itself always rate 1.
-- Manually maintained (looked up online, typed in), same decision already
-- made for foreign-payment estimates: no live FX-rate API dependency.

create table public.exchange_rates (
  id uuid primary key default gen_random_uuid(),
  currency text unique not null,
  rate_per_myr numeric not null,
  updated_at timestamptz not null default now()
);

alter table public.exchange_rates enable row level security;

create policy "Signed-in users can read exchange rates" on public.exchange_rates
  for select using (auth.role() = 'authenticated');
create policy "Admins manage exchange rates" on public.exchange_rates
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

grant select, insert, update, delete on public.exchange_rates to authenticated;

-- MYR is the anchor, so it is always 1. The other two are example rates, not
-- live ones. Currencies without a rate are flagged in the app, never guessed.
insert into public.exchange_rates (currency, rate_per_myr) values
  ('MYR', 1),
  ('THB', 8),
  ('RMB', 1.6)
on conflict (currency) do nothing;

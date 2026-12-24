-- Reference tables for Phase 1: roles, branches, payment categories, FD approval thresholds.

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  role text not null check (role in ('admin', 'procurement', 'accountant', 'finance_director')),
  created_at timestamptz not null default now()
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  branch_id text unique not null,
  branch_name text not null,
  country text not null,
  owning_entity text not null,
  owning_entity_full_name text,
  hq_entity text,
  status text not null default 'Opening' check (status in ('Active', 'Opening', 'Closed')),
  created_at timestamptz not null default now()
);

create table public.payment_categories (
  id uuid primary key default gen_random_uuid(),
  name text unique not null
);

create table public.fd_thresholds (
  id uuid primary key default gen_random_uuid(),
  country text unique not null,
  currency text not null,
  threshold_amount numeric not null
);

-- Helper: looks up the signed-in user's role by matching their Google login email.
create function public.current_user_role()
returns text
language sql
security definer
stable
as $$
  select role from public.user_roles where email = auth.jwt() ->> 'email' limit 1;
$$;

-- Turn on Row Level Security (RLS) — access is denied by default until a policy allows it.
alter table public.user_roles enable row level security;
alter table public.branches enable row level security;
alter table public.payment_categories enable row level security;
alter table public.fd_thresholds enable row level security;

-- user_roles: admins manage the list; everyone can see their own row (so the app can check "what am I allowed to do").
create policy "Admins manage user roles" on public.user_roles
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "Users can see their own role" on public.user_roles
  for select using (email = auth.jwt() ->> 'email');

-- branches, payment_categories, fd_thresholds: any signed-in user can read (needed for dropdowns);
-- only admins can add/edit/remove.
create policy "Signed-in users can read branches" on public.branches
  for select using (auth.role() = 'authenticated');
create policy "Admins manage branches" on public.branches
  for insert with check (public.current_user_role() = 'admin');
create policy "Admins update branches" on public.branches
  for update using (public.current_user_role() = 'admin');
create policy "Admins delete branches" on public.branches
  for delete using (public.current_user_role() = 'admin');

create policy "Signed-in users can read payment categories" on public.payment_categories
  for select using (auth.role() = 'authenticated');
create policy "Admins manage payment categories" on public.payment_categories
  for insert with check (public.current_user_role() = 'admin');
create policy "Admins update payment categories" on public.payment_categories
  for update using (public.current_user_role() = 'admin');
create policy "Admins delete payment categories" on public.payment_categories
  for delete using (public.current_user_role() = 'admin');

create policy "Signed-in users can read fd thresholds" on public.fd_thresholds
  for select using (auth.role() = 'authenticated');
create policy "Admins manage fd thresholds" on public.fd_thresholds
  for insert with check (public.current_user_role() = 'admin');
create policy "Admins update fd thresholds" on public.fd_thresholds
  for update using (public.current_user_role() = 'admin');
create policy "Admins delete fd thresholds" on public.fd_thresholds
  for delete using (public.current_user_role() = 'admin');

-- Bootstrap the first Admin so the Admin screens are reachable at all.
-- CHANGE THIS to your own Google login email before running.
insert into public.user_roles (email, role) values ('admin@example.com', 'admin');

-- Starter data, so the dropdowns aren't empty on day one.
insert into public.payment_categories (name) values
  ('Contractor Payment (progress payment / VO)'),
  ('Equipment Purchase'),
  ('Furniture & Fixtures'),
  ('Rental / Deposit'),
  ('Licensing / Legal / Compliance'),
  ('Marketing / Branding'),
  ('Other');

-- Example amounts only; edit them in Setup.
insert into public.fd_thresholds (country, currency, threshold_amount) values
  ('Singapore', 'SGD', 2000),
  ('Malaysia', 'MYR', 8000),
  ('Thailand', 'THB', 80000);

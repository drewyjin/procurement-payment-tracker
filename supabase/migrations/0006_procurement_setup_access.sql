-- Let Procurement (not just Admin) manage branches and payment categories at the
-- database level, matching the app-layer change. FD thresholds stay admin-only.

drop policy "Admins manage branches" on public.branches;
drop policy "Admins update branches" on public.branches;
drop policy "Admins delete branches" on public.branches;

create policy "Setup managers insert branches" on public.branches
  for insert with check (public.current_user_role() in ('admin', 'procurement'));
create policy "Setup managers update branches" on public.branches
  for update using (public.current_user_role() in ('admin', 'procurement'));
create policy "Setup managers delete branches" on public.branches
  for delete using (public.current_user_role() in ('admin', 'procurement'));

drop policy "Admins manage payment categories" on public.payment_categories;
drop policy "Admins update payment categories" on public.payment_categories;
drop policy "Admins delete payment categories" on public.payment_categories;

create policy "Setup managers insert categories" on public.payment_categories
  for insert with check (public.current_user_role() in ('admin', 'procurement'));
create policy "Setup managers update categories" on public.payment_categories
  for update using (public.current_user_role() in ('admin', 'procurement'));
create policy "Setup managers delete categories" on public.payment_categories
  for delete using (public.current_user_role() in ('admin', 'procurement'));

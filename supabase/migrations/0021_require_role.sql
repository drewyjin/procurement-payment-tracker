-- Require a role, not just a sign-in.
--
-- Until now most read/write rules only checked "is this person signed in?"
-- (auth.role() = 'authenticated'); roles were enforced on screen only. Any
-- Google account can complete the sign-in, so that alone must not grant access. From here on,
-- every rule that said "signed in" says "has a row in user_roles" instead.
-- Rules that already checked a specific role are unchanged.
--
-- Policy changes only -- no data is touched. The cron job uses the
-- service_role key, which bypasses RLS, so it is unaffected by the policy
-- changes; the helper functions below explicitly let service_role through.
-- Wrapped in one transaction: if any line fails, nothing changes.

begin;

create function public.has_role()
returns boolean
language sql
stable
as $$
  select public.current_user_role() is not null;
$$;

-- Setup tables (0001, 0010, 0012, 0020)
drop policy "Signed-in users can read branches" on public.branches;
create policy "Role holders can read branches" on public.branches
  for select using (public.has_role());

drop policy "Signed-in users can read payment categories" on public.payment_categories;
create policy "Role holders can read payment categories" on public.payment_categories
  for select using (public.has_role());

drop policy "Signed-in users can read fd thresholds" on public.fd_thresholds;
create policy "Role holders can read fd thresholds" on public.fd_thresholds
  for select using (public.has_role());

drop policy "Signed-in users can read hq funding accounts" on public.hq_funding_accounts;
create policy "Role holders can read hq funding accounts" on public.hq_funding_accounts
  for select using (public.has_role());

drop policy "Signed-in users can read company cards" on public.company_cards;
create policy "Role holders can read company cards" on public.company_cards
  for select using (public.has_role());

drop policy "Signed-in users can read exchange rates" on public.exchange_rates;
create policy "Role holders can read exchange rates" on public.exchange_rates
  for select using (public.has_role());

-- Payments, documents, audit log (0004)
drop policy "Signed-in read payments" on public.payments;
drop policy "Signed-in insert payments" on public.payments;
drop policy "Signed-in update payments" on public.payments;
create policy "Role holders read payments" on public.payments for select using (public.has_role());
create policy "Role holders insert payments" on public.payments for insert with check (public.has_role());
create policy "Role holders update payments" on public.payments for update using (public.has_role());

drop policy "Signed-in read documents" on public.payment_documents;
drop policy "Signed-in insert documents" on public.payment_documents;
create policy "Role holders read documents" on public.payment_documents for select using (public.has_role());
create policy "Role holders insert documents" on public.payment_documents for insert with check (public.has_role());

drop policy "Signed-in read audit" on public.audit_log;
drop policy "Signed-in insert audit" on public.audit_log;
create policy "Role holders read audit" on public.audit_log for select using (public.has_role());
create policy "Role holders insert audit" on public.audit_log for insert with check (public.has_role());

-- Uploaded files (0004)
drop policy "Signed-in read payment docs" on storage.objects;
drop policy "Signed-in upload payment docs" on storage.objects;
create policy "Role holders read payment docs" on storage.objects
  for select using (bucket_id = 'payment-documents' and public.has_role());
create policy "Role holders upload payment docs" on storage.objects
  for insert with check (bucket_id = 'payment-documents' and public.has_role());

-- Settlements (0009)
drop policy "Signed-in read settlements" on public.settlements;
create policy "Role holders read settlements" on public.settlements
  for select using (public.has_role());

drop policy "Signed-in read settlement payments" on public.settlement_payments;
create policy "Role holders read settlement payments" on public.settlement_payments
  for select using (public.has_role());

-- Security-definer helpers skip RLS by design, so they need their own check.
-- service_role (the cron job) is let through; anyone without a role is refused.
create or replace function public.emails_for_role(p_role text)
returns setof text
language sql
security definer
stable
as $$
  select email from public.user_roles
  where role = p_role
    and (auth.role() = 'service_role' or public.current_user_role() is not null);
$$;

create or replace function public.allocate_payment_seq(p_branch uuid)
returns int
language plpgsql
security definer
as $$
declare
  new_seq int;
begin
  if public.current_user_role() is null then
    raise exception 'No role assigned';
  end if;
  insert into public.branch_payment_counters (branch_id, last_seq)
  values (p_branch, 1)
  on conflict (branch_id)
  do update set last_seq = public.branch_payment_counters.last_seq + 1
  returning last_seq into new_seq;
  return new_seq;
end;
$$;

create or replace function public.allocate_settlement_seq(p_branch uuid)
returns int
language plpgsql
security definer
as $$
declare
  new_seq int;
begin
  if public.current_user_role() is null then
    raise exception 'No role assigned';
  end if;
  insert into public.branch_settlement_counters (branch_id, last_seq)
  values (p_branch, 1)
  on conflict (branch_id)
  do update set last_seq = public.branch_settlement_counters.last_seq + 1
  returning last_seq into new_seq;
  return new_seq;
end;
$$;

commit;

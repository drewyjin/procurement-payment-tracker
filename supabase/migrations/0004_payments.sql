-- Core payment system: payments, documents, audit log, per-branch ID counter,
-- and a private storage bucket for uploaded documents.

-- Each category carries a default answer to "is this a physical asset?".
alter table public.payment_categories add column if not exists surchargeable_default boolean not null default false;
update public.payment_categories set surchargeable_default = true where name in ('Equipment Purchase', 'Furniture & Fixtures');
insert into public.payment_categories (name, surchargeable_default) values ('Delivery / Shipping / Handling', false) on conflict (name) do nothing;

-- Per-branch running counter, so Payment IDs read MY-CENTRAL-001, 002, 003 …
create table public.branch_payment_counters (
  branch_id uuid primary key references public.branches(id) on delete cascade,
  last_seq int not null default 0
);
alter table public.branch_payment_counters enable row level security;

-- Atomically hand out the next number for a branch (safe even if two people submit at once).
create function public.allocate_payment_seq(p_branch uuid)
returns int
language plpgsql
security definer
as $$
declare
  new_seq int;
begin
  insert into public.branch_payment_counters (branch_id, last_seq)
  values (p_branch, 1)
  on conflict (branch_id)
  do update set last_seq = public.branch_payment_counters.last_seq + 1
  returning last_seq into new_seq;
  return new_seq;
end;
$$;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  payment_id text unique not null,
  branch_id uuid not null references public.branches(id),
  seq int not null,
  funding_source text not null check (funding_source in ('owning_entity', 'hq_entity', 'individual')),
  individual_name text,
  hq_funding_account text,
  physical_asset boolean,
  payment_method text not null check (payment_method in ('bank_transfer', 'company_card')),
  payee text not null,
  category text not null,
  item_description text,
  amount numeric not null,
  currency text not null,
  reimbursement_basis text not null default 'none',
  reimbursement_amount numeric not null default 0,
  owed_to text,
  reimbursement_status text not null default 'not_yet' check (reimbursement_status in ('not_yet', 'requested', 'reimbursed')),
  requires_fd_approval boolean not null default false,
  fd_approval_reason text,
  fd_approved text default 'pending' check (fd_approved in ('pending', 'yes', 'no')),
  payment_status text not null default 'submitted',
  notes text,
  submitted_by text,
  created_at timestamptz not null default now(),
  unique (branch_id, seq)
);

create table public.payment_documents (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  document_type text,
  file_path text not null,
  uploaded_by text,
  uploaded_at timestamptz not null default now()
);

-- Append-only: no update/delete granted below, so history can't be quietly rewritten.
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references public.payments(id) on delete set null,
  changed_by text,
  field_changed text,
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);

grant select, insert, update on public.payments to authenticated;
grant select, insert on public.payment_documents to authenticated;
grant select, insert on public.audit_log to authenticated;
grant execute on function public.allocate_payment_seq(uuid) to authenticated;

alter table public.payments enable row level security;
alter table public.payment_documents enable row level security;
alter table public.audit_log enable row level security;

create policy "Signed-in read payments" on public.payments for select using (auth.role() = 'authenticated');
create policy "Signed-in insert payments" on public.payments for insert with check (auth.role() = 'authenticated');
create policy "Signed-in update payments" on public.payments for update using (auth.role() = 'authenticated');

create policy "Signed-in read documents" on public.payment_documents for select using (auth.role() = 'authenticated');
create policy "Signed-in insert documents" on public.payment_documents for insert with check (auth.role() = 'authenticated');

create policy "Signed-in read audit" on public.audit_log for select using (auth.role() = 'authenticated');
create policy "Signed-in insert audit" on public.audit_log for insert with check (auth.role() = 'authenticated');

-- Private storage bucket for uploaded documents (authenticated access only).
insert into storage.buckets (id, name, public) values ('payment-documents', 'payment-documents', false) on conflict (id) do nothing;

create policy "Signed-in read payment docs" on storage.objects for select using (bucket_id = 'payment-documents' and auth.role() = 'authenticated');
create policy "Signed-in upload payment docs" on storage.objects for insert with check (bucket_id = 'payment-documents' and auth.role() = 'authenticated');

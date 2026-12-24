-- Reimbursement Settlements: records the owning entity repaying
-- whoever fronted the cash -- HQ or an individual. Clears existing debt, and
-- is never counted as spend -- a completely separate ledger from
-- payments. Scoped to one branch at a time.

alter table public.payments add column if not exists reimbursement_date timestamptz;

-- Per-branch running counter, so Settlement numbers read
-- MY-CENTRAL-SETL-001, 002, ... mirroring the Payment ID pattern.
create table public.branch_settlement_counters (
  branch_id uuid primary key references public.branches(id) on delete cascade,
  last_seq int not null default 0
);
alter table public.branch_settlement_counters enable row level security;

create function public.allocate_settlement_seq(p_branch uuid)
returns int
language plpgsql
security definer
as $$
declare
  new_seq int;
begin
  insert into public.branch_settlement_counters (branch_id, last_seq)
  values (p_branch, 1)
  on conflict (branch_id)
  do update set last_seq = public.branch_settlement_counters.last_seq + 1
  returning last_seq into new_seq;
  return new_seq;
end;
$$;

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  settlement_no text not null,
  branch_id uuid not null references public.branches(id),
  seq int not null,
  date date not null,
  paid_by text not null,
  paid_to text not null,
  payee_type text not null check (payee_type in ('individual', 'hq_entity')),
  amount numeric not null,
  currency text not null,
  proof_file_path text,
  recorded_by text,
  created_at timestamptz not null default now(),
  unique (branch_id, seq)
);

-- One-to-many: which Payment IDs this settlement clears.
create table public.settlement_payments (
  settlement_id uuid not null references public.settlements(id) on delete cascade,
  payment_id uuid not null references public.payments(id),
  primary key (settlement_id, payment_id)
);

grant select, insert on public.settlements to authenticated;
grant select, insert on public.settlement_payments to authenticated;
grant execute on function public.allocate_settlement_seq(uuid) to authenticated;

alter table public.settlements enable row level security;
alter table public.settlement_payments enable row level security;

-- Recording a settlement moves real money -- restrict to the same roles that
-- can execute payments (Accountant/FD/Admin), not Procurement.
create policy "Signed-in read settlements" on public.settlements
  for select using (auth.role() = 'authenticated');
create policy "Money roles insert settlements" on public.settlements
  for insert with check (public.current_user_role() in ('accountant', 'finance_director', 'admin'));

create policy "Signed-in read settlement payments" on public.settlement_payments
  for select using (auth.role() = 'authenticated');
create policy "Money roles insert settlement payments" on public.settlement_payments
  for insert with check (public.current_user_role() in ('accountant', 'finance_director', 'admin'));

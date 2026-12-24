-- Enforce the approval and payment rules in the database, not only in the app.
--
-- Row-level security decides who may touch a payment at all, but it can't say
-- which columns they may change. This trigger does: it allows exactly the steps
-- the app performs and refuses the rest. The rules here mirror
-- src/app/payments/new/actions.ts and src/app/payments/[id]/actions.ts.
--
-- It applies to signed-in users only: the reminder job (service_role) and
-- direct SQL are let through.

begin;

create function public.enforce_payment_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  me text := auth.jwt() ->> 'email';
  my_role text := public.current_user_role();
  is_director boolean := coalesce(my_role in ('finance_director', 'admin'), false);
  is_money_role boolean := coalesce(my_role in ('accountant', 'finance_director', 'admin'), false);
  is_foreign boolean := new.local_currency is not null and new.currency <> new.local_currency;
  local_cost numeric;
  threshold numeric;
  branch_currency text;
  changed text[];
begin
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then
    return new;
  end if;
  if me is null or my_role is null then
    raise exception 'No role assigned';
  end if;

  select b.local_currency, t.threshold_amount into branch_currency, threshold
  from public.branches b
  left join public.fd_thresholds t on lower(trim(t.country)) = lower(trim(b.country))
  where b.id = new.branch_id;

  if tg_op = 'INSERT' then
    if new.submitted_by is distinct from me then
      raise exception 'A payment must be submitted under your own name';
    end if;
    if new.local_currency is distinct from branch_currency then
      raise exception 'Local currency must match the branch';
    end if;
    if new.fd_approved is distinct from 'pending' or new.reimbursement_status <> 'not_yet'
      or num_nonnulls(new.fd_approved_by, new.fd_approval_date, new.paid_by, new.payment_date,
                      new.local_amount, new.reimbursement_date, new.rejection_reason) > 0 then
      raise exception 'A new payment can''t already be approved, paid or reimbursed';
    end if;
    -- An Accountant's own submission always needs sign-off, whatever the amount.
    if not new.requires_fd_approval
      and (my_role = 'accountant' or (not is_foreign and new.amount >= threshold)) then
      raise exception 'This payment needs Finance Director approval';
    end if;
    if new.payment_status is distinct from
      (case when new.requires_fd_approval then 'pending_fd_approval' else 'pending_payment' end) then
      raise exception 'Wrong starting status for a new payment';
    end if;
    return new;
  end if;

  select coalesce(array_agg(n.key), '{}') into changed
  from jsonb_each(to_jsonb(new)) n
  where n.value is distinct from to_jsonb(old) -> n.key;

  if not changed <@ array[
    'estimated_local_amount', 'drive_folder_id', 'payment_status',
    'requires_fd_approval', 'fd_approval_reason', 'fd_approved', 'fd_approved_by', 'fd_approval_date', 'rejection_reason',
    'paid_by', 'payment_date', 'local_amount', 'reimbursement_amount',
    'reimbursement_status', 'reimbursement_date'] then
    raise exception 'A submitted payment''s details can''t be changed';
  end if;

  -- Once finished, only filing and repayment may still change.
  if old.payment_status in ('paid', 'complete', 'rejected', 'cancelled')
    and not changed <@ array['drive_folder_id', 'reimbursement_status', 'reimbursement_date'] then
    raise exception 'This payment is already finalised';
  end if;

  -- Approving or rejecting
  if changed && array['requires_fd_approval', 'fd_approval_reason', 'fd_approved', 'fd_approved_by', 'fd_approval_date', 'rejection_reason'] then
    if not is_director then
      raise exception 'Only the Finance Director can approve or reject payments';
    end if;
    if new.fd_approved_by is distinct from me or new.fd_approved is distinct from
      (case when new.payment_status = 'rejected' then 'no' else 'yes' end) then
      raise exception 'An approval or rejection must be recorded under your own name';
    end if;
    if old.requires_fd_approval and not new.requires_fd_approval then
      raise exception 'The approval requirement can''t be removed';
    end if;
  end if;

  -- Moving to another status
  if 'payment_status' = any (changed) then
    if new.payment_status = 'cancelled' then
      null; -- anyone with a role may cancel an unfinished payment
    elsif new.payment_status = 'rejected' then
      if not is_director or new.fd_approved is distinct from 'no' then
        raise exception 'Only the Finance Director can reject payments';
      end if;
    elsif new.payment_status = 'pending_payment' and old.payment_status = 'pending_fd_approval' then
      if not is_director or new.fd_approved is distinct from 'yes' then
        raise exception 'Only the Finance Director can approve payments';
      end if;
    elsif new.payment_status = 'paid' then
      if not is_money_role then
        raise exception 'Your role can''t mark payments paid';
      end if;
      if my_role = 'accountant' and new.submitted_by = me then
        raise exception 'You submitted this payment, so someone else has to mark it paid';
      end if;
      if new.paid_by is distinct from me or new.payment_date is null then
        raise exception 'A payment must be marked paid under your own name';
      end if;
      local_cost := case when is_foreign then new.local_amount else new.amount end;
      if local_cost is null or (is_foreign and local_cost <= 0) then
        raise exception 'Enter the actual local amount paid';
      end if;
      if (new.requires_fd_approval or local_cost >= threshold) and new.fd_approved is distinct from 'yes' then
        raise exception 'This payment needs Finance Director approval before it can be paid';
      end if;
    else
      raise exception 'That status change isn''t allowed';
    end if;
  end if;

  if changed && array['paid_by', 'payment_date', 'local_amount', 'reimbursement_amount']
    and not ('payment_status' = any (changed) and new.payment_status = 'paid') then
    raise exception 'Payment details can only be recorded when marking a payment paid';
  end if;

  -- Repaying whoever fronted the money: needs a recorded settlement.
  if changed && array['reimbursement_status', 'reimbursement_date'] then
    if not is_money_role or old.payment_status not in ('paid', 'complete')
      or old.reimbursement_status = 'reimbursed' or new.reimbursement_status <> 'reimbursed'
      or not exists (select 1 from public.settlement_payments s where s.payment_id = new.id) then
      raise exception 'A payment is only reimbursed by recording a settlement for it';
    end if;
  end if;

  return new;
end;
$$;

create trigger enforce_payment_rules
  before insert or update on public.payments
  for each row execute function public.enforce_payment_rules();

commit;

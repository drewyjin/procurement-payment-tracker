-- Made-up demo data for a local database. Loaded automatically by
-- `supabase start` / `supabase db reset`. Never run it on a real database.

insert into public.user_roles (email, role) values
  ('procurement@example.com', 'procurement'),
  ('accountant@example.com', 'accountant'),
  ('director@example.com', 'finance_director')
on conflict (email) do nothing;

insert into public.exchange_rates (currency, rate_per_myr) values ('SGD', 0.3), ('USD', 0.25)
on conflict (currency) do nothing;

insert into public.branches
  (branch_id, branch_name, country, local_currency, owning_entity, owning_entity_full_name, hq_entity, status, ibv) values
  ('MY-CENTRAL',   'Central',   'Malaysia',  'MYR', 'NWM1', 'Northwind Studios Malaysia',  'Northwind Studios HQ', 'Active',  100000),
  ('MY-HARBOUR',   'Harbour',   'Malaysia',  'MYR', 'NWM2', 'Northwind Studios Harbour',   'Northwind Studios HQ', 'Opening', 80000),
  ('SG-GARDEN',    'Garden',    'Singapore', 'SGD', 'NWS1', 'Northwind Studios Singapore', 'Northwind Studios HQ', 'Active',  30000),
  ('TH-RIVERSIDE', 'Riverside', 'Thailand',  'THB', 'NWT1', 'Northwind Studios Thailand',  'Northwind Studios HQ', 'Opening', 900000);

insert into public.hq_funding_accounts (account_id, hq_entity, description) values
  ('HQ-001', 'Northwind Studios HQ', 'Example Bank — Main Account'),
  ('HQ-002', 'Northwind Studios HQ', 'Example Bank — Fit-out Account');

insert into public.company_cards (card_label, holder_name, hq_entity) values
  ('ending 1234', 'Alex Tan', 'Northwind Studios HQ');

-- One line per payment. local_value is the amount in the branch's own currency:
-- the real figure once paid, otherwise the submitter's estimate.
create temp table demo as
select row_number() over (partition by branch order by days_ago desc, payee) as seq, * from (values
  ('MY-CENTRAL',   62, 'hq_entity',     null,      'HQ-002', false, 'bank_transfer',      'Example Renovation Ltd',   'Contractor Payment (progress payment / VO)', 'First progress payment',     22000,  'MYR', 22000,  'paid',                true,  'Invoice'),
  ('MY-CENTRAL',   48, 'hq_entity',     null,      'HQ-002', false, 'bank_transfer',      'Example Renovation Ltd',   'Contractor Payment (progress payment / VO)', 'Second progress payment',    18000,  'MYR', 18000,  'paid',                false, 'Invoice'),
  ('MY-CENTRAL',   40, 'hq_entity',     null,      'HQ-001', true,  'bank_transfer',      'Brightline Fixtures',      'Furniture & Fixtures',                       'Reception counter',          4800,   'MYR', 4800,   'paid',                false, 'Quotation'),
  ('MY-CENTRAL',   21, 'individual',    'Sam Lee', null,     null,  'individual_account', 'Corner Hardware',          'Other',                                      'Door locks and keys',        386.50, 'MYR', 386.50, 'paid',                false, 'Receipt'),
  ('MY-CENTRAL',    6, 'owning_entity', null,      null,     null,  'bank_transfer',      'City Signs',               'Marketing / Branding',                       'Shopfront sign',             3200,   'MYR', 3200,   'pending_payment',     false, 'Quotation'),
  ('MY-HARBOUR',   33, 'hq_entity',     null,      'HQ-002', false, 'bank_transfer',      'Harbour Property Mgmt',    'Rental / Deposit',                           'Three-month deposit',        27000,  'MYR', 27000,  'paid',                false, 'Receipt'),
  ('MY-HARBOUR',   18, 'hq_entity',     null,      'HQ-001', true,  'bank_transfer',      'Sample Equipment Co',      'Equipment Purchase',                         'Air purifiers x 4',          9600,   'RMB', 6100,   'paid',                false, 'Quotation'),
  ('MY-HARBOUR',    4, 'hq_entity',     null,      'HQ-002', false, 'bank_transfer',      'Example Renovation Ltd',   'Contractor Payment (progress payment / VO)', 'Electrical works',           14500,  'MYR', 14500,  'pending_fd_approval', false, 'Quotation'),
  ('SG-GARDEN',    55, 'owning_entity', null,      null,     null,  'bank_transfer',      'Garden Row Landlord',      'Rental / Deposit',                           'Security deposit',           9000,   'SGD', 9000,   'paid',                false, 'Receipt'),
  ('SG-GARDEN',    27, 'hq_entity',     null,      'HQ-001', true,  'company_card',       'Brightline Fixtures',      'Furniture & Fixtures',                       'Shelving and mirrors',       1750,   'SGD', 1750,   'paid',                false, 'Invoice'),
  ('SG-GARDEN',    25, 'hq_entity',     null,      'HQ-002', false, 'bank_transfer',      'Lion City Interiors Demo', 'Contractor Payment (progress payment / VO)', 'Flooring',                   6400,   'SGD', 6400,   'paid',                false, 'Invoice'),
  ('SG-GARDEN',     3, 'owning_entity', null,      null,     null,  'bank_transfer',      'Quickprint',               'Marketing / Branding',                       'Opening flyers',             420,    'SGD', 420,    'pending_payment',     false, 'Quotation'),
  ('TH-RIVERSIDE', 30, 'hq_entity',     null,      'HQ-002', false, 'bank_transfer',      'Riverside Builders Demo',  'Contractor Payment (progress payment / VO)', 'First progress payment',     160000, 'THB', 160000, 'paid',                false, 'Invoice'),
  ('TH-RIVERSIDE', 12, 'hq_entity',     null,      'HQ-002', false, 'bank_transfer',      'Riverside Builders Demo',  'Contractor Payment (progress payment / VO)', 'Extra ceiling works',        95000,  'THB', 95000,  'rejected',            false, 'Quotation'),
  ('TH-RIVERSIDE',  2, 'hq_entity',     null,      'HQ-001', true,  'bank_transfer',      'Sample Equipment Co',      'Equipment Purchase',                         'Sound system',               7200,   'RMB', 36000,  'pending_payment',     false, 'Quotation')
) as t (branch, days_ago, funding, person, hq_account, physical, method, payee, category, item, amount, currency, local_value, state, reimbursed, doc_type);

insert into public.payments
  (payment_id, branch_id, seq, funding_source, individual_name, hq_funding_account, physical_asset, payment_method, company_card,
   payee, category, item_description, amount, currency, local_currency, local_amount, estimated_local_amount,
   reimbursement_basis, reimbursement_amount, owed_to, requires_fd_approval, fd_approval_reason, fd_approved, fd_approved_by,
   fd_approval_date, payment_status, paid_by, payment_date, rejection_reason, notes, submitted_by, created_at)
select
  d.branch || '-' || lpad(d.seq::text, 3, '0'), b.id, d.seq, d.funding, d.person, d.hq_account, d.physical, d.method,
  case when d.method = 'company_card' then 'ending 1234' end,
  d.payee, d.category, d.item, d.amount, d.currency, b.local_currency,
  case when d.currency <> b.local_currency and d.state = 'paid' then d.local_value end,
  case when d.currency <> b.local_currency then d.local_value end,
  r.basis,
  -- Surcharge matches HQ_SURCHARGE_PCT in src/lib/policy.ts.
  case when r.basis = 'none' or (d.currency <> b.local_currency and d.state <> 'paid') then 0
       when r.basis = 'cost_plus_surcharge' then round(d.local_value * 1.15, 2) else d.local_value end,
  coalesce(d.person, d.hq_account), f.needed, case when f.needed then 'Threshold' end,
  case when d.state = 'rejected' then 'no' when f.needed and d.state <> 'pending_fd_approval' then 'yes' else 'pending' end,
  case when f.needed and d.state <> 'pending_fd_approval' then 'director@example.com' end,
  case when f.needed and d.state <> 'pending_fd_approval' then now() - make_interval(days => d.days_ago - 1) end,
  d.state,
  case when d.state = 'paid' then 'accountant@example.com' end,
  case when d.state = 'paid' then now() - make_interval(days => d.days_ago - 2) end,
  case when d.state = 'rejected' then 'Duplicate request' end,
  case when d.funding = 'individual' then 'Repay by bank transfer (demo details)' end,
  'procurement@example.com', now() - make_interval(days => d.days_ago)
from demo d
join public.branches b on b.branch_id = d.branch
join public.fd_thresholds t on t.country = b.country
cross join lateral (select case when d.funding = 'owning_entity' then 'none'
  when d.funding = 'hq_entity' and d.physical then 'cost_plus_surcharge' else 'at_cost' end as basis) r
cross join lateral (select (d.currency = b.local_currency or d.state = 'paid') and d.local_value >= t.threshold_amount as needed) f;

insert into public.branch_payment_counters (branch_id, last_seq)
select branch_id, max(seq) from public.payments group by branch_id;

insert into public.payment_documents (payment_id, document_type, file_path, uploaded_by, uploaded_at)
select p.id, d.doc_type, p.id || '/' || lower(d.doc_type) || '-demo.pdf', p.submitted_by, p.created_at
from demo d join public.payments p on p.payment_id = d.branch || '-' || lpad(d.seq::text, 3, '0');

insert into public.audit_log (payment_id, changed_by, field_changed, old_value, new_value, created_at)
select id, submitted_by, 'created', null, payment_id, created_at from public.payments
union all
select id, fd_approved_by, 'FD approval', 'pending', 'yes (approved)', fd_approval_date from public.payments where fd_approved = 'yes'
union all
select id, paid_by, 'payment status', 'pending_payment', 'paid', payment_date from public.payments where payment_status = 'paid'
union all
select id, fd_approved_by, 'FD approval', 'pending', 'rejected — ' || rejection_reason, fd_approval_date from public.payments where payment_status = 'rejected';

-- One finished repayment: the first Central payment.
with s as (
  insert into public.settlements (settlement_no, branch_id, seq, date, paid_by, paid_to, payee_type, amount, currency, recorded_by)
  select b.branch_id || '-SETL-001', b.id, 1, current_date - 30, b.owning_entity_full_name, p.owed_to, 'hq_entity',
         p.reimbursement_amount, b.local_currency, 'accountant@example.com'
  from public.payments p join public.branches b on b.id = p.branch_id where p.payment_id = 'MY-CENTRAL-001'
  returning id, branch_id
), c as (
  insert into public.branch_settlement_counters (branch_id, last_seq) select branch_id, 1 from s
)
insert into public.settlement_payments (settlement_id, payment_id)
select s.id, p.id from s, public.payments p where p.payment_id = 'MY-CENTRAL-001';
update public.payments set reimbursement_status = 'reimbursed', reimbursement_date = now() - interval '30 days'
where payment_id = 'MY-CENTRAL-001';

drop table demo;

-- Read-only check for migration 0021 (require a role). Safe to run any time:
-- it pretends to be two signed-in users and counts what each can see. Nothing
-- in the real tables is changed; the scratch results table vanishes at the end.
--   stranger = a Google account with no row in user_roles  -> should see 0
--   member   = admin@example.com (has a role)              -> should see real counts
-- The db_user / as_email columns prove the pretending worked: they must read
-- "authenticated" and the email -- if db_user says "postgres", ignore the counts.

set local role authenticated;

select set_config('request.jwt.claims',
  '{"email":"stranger@example.com","role":"authenticated"}', true);
create temp table results on commit drop as
select 'stranger' as who, current_user::text as db_user, auth.jwt() ->> 'email' as as_email,
  (select count(*) from public.payments)            as payments,
  (select count(*) from public.payment_documents)   as documents,
  (select count(*) from public.branches)            as branches,
  (select count(*) from public.settlements)         as settlements,
  (select count(*) from storage.objects where bucket_id = 'payment-documents') as files,
  (select count(*) from public.emails_for_role('accountant')) as accountant_emails;

select set_config('request.jwt.claims',
  '{"email":"admin@example.com","role":"authenticated"}', true);
insert into results
select 'member', current_user::text, auth.jwt() ->> 'email',
  (select count(*) from public.payments),
  (select count(*) from public.payment_documents),
  (select count(*) from public.branches),
  (select count(*) from public.settlements),
  (select count(*) from storage.objects where bucket_id = 'payment-documents'),
  (select count(*) from public.emails_for_role('accountant'));

select * from results;

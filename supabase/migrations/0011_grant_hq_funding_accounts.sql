-- Same class of mistake as migration 0002: the RLS policies in 0010 control
-- *which rows* are visible/writable, but the role also needs the more basic
-- grant to touch the table at all. Missed when hq_funding_accounts was
-- created, causing "permission denied for table hq_funding_accounts" on
-- Add.

grant select, insert, update, delete on public.hq_funding_accounts to authenticated;

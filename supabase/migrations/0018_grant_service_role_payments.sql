-- The admin client used by the session-less cron reminder route
-- authenticates as service_role. That role bypasses RLS, but RLS bypass
-- and base table GRANTs are two separate things -- service_role was never
-- explicitly granted access to payments (or execute on emails_for_role),
-- since every earlier migration only ever granted authenticated. Same
-- lesson as migration 0011: RLS policies and BYPASSRLS are not a
-- substitute for the underlying grant.

grant select, update on public.payments to service_role;
grant execute on function public.emails_for_role(text) to service_role;

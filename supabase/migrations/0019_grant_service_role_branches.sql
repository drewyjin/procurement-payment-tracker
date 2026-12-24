-- Same reason as 0018 -- the cron route's payments query joins branches(branch_name),
-- so service_role needs a grant on that table too.

grant select on public.branches to service_role;

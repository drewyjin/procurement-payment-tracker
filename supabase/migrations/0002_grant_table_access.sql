-- The RLS policies from migration 0001 control *which rows* are visible.
-- This grants signed-in users permission to touch the table at all —
-- the more basic layer underneath RLS.

grant select, insert, update, delete on public.user_roles to authenticated;
grant select, insert, update, delete on public.branches to authenticated;
grant select, insert, update, delete on public.payment_categories to authenticated;
grant select, insert, update, delete on public.fd_thresholds to authenticated;

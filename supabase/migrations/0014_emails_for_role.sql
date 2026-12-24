-- Email notifications need to look up "who currently has role X" (e.g. the
-- Accountant) regardless of who's signed in and triggering the notification.
-- The existing RLS on user_roles only lets a user see their own row, so a
-- direct select silently returns nothing for anyone but an Admin -- same
-- security-definer pattern as current_user_role() above, but scoped to
-- return only emails for one role, not the whole table.

create function public.emails_for_role(p_role text)
returns setof text
language sql
security definer
stable
as $$
  select email from public.user_roles where role = p_role;
$$;

grant execute on function public.emails_for_role(text) to authenticated;

-- Company Cards are issued per legal entity (e.g. "Northwind Studios
-- Malaysia"), not per country directly -- country is still derivable later
-- via the entity's branches. Constrained to a dropdown of entities already
-- in use elsewhere (Branches, HQ Funding Accounts) rather than free text,
-- which drifts.

alter table public.company_cards add column hq_entity text;

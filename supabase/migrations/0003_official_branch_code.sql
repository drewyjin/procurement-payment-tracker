-- Optional cross-reference to the company's official branch registry.
-- Kept separate from branch_id, which stays
-- permanent once assigned so Payment IDs built from it never need renaming.

alter table public.branches add column official_branch_code text;

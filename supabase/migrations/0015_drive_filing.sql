-- Google Drive document filing. Each branch stores a Drive Folder
-- Link, set once by an Admin. Each payment caches the Drive subfolder Google
-- created for it, so repeated document uploads on the same payment land in
-- the same subfolder instead of creating a new one every time.

alter table public.branches add column drive_folder_link text;
alter table public.payments add column drive_folder_id text;

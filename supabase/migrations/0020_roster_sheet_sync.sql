alter table academies
  add column if not exists roster_sheet_url text,
  add column if not exists roster_sheet_name_col integer,
  add column if not exists roster_sheet_phone_col integer;

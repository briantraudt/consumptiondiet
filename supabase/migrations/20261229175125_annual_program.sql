-- The annual program keeps the existing enrollment/check-in model. No data deletion.
alter table public.prompts drop constraint if exists prompts_day_number_check;
alter table public.prompts add constraint prompts_day_number_check check (day_number between 1 and 365);

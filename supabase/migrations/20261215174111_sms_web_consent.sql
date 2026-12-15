-- Evidence of the initial voluntary adult web opt-in, separate from final SMS YES.
alter table public.users
  add column sms_web_opt_in_at timestamptz,
  add column sms_web_opt_in_version text,
  add constraint users_sms_web_opt_in_pair check (
    (sms_web_opt_in_at is null) = (sms_web_opt_in_version is null)
  );
comment on column public.users.sms_web_opt_in_at is 'Timestamp of latest affirmative website SMS opt-in; not a birth date.';
comment on column public.users.sms_web_opt_in_version is 'Version of the disclosure presented when opting in.';

-- The earlier CI fixture provides public.users.
begin;
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='users' and column_name='sms_web_opt_in_at' and data_type='timestamp with time zone') then
    raise exception 'missing web opt-in timestamp';
  end if;
  if not exists (select 1 from pg_constraint where conname='users_sms_web_opt_in_pair') then
    raise exception 'missing consent pair constraint';
  end if;
end $$;
rollback;

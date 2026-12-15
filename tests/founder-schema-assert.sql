
do $$
declare t text;
begin
  foreach t in array array['founder_messages','founder_video_access','founder_video_verifications','founder_extra_consent','founder_extra_sends'] loop
    if has_table_privilege('anon','public.'||t,'select') or has_table_privilege('authenticated','public.'||t,'select') then
      raise exception 'Unexpected public table access: %',t;
    end if;
    if not has_table_privilege('service_role','public.'||t,'select') then raise exception 'Missing server grant: %',t; end if;
    if not (select relrowsecurity from pg_class where oid=('public.'||t)::regclass) then raise exception 'RLS disabled: %',t; end if;
  end loop;
end $$;
insert into public.users values ('10000000-0000-0000-0000-000000000001');
insert into public.enrollments values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001');
insert into public.founder_extra_consent values ('10000000-0000-0000-0000-000000000001',now());
insert into public.founder_messages(send_date,scope_key,enrollment_id,note) values(current_date,'20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','Keep going.');
insert into public.founder_extra_sends(enrollment_id,send_date) values('20000000-0000-0000-0000-000000000001',current_date);
do $$ begin
  begin
    insert into public.founder_extra_sends(enrollment_id,send_date) values('20000000-0000-0000-0000-000000000001',current_date);
    raise exception 'Duplicate send allowed';
  exception when unique_violation then null;
  end;
end $$;
delete from public.users where id='10000000-0000-0000-0000-000000000001';
do $$ begin
  if exists(select from public.founder_extra_consent) or exists(select from public.founder_messages) or exists(select from public.founder_extra_sends) then raise exception 'Deletion cascade failed'; end if;
end $$;

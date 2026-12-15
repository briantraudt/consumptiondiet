do $$
declare t text;
begin
  foreach t in array array['withings_sessions','withings_connections'] loop
    if has_table_privilege('anon','public.'||t,'select') or has_table_privilege('authenticated','public.'||t,'select') then
      raise exception 'Unexpected public table access: %',t;
    end if;
    if not has_table_privilege('service_role','public.'||t,'select') then raise exception 'Missing server grant: %',t; end if;
    if not (select relrowsecurity from pg_class where oid=('public.'||t)::regclass) then raise exception 'RLS disabled: %',t; end if;
  end loop;
end $$;
insert into public.users values ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002');
insert into public.withings_sessions(token_hash,code_hash,user_id,expires_at)
values(repeat('a',64),repeat('b',64),'10000000-0000-0000-0000-000000000001',now()+interval '30 min');
insert into public.withings_connections(id,user_id,provider_user,token_ciphertext)
values('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','123','test-ciphertext');
do $$ begin
  begin
    insert into public.withings_connections(id,user_id,provider_user,token_ciphertext)
    values('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','123','test-ciphertext');
    raise exception 'Duplicate Withings account allowed';
  exception when unique_violation then null;
  end;
end $$;
delete from public.users where id='10000000-0000-0000-0000-000000000001';
do $$ begin
  if exists(select from public.withings_sessions) or exists(select from public.withings_connections) then raise exception 'Scale deletion cascade failed'; end if;
end $$;

insert into public.prompts(day_number) values (1),(30),(31),(365);
do $$ begin
  begin insert into public.prompts(day_number) values (366); raise exception 'expected check violation';
  exception when check_violation then null; end;
  begin insert into public.prompts(day_number) values (0); raise exception 'expected check violation';
  exception when check_violation then null; end;
end $$;

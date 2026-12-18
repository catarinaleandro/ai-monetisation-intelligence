-- Run as staging administrator AFTER source and hardening scripts.
-- Usage: psql -X -v ON_ERROR_STOP=1 -v viewer_id=<existing staging auth user ID> -v reviewer_id=... -v operator_id=... -v session_id=... 
-- For identity tests create a real staging auth session for the chosen user; the JWT claims below are local test fixtures, not token generation.
begin;
do $$
begin
  if not has_function_privilege('anon','public.ai_monetisation_report(text)','execute') or
     has_function_privilege('anon','public.ai_monetisation_workflow_secure(text,boolean,text,jsonb)','execute') or
     has_function_privilege('anon','public.ai_monetisation_action_secure(text,text,jsonb)','execute') or
     has_function_privilege('anon','public.ai_monetisation_records_secure(date,text,text,text,text,integer,text)','execute') then
      raise exception 'Anonymous execution still granted';
  end if;
  if has_function_privilege('authenticated','public.ai_monetisation_workflow(text,uuid,text,jsonb)','execute') or
     has_function_privilege('authenticated','public.ai_monetisation_session3_action(text,text,jsonb)','execute') or
     has_function_privilege('authenticated','dashboard_workflow.synthetic_account_records(date,text,text,text,text,integer,text,integer)','execute') then
      raise exception 'Legacy bypass still granted';
  end if;
  if has_table_privilege('authenticated','dashboard_workflow.members','INSERT,UPDATE,DELETE') or
     has_table_privilege('authenticated','dashboard_workflow.operation_keys','SELECT') or
     has_table_privilege('authenticated','dashboard_workflow.routing_audit','INSERT,UPDATE,DELETE') then
      raise exception 'Restricted table accessible';
  end if;
  if exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
             where n.nspname='dashboard_workflow' and c.relkind='r' and not c.relrowsecurity) then
      raise exception 'RLS missing';
  end if;
  if not exists(select 1 from dashboard_workflow.report_snapshots where report='dashboard'
      and payload->>'synthetic'='true' and refreshed_at>now()-interval '30 minutes') then
      raise exception 'Fresh dashboard snapshot missing';
  end if;
end $$;
set local role anon;
do $$
begin
  if (public.ai_monetisation_report('dashboard')->>'synthetic') is distinct from 'true' then
    raise exception 'Anonymous synthetic report unavailable';
  end if;
  begin
    perform public.ai_monetisation_records_secure(null,'','','','cost',1,'');
    raise exception 'Anonymous record access unexpectedly succeeded';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{}',true);
do $$
begin
  begin
    perform public.ai_monetisation_records_secure(null,'','','','cost',1,'');
    raise exception 'Records unexpectedly succeeded without member';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;

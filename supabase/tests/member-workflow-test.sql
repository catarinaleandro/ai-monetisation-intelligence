-- STAGING ONLY: supply a real test user's UUID and that user's active Supabase session UUID.
-- psql -X -v ON_ERROR_STOP=1 -v user_id=... -v session_id=... -f member-workflow-test.sql
-- All changes (including temporary role and secret digests) roll back.
begin;
insert into dashboard_workflow.members(user_id,role) values (:'user_id'::uuid,'viewer')
on conflict(user_id) do update set role=excluded.role;
insert into dashboard_workflow.operation_keys(purpose,digest) values
 ('workflow',encode(sha256(convert_to(repeat('a',64),'UTF8')),'hex')),
 ('actions',encode(sha256(convert_to(repeat('b',64),'UTF8')),'hex'))
on conflict(purpose) do update set digest=excluded.digest;
select set_config('request.jwt.claims',jsonb_build_object('sub',:'user_id','session_id',:'session_id','role','authenticated','is_anonymous',false)::text,true);
select set_config('testing.marker',encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex'),true);
select set_config('testing.scope',(select jsonb_build_object('month',r->>'month','plan',r->>'planId','segment',r->>'segment')::text
 from dashboard_workflow.report_snapshots s,lateral jsonb_array_elements(s.payload->'rows') r where s.report='dashboard' limit 1),true);
set local role authenticated;
do $$
begin
 if public.ai_monetisation_access()->>'role'<>'viewer' then raise exception 'Viewer not recognized'; end if;
 if public.ai_monetisation_report('dashboard')->>'synthetic'<>'true' then raise exception 'Report missing'; end if;
 begin
   perform public.ai_monetisation_records_secure(null,'','','','cost',1,'');
   raise exception 'Viewer obtained records';
 exception when insufficient_privilege then null; end;
 begin
   perform public.ai_monetisation_workflow_secure(repeat('a',64),false,'read',jsonb_build_object('scopeKey',repeat('1',64)));
   raise exception 'Viewer used workflow';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
update dashboard_workflow.members set role='operator' where user_id=:'user_id'::uuid;
set local role authenticated;
do $$
declare r jsonb; scope jsonb := current_setting('testing.scope')::jsonb;
  marker text := current_setting('testing.marker');
  k text := repeat('b',64); ref text := 'https://trello.com/c/test-only';
  prop_id text; v int; share int; proposal_scope text := current_setting('testing.marker');
begin
  begin
    perform public.ai_monetisation_action_secure(repeat('a',64),'authorize','{}');
    raise exception 'Wrong operation key accepted';
  exception when insufficient_privilege then null; end;
  r:=public.ai_monetisation_workflow_secure(repeat('a',64),false,'propose',
    jsonb_build_object('scopeKey',proposal_scope,'scopeLabel','Staging test','action','task','title','Staging test','draft','Rollback-only test'));
  prop_id:=r->'proposal'->>'id';
  if prop_id is null then raise exception 'Proposal not created'; end if;
  r:=public.ai_monetisation_workflow_secure(repeat('a',64),false,'decide',
    jsonb_build_object('id',prop_id,'decision','approved','reviewer','Spoofed reviewer'));
  if r->'proposal'->>'reviewer' is distinct from auth.uid()::text or
     r->'proposal'->>'reviewer_id' is distinct from auth.uid()::text then raise exception 'Reviewer identity incorrect'; end if;

  r:=public.ai_monetisation_action_secure(k,'read',scope);
  v:=(r->>'version')::int;
  share:=case when (r->>'share')::int=77 then 78 else 77 end;
  r:=public.ai_monetisation_action_secure(k,'save',scope||jsonb_build_object('share',share,'version',v,'reason','Staging-only rollback test'));
  if r->>'version' is distinct from (v+1)::text then raise exception 'Routing change failed'; end if;
  r:=public.ai_monetisation_action_secure(k,'save',scope||jsonb_build_object('share',share+1,'version',v,'reason','Stale concurrent update'));
  if r->>'conflict' is distinct from 'true' then raise exception 'Stale update accepted'; end if;

  r:=public.ai_monetisation_action_secure(k,'reserve',jsonb_build_object('marker',marker,'destination','Staging test only'));
  if r->>'reserved' is distinct from 'true' then raise exception 'Initial reservation failed'; end if;
  r:=public.ai_monetisation_action_secure(k,'reserve',jsonb_build_object('marker',marker,'destination','Staging test only'));
  if r->>'reserved' is distinct from 'false' then raise exception 'Duplicate reservation'; end if;
  perform public.ai_monetisation_action_secure(k,'uncertain',jsonb_build_object('marker',marker));
  r:=public.ai_monetisation_action_secure(k,'reserve',jsonb_build_object('marker',marker,'destination','Staging test only'));
  if r->>'state' is distinct from 'uncertain' or r->>'reserved' is distinct from 'false' then raise exception 'Uncertain receipt retried'; end if;
  r:=public.ai_monetisation_action_secure(k,'finish',jsonb_build_object('marker',marker,'url',ref));
  if r->>'completed' is distinct from 'true' then raise exception 'Reconciliation failed'; end if;
end $$;
reset role;
do $$
begin
 if not exists(select 1 from dashboard_workflow.routing_audit where actor_id=(current_setting('request.jwt.claims')::jsonb->>'sub')::uuid
  and new_value->>'reason'='Staging-only rollback test') then raise exception 'Routing audit missing'; end if;
 if (select count(*) from dashboard_workflow.action_receipt_events where marker=current_setting('testing.marker'))<>3 then
  raise exception 'Receipt transition audit missing'; end if;
end $$;
rollback;

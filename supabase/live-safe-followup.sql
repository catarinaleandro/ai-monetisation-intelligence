-- Applied and verified in the live project on 15 Dec 2026.
-- Historical migration record; do not reapply blindly.
begin;
set local lock_timeout = '5s';
alter table dashboard_workflow.selection_assessments add constraint ami_assessment_owner_unique unique (owner_digest);
create or replace function public.ai_monetisation_save_assessment(p_record jsonb) returns uuid language plpgsql security invoker set search_path = '' as $$
declare saved dashboard_workflow.selection_assessments%rowtype;
begin
 insert into dashboard_workflow.selection_assessments(owner_digest,source_record_id,status,rule_id,reason,question)
 values(p_record->>'ownerDigest',p_record->>'sourceRecordId',p_record->>'status',p_record->>'ruleId',p_record->>'reason',p_record->>'question')
 on conflict(owner_digest) do nothing returning * into saved;
 if found then return saved.id; end if;
 select * into strict saved from dashboard_workflow.selection_assessments where owner_digest=p_record->>'ownerDigest';
 if row(saved.source_record_id,saved.status,saved.rule_id,saved.reason,saved.question) is distinct from row(p_record->>'sourceRecordId',p_record->>'status',p_record->>'ruleId',p_record->>'reason',p_record->>'question') then
  raise exception 'Assessment retry conflicts with original submission' using errcode='23505';
 end if;
 return saved.id;
end; $$;
create function dashboard_workflow.validate_routing_domain() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 if new.plan <> '' and not exists(select 1 from raw.plans where plan_id = new.plan) then raise exception 'Unknown routing plan' using errcode='23514'; end if;
 if new.segment <> '' and not exists(select 1 from raw.customers where segment = new.segment) then raise exception 'Unknown routing segment' using errcode='23514'; end if;
 return new;
end; $$;
revoke all on function dashboard_workflow.validate_routing_domain() from public,anon,authenticated,service_role;
create trigger ami_validate_routing_domain before insert or update on dashboard_workflow.session3_routing_assumptions for each row execute function dashboard_workflow.validate_routing_domain();
create trigger ami_legacy_receipt_audit after insert or update or delete on dashboard_workflow.session3_action_receipts for each row execute function dashboard_workflow.audit_legacy_change();
do $$ declare payload jsonb; a uuid; b uuid; begin
 begin
 payload := jsonb_build_object('ownerDigest',replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''),'sourceRecordId','migration-test','status','ready','ruleId','R1','reason','rollback-only test');
 a := public.ai_monetisation_save_assessment(payload); b := public.ai_monetisation_save_assessment(payload);
 if a is distinct from b then raise exception 'Retry test failed'; end if;
 begin perform public.ai_monetisation_save_assessment(payload||jsonb_build_object('reason','different')); raise exception 'Conflict not rejected'; exception when unique_violation then null; end;
 raise sqlstate 'ZX001'; exception when sqlstate 'ZX001' then null; end;
 begin update dashboard_workflow.session3_routing_assumptions set plan='__invalid_plan__' where ctid=(select ctid from dashboard_workflow.session3_routing_assumptions limit 1); if found then raise exception 'Invalid routing plan not rejected'; end if; exception when check_violation then null; end;
end $$;
commit;

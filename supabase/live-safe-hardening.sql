-- Live-safe hardening applied to AI Monetisation Intelligence on 2026-12-15.
-- Historical record; already applied and verified on that project. Do not run twice.
-- Separate from the untested, coordinated authentication cutover in production-hardening.sql.

do $hardening$
declare dashboard_before text; conversion_before text;
begin
  perform set_config('lock_timeout','5s',true);
  dashboard_before := md5(public.ai_monetisation_dashboard_v2()::text);
  conversion_before := md5(public.ai_monetisation_conversion()::text);
  alter table raw.allowance_events enable row level security;
  alter table raw.customers enable row level security;
  alter table raw.models enable row level security;
  alter table raw.monthly_usage enable row level security;
  alter table raw.plans enable row level security;
  alter table raw.subscriptions enable row level security;
  alter table analytics.dataset_metadata enable row level security;
  if dashboard_before is distinct from md5(public.ai_monetisation_dashboard_v2()::text)
      or conversion_before is distinct from md5(public.ai_monetisation_conversion()::text)
  then raise exception 'Dashboard results changed; rolling back RLS changes'; end if;
end $hardening$;

do $integrity$
begin
  perform set_config('lock_timeout','5s',true);
  alter table raw.monthly_usage add constraint ami_usage_month_start
    check (usage_month is not null and extract(day from usage_month)=1);
  alter table raw.subscriptions add constraint ami_subscription_valid_interval
    check (started_on is not null and (ended_on is null or ended_on>started_on));
end $integrity$;

do $legacy$
begin
  revoke execute on function public.ai_monetisation_overview() from public,anon,authenticated;
  revoke execute on function public.ai_monetisation_dashboard() from public,anon,authenticated;
  if not has_function_privilege('anon','public.ai_monetisation_dashboard_v2()','execute')
      or not has_function_privilege('anon','public.ai_monetisation_conversion()','execute')
  then raise exception 'Current dashboard access changed, rollback'; end if;
end $legacy$;

begin;
set local lock_timeout='5s';
alter table dashboard_workflow.proposals add constraint ami_proposal_decision_consistency
  check ((status='pending' and reviewer is null and decided_at is null)
      or (status in ('approved','rejected') and reviewer is not null and btrim(reviewer)<>'' and decided_at is not null));
alter table dashboard_workflow.session3_routing_assumptions add constraint ami_routing_month_start
  check (extract(day from month)=1);

create table dashboard_workflow.legacy_change_audit (
  id bigint generated always as identity primary key,
  changed_at timestamptz not null default now(),
  source_table text not null,
  operation text not null check(operation in ('INSERT','UPDATE','DELETE')),
  authenticated_actor uuid,
  database_executor text not null,
  previous_value jsonb,
  new_value jsonb
);
alter table dashboard_workflow.legacy_change_audit enable row level security;
revoke all on dashboard_workflow.legacy_change_audit from public,anon,authenticated,service_role;
create function dashboard_workflow.audit_legacy_change() returns trigger
language plpgsql security invoker set search_path='' as $audit$
begin
  insert into dashboard_workflow.legacy_change_audit
    (source_table,operation,authenticated_actor,database_executor,previous_value,new_value)
  values(tg_table_name,tg_op,auth.uid(),current_user,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) else null end);
  if tg_op='DELETE' then return old; end if;
  return new;
end $audit$;
revoke execute on function dashboard_workflow.audit_legacy_change() from public,anon,authenticated,service_role;
create trigger ami_legacy_routing_audit after insert or update or delete
  on dashboard_workflow.session3_routing_assumptions for each row execute function dashboard_workflow.audit_legacy_change();
create trigger ami_legacy_proposal_audit after insert or update or delete
  on dashboard_workflow.proposals for each row execute function dashboard_workflow.audit_legacy_change();
commit;

-- Read-only verification
select n.nspname,c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('raw','analytics','dashboard_workflow','public') and c.relkind in ('r','p') order by 1,2;
select conname,convalidated from pg_constraint where conname in ('ami_usage_month_start','ami_subscription_valid_interval','ami_proposal_decision_consistency','ami_routing_month_start');

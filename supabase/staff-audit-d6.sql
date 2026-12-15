-- Apply only after matching app deployed and staff sign-in verified.
-- The private members table and staff_actor functions were already applied separately to live.
begin;
create function dashboard_workflow.require_audited_staff()
returns trigger language plpgsql security invoker set search_path='' as $$
declare actor uuid := dashboard_workflow.staff_actor();
  workspace uuid;
begin
  if tg_table_name='proposals' then
    if tg_op='DELETE' then workspace:=old.browser_id; else workspace:=new.browser_id; end if;
    if workspace not in (md5(actor::text||':live')::uuid,md5(actor::text||':demo')::uuid)
      then raise exception 'Staff workspace mismatch' using errcode='42501'; end if;
    if tg_op='UPDATE' and new.browser_id is distinct from old.browser_id then raise exception 'Workspace cannot change' using errcode='42501'; end if;
    if tg_op <> 'DELETE' and new.status <> 'pending' then new.reviewer:=actor::text; end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function dashboard_workflow.require_audited_staff() from public,anon,authenticated,service_role;
create trigger ami_require_routing_staff before insert or update or delete on dashboard_workflow.session3_routing_assumptions for each row execute function dashboard_workflow.require_audited_staff();
create trigger ami_require_proposal_staff before insert or update or delete on dashboard_workflow.proposals for each row execute function dashboard_workflow.require_audited_staff();
create trigger ami_require_receipt_staff before insert or update or delete on dashboard_workflow.session3_action_receipts for each row execute function dashboard_workflow.require_audited_staff();
commit;

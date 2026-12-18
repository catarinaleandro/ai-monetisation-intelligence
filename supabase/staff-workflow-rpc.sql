-- Applied to live Supabase after verified staff sign-in.
-- Preserves workflow server-key digest check; requires verified staff workspace for every operation.
CREATE OR REPLACE FUNCTION public.ai_monetisation_workflow(p_key text, p_browser uuid, p_operation text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := dashboard_workflow.staff_actor();
  proposal dashboard_workflow.proposals%rowtype;
  scope_key text := p_payload->>'scopeKey';
begin
  if p_browser is null or p_browser not in (md5(actor::text||':live')::uuid,md5(actor::text||':demo')::uuid) or
    not exists (select 1 from dashboard_workflow.server_key
      where digest = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')) then
    raise exception 'Workflow access denied' using errcode = '42501';
  end if;

  if p_operation in ('read', 'propose') then
    if p_operation = 'propose' then
      insert into dashboard_workflow.proposals (browser_id, scope_key, scope_label, action, title, draft)
      values (p_browser, scope_key, p_payload->>'scopeLabel', p_payload->>'action', p_payload->>'title', p_payload->>'draft')
      on conflict on constraint proposals_browser_id_scope_key_key do nothing;
    end if;
    select p.* into proposal from dashboard_workflow.proposals p
    where p.browser_id = p_browser and p.scope_key = p_payload->>'scopeKey';
  elsif p_operation = 'decide' then
    if p_payload->>'decision' not in ('approved', 'rejected') or
      coalesce(char_length(btrim(p_payload->>'reviewer')), 0) not between 2 and 80 then
      raise exception 'Invalid decision' using errcode = '22023';
    end if;

    update dashboard_workflow.proposals p set
      status = p_payload->>'decision', reviewer = btrim(p_payload->>'reviewer'), decided_at = now()
    where p.id = (p_payload->>'id')::uuid and p.browser_id = p_browser and p.status = 'pending'
    returning p.* into proposal;

    if found then
      if proposal.status = 'approved' then
        insert into dashboard_workflow.deliveries (proposal_id) values (proposal.id);
      end if;
    else
      select p.* into proposal from dashboard_workflow.proposals p
      where p.id = (p_payload->>'id')::uuid and p.browser_id = p_browser;
      if not found or proposal.status is distinct from p_payload->>'decision' then
        return jsonb_build_object('conflict', true);
      end if;
    end if;
  else
    raise exception 'Invalid operation' using errcode = '22023';
  end if;

  return jsonb_build_object(
    'proposal', case when proposal.id is null then null else
      to_jsonb(proposal) - 'browser_id' - 'scope_key' end,
    'deliveries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'action', p.action, 'title', p.title, 'draft', p.draft, 'arrived_at', d.arrived_at
      ) order by d.arrived_at desc)
      from (select d.* from dashboard_workflow.deliveries d
        join dashboard_workflow.proposals p on p.id = d.proposal_id
        where p.browser_id = p_browser order by d.arrived_at desc limit 20) d
      join dashboard_workflow.proposals p on p.id = d.proposal_id
    ), '[]'::jsonb),
    'audit', coalesce((
      select jsonb_agg(to_jsonb(p) order by p.decided_at desc)
      from (select p.id, p.scope_label, p.action, p.title, p.status, p.reviewer, p.decided_at
        from dashboard_workflow.proposals p where p.browser_id = p_browser and p.decided_at is not null
        order by p.decided_at desc limit 20) p
    ), '[]'::jsonb)
  );
end;
$function$
;
revoke execute on function public.ai_monetisation_workflow(text,uuid,text,jsonb) from public, anon, service_role;
grant execute on function public.ai_monetisation_workflow(text,uuid,text,jsonb) to authenticated;

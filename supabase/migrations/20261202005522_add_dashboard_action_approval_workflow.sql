create schema dashboard_workflow;
revoke all on schema dashboard_workflow from public, anon, authenticated;

create table dashboard_workflow.server_key (
  singleton boolean primary key check (singleton),
  digest text not null check (digest ~ '^[0-9a-f]{64}$')
);

create table dashboard_workflow.proposals (
  id uuid primary key default gen_random_uuid(),
  browser_id uuid not null,
  scope_key text not null,
  scope_label text not null,
  action text not null check (action in ('task', 'data_issue')),
  title text not null check (char_length(title) between 1 and 100),
  draft text not null check (char_length(draft) between 1 and 600),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewer text,
  decided_at timestamptz,
  unique (browser_id, scope_key)
);

create table dashboard_workflow.deliveries (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null unique references dashboard_workflow.proposals (id),
  arrived_at timestamptz not null default now()
);

alter table dashboard_workflow.server_key enable row level security;
alter table dashboard_workflow.proposals enable row level security;
alter table dashboard_workflow.deliveries enable row level security;

create function public.ai_monetisation_workflow(p_key text, p_browser uuid, p_operation text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  proposal dashboard_workflow.proposals%rowtype;
  scope_key text := p_payload->>'scopeKey';
begin
  if p_browser is null or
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
$$;

revoke all on function public.ai_monetisation_workflow(text, uuid, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.ai_monetisation_workflow(text, uuid, text, jsonb) to anon;

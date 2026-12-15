-- Reviewed upgrade script. Run as database administrator in staging first.
-- Do not run until source_schema_preflight.sql and the rollout checklist pass.
begin;

create table dashboard_workflow.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('viewer','reviewer','operator','auditor')),
  created_at timestamptz not null default now()
);
create table dashboard_workflow.operation_keys (
  purpose text primary key check (purpose in ('workflow','actions')),
  digest text not null check (digest ~ '^[a-f0-9]{64}$')
);
create table dashboard_workflow.request_quota (
  actor uuid not null, operation text not null, minute timestamptz not null,
  calls integer not null check (calls > 0),
  primary key(actor,operation,minute)
);
create index request_quota_minute on dashboard_workflow.request_quota(minute);
alter table dashboard_workflow.members enable row level security;
alter table dashboard_workflow.operation_keys enable row level security;
alter table dashboard_workflow.request_quota enable row level security;

create function dashboard_workflow.require_member(p_roles text[], p_operation text, p_limit int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  bucket timestamptz := date_trunc('minute', statement_timestamp());
  used int;
begin
  if actor_id is null or not exists (
    select 1 from dashboard_workflow.members m
    join auth.users u on u.id=m.user_id
    where m.user_id=actor_id and m.role=any(p_roles)
      and coalesce(auth.jwt()->>'is_anonymous','false')='false'
      and exists (select 1 from auth.sessions sess where sess.user_id=actor_id
        and sess.id::text=auth.jwt()->>'session_id')
  ) then raise exception 'Access denied' using errcode='42501'; end if;
  insert into dashboard_workflow.request_quota(actor,operation,minute,calls)
    values(actor_id,p_operation,bucket,1)
    on conflict (actor,operation,minute) do update set calls=dashboard_workflow.request_quota.calls+1
    returning calls into used;
  if used > p_limit then raise sqlstate 'PT429' using message='Request quota exceeded'; end if;
  return actor_id;
end $$;

create function dashboard_workflow.require_key(p_key text,p_purpose text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if p_key is null or length(p_key) <> 64 or p_key !~ '^[a-f0-9]{64}$'
    or not exists (select 1 from dashboard_workflow.operation_keys
      where purpose=p_purpose and digest=encode(sha256(convert_to(p_key,'UTF8')),'hex'))
    then raise exception 'Access denied' using errcode='42501'; end if;
end $$;

create function dashboard_workflow.access_secure()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid; member_role text;
begin
  actor:=dashboard_workflow.require_member(array['viewer','reviewer','operator','auditor'],'access',120);
  select role into member_role from dashboard_workflow.members where user_id=actor;
  return jsonb_build_object('userId',actor,'role',member_role);
end $$;
create function public.ai_monetisation_access()
returns jsonb language sql security invoker set search_path = '' as $$
  select dashboard_workflow.access_secure()
$$;

-- Revoke legacy callable entrypoints; retain implementations only in private schema.
revoke all on function public.ai_monetisation_overview() from public, anon, authenticated, service_role;
revoke all on function public.ai_monetisation_dashboard() from public, anon, authenticated, service_role;
revoke all on function public.ai_monetisation_dashboard_v2() from public, anon, authenticated, service_role;
revoke all on function public.ai_monetisation_conversion() from public, anon, authenticated, service_role;
revoke all on function public.ai_monetisation_account_records(text,date,text,text,text,text,integer,text) from public, anon, authenticated, service_role;
revoke all on function public.ai_monetisation_workflow(text,uuid,text,jsonb) from public, anon, authenticated, service_role;
revoke all on function public.ai_monetisation_session3_action(text,text,jsonb) from public, anon, authenticated, service_role;
alter function public.ai_monetisation_dashboard_v2() set schema dashboard_workflow;
alter function public.ai_monetisation_conversion() set schema dashboard_workflow;

-- Optional legacy integrations were not present in the audited repository.
-- Disable their service-role RPC access if deployed; never drop existing records.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in
      ('ai_monetisation_visitor_log','ai_monetisation_save_assessment','ai_monetisation_read_assessment')
  loop execute format('revoke all on function %s from public, anon, authenticated, service_role',f); end loop;
end $$;

-- Store the expensive full-report computation outside the request path.
create table dashboard_workflow.report_snapshots (
  report text primary key check (report in ('dashboard','conversion')),
  payload jsonb not null check ((payload->>'synthetic') is not distinct from 'true'),
  refreshed_at timestamptz not null default now()
);
alter table dashboard_workflow.report_snapshots enable row level security;

create function dashboard_workflow.refresh_reports()
returns void language plpgsql security invoker set search_path = '' as $$
declare d jsonb; c jsonb;
begin
  if not pg_try_advisory_xact_lock(58254301) then return; end if;
  d := dashboard_workflow.ai_monetisation_dashboard_v2();
  c := dashboard_workflow.ai_monetisation_conversion();
  if d->>'synthetic' is distinct from 'true' or c->>'synthetic' is distinct from 'true'
    or jsonb_typeof(d->'rows') is distinct from 'array' or jsonb_typeof(c->'rows') is distinct from 'array'
    then raise exception 'Invalid synthetic report'; end if;
  insert into dashboard_workflow.report_snapshots(report,payload,refreshed_at)
    values ('dashboard',d,now()),('conversion',c,now())
    on conflict(report) do update set payload=excluded.payload,refreshed_at=excluded.refreshed_at;
  delete from dashboard_workflow.request_quota where minute < now()-interval '2 days';
end $$;

create function dashboard_workflow.get_report(p_report text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  -- Public synthetic aggregate only; never returns individual accounts.
  if p_report not in ('dashboard','conversion') then raise exception 'Unknown report'; end if;
  select payload || jsonb_build_object('refreshedAt',refreshed_at) into result
    from dashboard_workflow.report_snapshots where report=p_report and refreshed_at>now()-interval '30 minutes';
  if result is null then raise sqlstate 'PT503' using message='Report snapshot unavailable or stale'; end if;
  return result;
end $$;

create function public.ai_monetisation_report(p_report text)
returns jsonb language sql security invoker set search_path = '' as $$
  select dashboard_workflow.get_report(p_report)
$$;

create function dashboard_workflow.get_records(
  p_month date,p_plan text,p_segment text,p_search text,p_order text,p_page int,p_account text
) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform dashboard_workflow.require_member(array['auditor','operator'],'records',15);
  -- At most four expensive record queries may run concurrently; return quickly when busy.
  if not (pg_try_advisory_xact_lock(58254311) or pg_try_advisory_xact_lock(58254312)
      or pg_try_advisory_xact_lock(58254313) or pg_try_advisory_xact_lock(58254314))
    then raise sqlstate 'PT429' using message='Record explorer busy'; end if;
  if p_month is not null and extract(day from p_month)<>1 then raise exception 'Invalid month' using errcode='22023'; end if;
  if coalesce(p_order,'') not in ('cost','requests','account') or p_page is null or p_page not between 1 and 1000
    or length(coalesce(p_search,''))>64 or length(coalesce(p_account,''))>64
    or length(coalesce(p_plan,''))>32 or length(coalesce(p_segment,''))>48
    then raise exception 'Invalid record filter' using errcode='22023'; end if;
  return dashboard_workflow.synthetic_account_records(p_month,p_plan,p_segment,p_search,p_order,p_page,p_account,25);
end $$;

create function public.ai_monetisation_records_secure(
  p_month date,p_plan text,p_segment text,p_search text,p_order text,p_page int,p_account text
) returns jsonb language sql security invoker set search_path = '' as $$
  select dashboard_workflow.get_records(p_month,p_plan,p_segment,p_search,p_order,p_page,p_account)
$$;

alter table dashboard_workflow.proposals add column reviewer_id uuid;
-- Existing browser-entered decisions deliberately retain null reviewer_id;
-- do not misrepresent them as authenticated. New decisions must have an actor.
create function dashboard_workflow.attach_reviewer()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if old.status='pending' and new.status<>'pending' then
    new.reviewer_id:=auth.uid();
    if new.reviewer_id is null then raise exception 'Authenticated reviewer required' using errcode='42501'; end if;
    new.reviewer:=new.reviewer_id::text;
  end if;
  return new;
end $$;
create trigger attach_reviewer before update on dashboard_workflow.proposals
  for each row execute function dashboard_workflow.attach_reviewer();

create function dashboard_workflow.workflow_secure(p_key text, p_demo boolean, p_operation text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  proposal dashboard_workflow.proposals%rowtype;
  actor_id uuid;
  p_browser uuid;
  scope_key text := p_payload->>'scopeKey';
begin
  actor_id := dashboard_workflow.require_member(array['reviewer','operator'],'workflow',30);
  perform dashboard_workflow.require_key(p_key,'workflow');
  p_browser := md5(actor_id::text || case when p_demo then ':demo' else ':live' end)::uuid;
  if jsonb_typeof(p_payload) is distinct from 'object' or pg_column_size(p_payload)>8192 then
    raise exception 'Invalid workflow payload' using errcode='22023';
  end if;
  if p_operation in ('read','propose') and (scope_key is null or scope_key !~ '^[a-f0-9]{64}$') then
    raise exception 'Invalid scope' using errcode='22023';
  end if;
  if p_operation='propose' and coalesce(length(p_payload->>'scopeLabel'),0) not between 1 and 200 then
    raise exception 'Invalid scope label' using errcode='22023';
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
    if coalesce(p_payload->>'decision','') not in ('approved','rejected') then
      raise exception 'Invalid decision' using errcode = '22023';
    end if;

    update dashboard_workflow.proposals p set
      status = p_payload->>'decision', reviewer = actor_id::text, decided_at = now()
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
      from (select p.id, p.scope_label, p.action, p.title, p.status, p.reviewer, p.reviewer_id, p.decided_at
        from dashboard_workflow.proposals p where p.browser_id = p_browser and p.decided_at is not null
        order by p.decided_at desc limit 20) p
    ), '[]'::jsonb)
  );
end;
$$;

create function public.ai_monetisation_workflow_secure(p_key text,p_demo boolean,p_operation text,p_payload jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select dashboard_workflow.workflow_secure(p_key,p_demo,p_operation,p_payload)
$$;

-- Append-only audit of every committed routing change, including before/after.
create table dashboard_workflow.routing_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null, changed_at timestamptz not null default now(),
  previous_value jsonb, new_value jsonb not null
);
alter table dashboard_workflow.routing_audit enable row level security;
create function dashboard_workflow.audit_routing()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authenticated actor required' using errcode='42501'; end if;
  insert into dashboard_workflow.routing_audit(actor_id,previous_value,new_value)
  values(auth.uid(),case when tg_op='UPDATE' then to_jsonb(old) else null end,to_jsonb(new));
  return new;
end $$;
create trigger routing_audit after insert or update on dashboard_workflow.session3_routing_assumptions
  for each row execute function dashboard_workflow.audit_routing();

-- Keep uncertain receipts and every transition; never retry an unknown outcome automatically.
alter table dashboard_workflow.session3_action_receipts
  add column actor_id uuid,
  add column state text not null default 'uncertain' check (state in ('pending','completed','failed','uncertain')),
  add column updated_at timestamptz not null default now(),
  add column attempts integer not null default 1 check (attempts>0);
update dashboard_workflow.session3_action_receipts set state='completed' where published_url is not null;
create table dashboard_workflow.action_receipt_events (
  id bigint generated always as identity primary key,
  marker text not null references dashboard_workflow.session3_action_receipts(marker),
  actor_id uuid not null, state text not null, occurred_at timestamptz not null default now(),
  detail jsonb not null
);
alter table dashboard_workflow.action_receipt_events enable row level security;

create function dashboard_workflow.audit_receipt()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  insert into dashboard_workflow.action_receipt_events(marker,actor_id,state,detail)
    values(new.marker,auth.uid(),new.state,to_jsonb(new));
  return new;
end $$;
create trigger receipt_audit after insert or update on dashboard_workflow.session3_action_receipts
  for each row execute function dashboard_workflow.audit_receipt();

create function dashboard_workflow.action_secure(p_key text, p_operation text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  actor_id uuid;
  v_month date;
  v_plan text;
  v_segment text;
  v_share integer;
  v_version integer;
  v_reason text;
  v_marker text;
  assumption dashboard_workflow.session3_routing_assumptions%rowtype;
  receipt dashboard_workflow.session3_action_receipts%rowtype;
begin
  actor_id := dashboard_workflow.require_member(array['operator'],'action',30);
  perform dashboard_workflow.require_key(p_key,'actions');
  if jsonb_typeof(p_payload) is distinct from 'object' or pg_column_size(p_payload)>8192 then
    raise exception 'Invalid action payload' using errcode='22023';
  end if;
  if p_operation='authorize' then return jsonb_build_object('authorized',true); end if;

  if p_operation in ('read', 'save') then
    v_month := (p_payload->>'month')::date;
    v_plan := coalesce(p_payload->>'plan', '');
    v_segment := coalesce(p_payload->>'segment', '');
    if v_month is null or extract(day from v_month) <> 1 or char_length(v_plan)>100 or char_length(v_segment)>100 then
      raise exception 'Invalid routing scope' using errcode = '22023';
    end if;
    if not exists (
      select 1 from dashboard_workflow.report_snapshots s,
      lateral jsonb_array_elements(s.payload->'rows') r
      where s.report='dashboard' and s.refreshed_at>now()-interval '30 minutes' and r->>'month'=v_month::text
        and (v_plan='' or r->>'planId'=v_plan) and (v_segment='' or r->>'segment'=v_segment)
    ) then raise exception 'Unknown or stale reporting scope' using errcode='22023'; end if;
    if p_operation = 'save' then
      v_share := (p_payload->>'share')::integer;
      v_version := (p_payload->>'version')::integer;
      v_reason := btrim(p_payload->>'reason');
      if v_share is null or v_share not between 0 and 100 or v_version is null or v_version < 0
          or v_reason is null or char_length(v_reason) not between 10 and 500 then
        raise exception 'Invalid routing assumption' using errcode = '22023';
      end if;
      if v_version = 0 and v_share <> 10 then
        insert into dashboard_workflow.session3_routing_assumptions
          (month,plan,segment,share,previous_share,reason,version)
        values (v_month,v_plan,v_segment,v_share,10,v_reason,1)
        on conflict do nothing returning * into assumption;
      elsif v_version > 0 then
        update dashboard_workflow.session3_routing_assumptions as a
          set previous_share=a.share, share=v_share, reason=v_reason, version=a.version+1, saved_at=now()
          where a.month=v_month and a.plan=v_plan and a.segment=v_segment and a.version=v_version and a.share<>v_share
          returning a.* into assumption;
      end if;
      if assumption.version is null then return jsonb_build_object('conflict',true); end if;
    else
      select a.* into assumption from dashboard_workflow.session3_routing_assumptions a
       where a.month=v_month and a.plan=v_plan and a.segment=v_segment;
    end if;
    return jsonb_build_object('share',coalesce(assumption.share,10),'version',coalesce(assumption.version,0),
      'savedAt',assumption.saved_at,'previousShare',assumption.previous_share);
  end if;

  v_marker := p_payload->>'marker';
  if v_marker is null or v_marker !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid action marker' using errcode = '22023';
  end if;
  if p_operation = 'reserve' then
    if coalesce(length(p_payload->>'destination'),0) not between 1 and 200 then
      raise exception 'Invalid destination' using errcode='22023'; end if;
    insert into dashboard_workflow.session3_action_receipts(marker,destination,actor_id,state)
      values(v_marker,p_payload->>'destination',actor_id,'pending')
      on conflict do nothing returning * into receipt;
    if found then return jsonb_build_object('reserved',true,'state','pending'); end if;
    select * into receipt from dashboard_workflow.session3_action_receipts where marker=v_marker for update;
    if receipt.actor_id is distinct from actor_id or receipt.destination is distinct from p_payload->>'destination' then
      return jsonb_build_object('reserved',false,'state','conflict'); end if;
    if receipt.state='failed' then
      update dashboard_workflow.session3_action_receipts set state='pending',attempts=attempts+1,updated_at=now()
        where marker=v_marker;
      return jsonb_build_object('reserved',true,'state','pending');
    end if;
    if receipt.state='pending' and receipt.updated_at < now()-interval '60 seconds' then
      update dashboard_workflow.session3_action_receipts set state='uncertain',updated_at=now()
        where marker=v_marker returning * into receipt;
    end if;
    return jsonb_build_object('reserved',false,'state',receipt.state,'url',receipt.published_url);
  elsif p_operation in ('finish','reject','uncertain') then
    select * into receipt from dashboard_workflow.session3_action_receipts where marker=v_marker for update;
    if not found or receipt.actor_id is distinct from actor_id then raise exception 'Receipt access denied' using errcode='42501'; end if;
    if p_operation='finish' then
      if coalesce(length(p_payload->>'url'),0) not between 1 and 2000 or p_payload->>'url' !~ '^https://(trello[.]com/c/|github[.]com/catarinaleandro/ai-monetisation-intelligence/issues/)' then
        raise exception 'Invalid destination URL' using errcode='22023'; end if;
      if receipt.state='completed' and receipt.published_url=p_payload->>'url' then return jsonb_build_object('completed',true); end if;
      if receipt.state not in ('pending','uncertain') then raise exception 'Invalid receipt state'; end if;
      update dashboard_workflow.session3_action_receipts set state='completed',published_url=p_payload->>'url',updated_at=now() where marker=v_marker;
      return jsonb_build_object('completed',true);
    elsif p_operation='reject' then
      if receipt.state<>'pending' then raise exception 'Invalid receipt state'; end if;
      update dashboard_workflow.session3_action_receipts set state='failed',updated_at=now() where marker=v_marker;
    elsif receipt.state='pending' then
      update dashboard_workflow.session3_action_receipts set state='uncertain',updated_at=now() where marker=v_marker;
    end if;
    return jsonb_build_object('state',case when p_operation='reject' then 'failed' else 'uncertain' end);
  end if;
  raise exception 'Unknown action operation' using errcode='22023';
end;
$$;

create function public.ai_monetisation_action_secure(p_key text,p_operation text,p_payload jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select dashboard_workflow.action_secure(p_key,p_operation,p_payload)
$$;

-- Revoke all direct table/function access; only checked internal entrypoints are executable.
revoke all on all tables in schema dashboard_workflow from public, anon, authenticated, service_role;
revoke all on all sequences in schema dashboard_workflow from public, anon, authenticated, service_role;
revoke all on all functions in schema dashboard_workflow from public, anon, authenticated, service_role;
revoke all on schema dashboard_workflow from public,anon,authenticated,service_role;
grant usage on schema dashboard_workflow to authenticated, anon;
grant execute on function dashboard_workflow.access_secure(), dashboard_workflow.get_report(text),
 dashboard_workflow.get_records(date,text,text,text,text,integer,text),
 dashboard_workflow.workflow_secure(text,boolean,text,jsonb),
 dashboard_workflow.action_secure(text,text,jsonb) to authenticated;
revoke all on function public.ai_monetisation_access(), public.ai_monetisation_report(text),
 public.ai_monetisation_records_secure(date,text,text,text,text,integer,text),
 public.ai_monetisation_workflow_secure(text,boolean,text,jsonb),
 public.ai_monetisation_action_secure(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.ai_monetisation_access(), public.ai_monetisation_report(text),
 public.ai_monetisation_records_secure(date,text,text,text,text,integer,text),
 public.ai_monetisation_workflow_secure(text,boolean,text,jsonb),
 public.ai_monetisation_action_secure(text,text,jsonb) to authenticated;

grant execute on function dashboard_workflow.get_report(text), public.ai_monetisation_report(text) to anon;

-- Initialize a consistent snapshot; configure the refresh schedule separately.
select dashboard_workflow.refresh_reports();
commit;

-- Synthetic planning settings and outbound action receipts. Existing analytics data is read-only.
create table dashboard_workflow.session3_routing_assumptions (
  month date not null,
  plan text not null,
  segment text not null,
  share integer not null check (share between 0 and 100),
  previous_share integer not null check (previous_share between 0 and 100),
  reason text not null check (char_length(reason) between 10 and 500),
  version integer not null check (version > 0),
  saved_at timestamptz not null default now(),
  primary key (month, plan, segment)
);
alter table dashboard_workflow.session3_routing_assumptions enable row level security;

create table dashboard_workflow.session3_action_receipts (
  marker text primary key check (marker ~ '^[a-f0-9]{64}$'),
  destination text not null,
  published_url text,
  created_at timestamptz not null default now()
);
alter table dashboard_workflow.session3_action_receipts enable row level security;

create function public.ai_monetisation_session3_action(p_key text, p_operation text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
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
  if not exists (select 1 from dashboard_workflow.server_key
    where digest = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')) then
    raise exception 'Action access denied' using errcode = '42501';
  end if;

  if p_operation in ('read', 'save') then
    v_month := (p_payload->>'month')::date;
    v_plan := coalesce(p_payload->>'plan', '');
    v_segment := coalesce(p_payload->>'segment', '');
    if v_month is null or extract(day from v_month) <> 1 or char_length(v_plan)>100 or char_length(v_segment)>100 then
      raise exception 'Invalid routing scope' using errcode = '22023';
    end if;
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
    insert into dashboard_workflow.session3_action_receipts(marker,destination)
      values (v_marker,p_payload->>'destination') on conflict do nothing;
    if found then return jsonb_build_object('reserved',true); end if;
    select s.* into receipt from dashboard_workflow.session3_action_receipts s where s.marker=v_marker;
    return jsonb_build_object('reserved',false,'url',receipt.published_url);
  elsif p_operation = 'finish' then
    update dashboard_workflow.session3_action_receipts set published_url=p_payload->>'url'
      where marker=v_marker and published_url is null;
  elsif p_operation = 'reject' then
    delete from dashboard_workflow.session3_action_receipts where marker=v_marker and published_url is null;
  else
    raise exception 'Unknown action operation' using errcode = '22023';
  end if;
  return '{}'::jsonb;
end;
$$;

revoke all on function public.ai_monetisation_session3_action(text,text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.ai_monetisation_session3_action(text,text,jsonb) to anon, authenticated;

begin;
create table if not exists dashboard_workflow.api_quota (
  scope text not null, bucket text not null, window_start timestamptz not null,
  hits integer not null check(hits>0), primary key(scope,bucket,window_start)
);
alter table dashboard_workflow.api_quota enable row level security;
revoke all on dashboard_workflow.api_quota from public,anon,authenticated,service_role;
create or replace function public.ami_api_quota(p_key text,p_scope text,p_client text)
returns boolean language plpgsql security definer set search_path='' as $$
declare minute_start timestamptz:=date_trunc('minute',now()); hour_start timestamptz:=date_trunc('hour',now());
  per_client integer; per_minute integer; per_hour integer; hit integer;
begin
 if not exists(select 1 from dashboard_workflow.server_key where digest=encode(sha256(convert_to(p_key,'UTF8')),'hex')) then
  raise exception 'Access denied' using errcode='42501';
 end if;
 if p_client is null or p_client !~ '^[a-f0-9]{64}$' then raise exception 'Invalid client' using errcode='22023'; end if;
 case p_scope
 when 'ai' then per_client:=8; per_minute:=24; per_hour:=120;
 when 'n8n' then per_client:=8; per_minute:=30; per_hour:=240;
 when 'staff-login' then per_client:=3; per_minute:=12; per_hour:=40;
 when 'staff-action' then per_client:=12; per_minute:=30; per_hour:=180;
 when 'records' then per_client:=20; per_minute:=80; per_hour:=800;
 when 'assessment-read' then per_client:=20; per_minute:=60; per_hour:=400;
 else raise exception 'Invalid quota scope' using errcode='22023'; end case;
 begin
  insert into dashboard_workflow.api_quota values(p_scope,'hour',hour_start,1)
  on conflict(scope,bucket,window_start) do update set hits=api_quota.hits+1 where api_quota.hits<per_hour returning hits into hit;
  if not found then raise exception 'quota' using errcode='P0002'; end if;
  insert into dashboard_workflow.api_quota values(p_scope,'minute',minute_start,1)
  on conflict(scope,bucket,window_start) do update set hits=api_quota.hits+1 where api_quota.hits<per_minute returning hits into hit;
  if not found then raise exception 'quota' using errcode='P0002'; end if;
  if hit=1 then delete from dashboard_workflow.api_quota where window_start<now()-interval '2 hours'; end if;
  insert into dashboard_workflow.api_quota values(p_scope,p_client,minute_start,1)
  on conflict(scope,bucket,window_start) do update set hits=api_quota.hits+1 where api_quota.hits<per_client;
  if not found then raise exception 'quota' using errcode='P0002'; end if;
 exception when sqlstate 'P0002' then return false;
 end;
 return true;
end $$;
revoke all on function public.ami_api_quota(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.ami_api_quota(text,text,text) to anon,authenticated;
commit;
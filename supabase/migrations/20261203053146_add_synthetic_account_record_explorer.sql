-- Return one row per synthetic account-month, at the same grain as the dashboard.
create function dashboard_workflow.synthetic_account_records(
  p_month date, p_plan text, p_segment text, p_search text, p_order text,
  p_page integer, p_account text, p_page_size integer
)
returns jsonb language sql stable set search_path = ''
as $$
  with settings as (
    select coalesce(p_month, (select max(usage_month) from raw.monthly_usage where is_synthetic)) as month,
      greatest(1, least(coalesce(p_page_size, 25), 10000)) as page_size
  ), attribution as (
    select distinct on (s.customer_id) s.customer_id, s.plan_id, c.segment
    from raw.subscriptions s join raw.customers c using (customer_id)
    join raw.plans p using (plan_id)
    cross join settings f
    where s.started_on < f.month + interval '1 month'
      and s.is_synthetic and c.is_synthetic and p.is_synthetic
      and (nullif(p_segment, '') is null or c.segment = p_segment)
    order by s.customer_id, s.started_on desc, s.subscription_id desc
  ), allowance as (
    select e.customer_id, sum(e.event_count) as encounters
    from raw.allowance_events e cross join settings f
    where e.event_date >= f.month and e.event_date < f.month + interval '1 month'
      and e.is_synthetic and e.event_type = 'allowance_reached'
    group by e.customer_id
  ), accounts as materialized (
    select u.customer_id as id, a.plan_id as plan, a.segment,
      sum(u.requests_count) as requests, sum(u.compute_units) as units,
      round(100 * sum(u.compute_units::numeric * m.synthetic_serving_cost_per_1k_units / 1000)) as cost_cents,
      coalesce(e.encounters, 0) as encounters
    from settings f
    join raw.monthly_usage u on u.usage_month = f.month and u.is_synthetic
    join attribution a using (customer_id)
    join raw.models m on m.model_id = u.model_id and m.is_synthetic
    left join allowance e on e.customer_id = u.customer_id
    where nullif(p_plan, '') is null or a.plan_id = p_plan
    group by u.customer_id, a.plan_id, a.segment, e.encounters
  ), matching as materialized (
    select * from accounts
    where starts_with(lower(id), lower(left(btrim(coalesce(p_search, '')), 64)))
  ), totals as (
    select count(*) as accounts, count(*) filter (where requests > 0) as active,
      coalesce(sum(requests),0) as requests, coalesce(sum(cost_cents),0) as cost_cents,
      count(*) filter (where requests > 0 and encounters > 0) as allowance_accounts
    from accounts
  ), limits as (
    select f.*, m.matches, greatest(1, (m.matches + f.page_size - 1) / f.page_size) as pages,
      least(greatest(coalesce(p_page, 1), 1), greatest(1, (m.matches + f.page_size - 1) / f.page_size)) as page
    from settings f cross join (select count(*) as matches from matching) m
  ), page_rows as (
    select a.*
    from matching a
    order by case when p_order = 'cost' then a.cost_cents end desc,
      case when p_order = 'requests' then a.requests end desc, a.id
    limit (select page_size from limits)
    offset (select (page - 1) * page_size from limits)
  ), selected as (
    select a.*, coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', u.usage_id, 'model', m.model_name, 'requests', u.requests_count,
        'units', u.compute_units,
        'cost_usd', round(u.compute_units::numeric * m.synthetic_serving_cost_per_1k_units / 1000, 4)
      ) order by u.model_id)
      from raw.monthly_usage u
      join raw.models m on m.model_id = u.model_id and m.is_synthetic
      cross join settings f
      where u.customer_id = a.id and u.usage_month = f.month and u.is_synthetic
    ), '[]'::jsonb) as models
    from accounts a where a.id = p_account
  )
  select jsonb_build_object('synthetic',true,'month',l.month,'matches',l.matches,
    'page',l.page,'pages',l.pages,'pageSize',l.page_size,'totals',to_jsonb(t),
    'rows',coalesce((
      select jsonb_agg(to_jsonb(a) order by
        case when p_order = 'cost' then a.cost_cents end desc,
        case when p_order = 'requests' then a.requests end desc, a.id)
      from page_rows a
    ),'[]'::jsonb),
    'selected',(select to_jsonb(s) from selected s)
  ) from limits l cross join totals t;
$$;

revoke all on function dashboard_workflow.synthetic_account_records(date,text,text,text,text,integer,text,integer)
  from public, anon, authenticated;

-- The existing dashboard backend credential protects the RPC. The app displays only synthetic fields.
create function public.ai_monetisation_account_records(
  p_key text, p_month date, p_plan text, p_segment text, p_search text,
  p_order text, p_page integer, p_account text
)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from dashboard_workflow.server_key
    where digest = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')) then
    raise exception 'Record access denied' using errcode = '42501';
  end if;

  return dashboard_workflow.synthetic_account_records(
    p_month, left(p_plan, 32), left(p_segment, 48), p_search,
    p_order, p_page, left(p_account, 64), 25
  );
end;
$$;

revoke all on function public.ai_monetisation_account_records(text,date,text,text,text,text,integer,text)
  from public, anon, authenticated, service_role;
grant execute on function public.ai_monetisation_account_records(text,date,text,text,text,text,integer,text)
  to anon, authenticated;

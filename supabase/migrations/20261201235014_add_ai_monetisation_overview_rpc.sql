-- Expose monthly aggregates while keeping the input schemas private.
create function public.ai_monetisation_overview()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with synthetic_source as (
    select not (
      exists (select 1 from raw.monthly_usage where is_synthetic is distinct from true) or
      exists (select 1 from raw.models where is_synthetic is distinct from true) or
      exists (select 1 from raw.subscriptions where is_synthetic is distinct from true) or
      exists (select 1 from raw.plans where is_synthetic is distinct from true) or
      exists (select 1 from raw.allowance_events where is_synthetic is distinct from true)
    ) as verified
  ),
  plans as materialized (
    select p.usage_month, p.plan_id, p.plan_name, p.customer_accounts, p.active_ai_users,
      p.requests_count, p.allowance_encounters, p.estimated_subscription_revenue_usd,
      p.estimated_ai_serving_cost_usd, p.simplified_contribution_usd
    from analytics.monthly_plan_metrics p
    where (select verified from synthetic_source)
  ),
  months as (
    select usage_month, sum(customer_accounts) as accounts, sum(active_ai_users) as active_users,
      sum(requests_count) as requests, sum(allowance_encounters) as allowance_encounters,
      sum(estimated_subscription_revenue_usd) as revenue,
      sum(estimated_ai_serving_cost_usd) as serving_cost,
      sum(simplified_contribution_usd) as contribution,
      round(100 * sum(simplified_contribution_usd) /
        nullif(sum(estimated_subscription_revenue_usd), 0), 2) as margin,
      jsonb_agg(jsonb_build_object(
        'id', plan_id, 'name', plan_name, 'activeUsers', active_ai_users,
        'revenue', estimated_subscription_revenue_usd, 'servingCost', estimated_ai_serving_cost_usd,
        'contribution', simplified_contribution_usd, 'allowanceEncounters', allowance_encounters
      ) order by case plan_id when 'FREE' then 1 when 'PLUS' then 2 when 'PRO' then 3
        when 'TEAM' then 4 else 5 end, plan_id) as plans
    from plans
    group by usage_month
  )
  select jsonb_build_object(
    'synthetic', (select verified from synthetic_source),
    'months', coalesce(jsonb_agg(jsonb_build_object(
      'month', usage_month, 'accounts', accounts, 'activeUsers', active_users, 'requests', requests,
      'allowanceEncounters', allowance_encounters, 'revenue', revenue, 'servingCost', serving_cost,
      'contribution', contribution, 'margin', margin, 'plans', plans
    ) order by usage_month), '[]'::jsonb)
  )
  from months;
$$;

revoke all on function public.ai_monetisation_overview() from public, anon, authenticated, service_role;
grant execute on function public.ai_monetisation_overview() to anon;

-- Aggregate the existing synthetic metrics by month, plan and customer segment.
create function public.ai_monetisation_dashboard()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with verified_source as (
    select not (
      exists (select 1 from raw.monthly_usage where is_synthetic is distinct from true) or
      exists (select 1 from raw.models where is_synthetic is distinct from true) or
      exists (select 1 from raw.subscriptions where is_synthetic is distinct from true) or
      exists (select 1 from raw.plans where is_synthetic is distinct from true) or
      exists (select 1 from raw.allowance_events where is_synthetic is distinct from true) or
      exists (select 1 from raw.customers where is_synthetic is distinct from true)
    ) as verified
  ),
  cohorts as (
    select m.usage_month, m.plan_id, m.plan_name, coalesce(c.segment, 'unclassified') as segment,
      count(*) filter (where m.requests_count > 0) as active_users,
      coalesce(sum(m.requests_count), 0) as requests,
      coalesce(sum(m.allowance_encounters), 0) as allowance_encounters,
      round(100 * coalesce(sum(m.monthly_price_usd) filter (where m.requests_count > 0), 0)) as revenue_cents,
      round(100 * coalesce(sum(m.estimated_ai_serving_cost_usd), 0)) as serving_cost_cents
    from analytics.customer_monthly_metrics m
    left join raw.customers c on c.customer_id = m.customer_id
    where (select verified from verified_source)
    group by m.usage_month, m.plan_id, m.plan_name, coalesce(c.segment, 'unclassified')
  )
  select jsonb_build_object(
    'synthetic', (select verified from verified_source),
    'rows', coalesce(jsonb_agg(jsonb_build_object(
      'month', usage_month, 'planId', plan_id, 'planName', plan_name, 'segment', segment,
      'activeUsers', active_users, 'requests', requests, 'allowanceEncounters', allowance_encounters,
      'revenueCents', revenue_cents, 'servingCostCents', serving_cost_cents
    ) order by usage_month, case plan_id when 'FREE' then 1 when 'PLUS' then 2 when 'PRO' then 3
      when 'TEAM' then 4 else 5 end, plan_id, segment), '[]'::jsonb)
  )
  from cohorts;
$$;

revoke all on function public.ai_monetisation_dashboard() from public, anon, authenticated, service_role;
grant execute on function public.ai_monetisation_dashboard() to anon;

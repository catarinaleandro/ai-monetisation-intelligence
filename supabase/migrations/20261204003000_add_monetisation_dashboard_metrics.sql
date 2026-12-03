create function public.ai_monetisation_dashboard_v2()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with verified as (
    select not (
      exists (select 1 from raw.monthly_usage where is_synthetic is distinct from true) or
      exists (select 1 from raw.models where is_synthetic is distinct from true) or
      exists (select 1 from raw.subscriptions where is_synthetic is distinct from true) or
      exists (select 1 from raw.plans where is_synthetic is distinct from true) or
      exists (select 1 from raw.allowance_events where is_synthetic is distinct from true) or
      exists (select 1 from raw.customers where is_synthetic is distinct from true)
    ) as ok
  ),
  months as (
    select distinct usage_month as month,
      (usage_month + interval '1 month')::date as next_month
    from raw.monthly_usage where (select ok from verified)
  ),
  subscriptions as materialized (
    select s.customer_id, s.plan_id, s.started_on, s.ended_on, p.plan_name, p.monthly_price_usd,
      coalesce(c.segment, 'unclassified') as segment
    from raw.subscriptions s
    join raw.plans p using (plan_id)
    left join raw.customers c using (customer_id)
  ),
  billing as (
    select m.month, s.plan_id, s.segment,
      coalesce(sum(round(100 * s.monthly_price_usd *
        (least(coalesce(s.ended_on, m.next_month), m.next_month) - greatest(s.started_on, m.month)) /
        (m.next_month - m.month))), 0) as revenue_cents,
      coalesce(sum(100 * s.monthly_price_usd) filter (where s.ended_on is null or s.ended_on >= m.next_month), 0) as mrr_cents,
      count(distinct s.customer_id) filter (where s.monthly_price_usd > 0 and
        (s.ended_on is null or s.ended_on >= m.next_month)) as paid_accounts
    from months m join subscriptions s
      on s.started_on < m.next_month and (s.ended_on is null or s.ended_on > m.month)
    group by m.month, s.plan_id, s.segment
  ),
  customer_mrr as (
    select m.month, s.customer_id, s.plan_id, s.segment, sum(100 * s.monthly_price_usd) as mrr_cents
    from months m join subscriptions s
      on s.started_on < m.next_month and (s.ended_on is null or s.ended_on >= m.next_month)
    where s.monthly_price_usd > 0
    group by m.month, s.customer_id, s.plan_id, s.segment
  ),
  movement_inputs as (
    select month, customer_id, plan_id, segment, mrr_cents as closing_cents, 0::numeric as opening_cents
    from customer_mrr
    union all
    select (month + interval '1 month')::date, customer_id, plan_id, segment, 0::numeric, mrr_cents
    from customer_mrr
  ),
  customer_movement as (
    select month, customer_id, plan_id, segment, sum(closing_cents) - sum(opening_cents) as delta
    from movement_inputs group by month, customer_id, plan_id, segment
  ),
  movement as (
    select month, plan_id, segment,
      coalesce(sum(delta) filter (where delta > 0), 0) as added_cents,
      coalesce(sum(-delta) filter (where delta < 0), 0) as lost_cents
    from customer_movement group by month, plan_id, segment
  ),
  usage_plan as materialized (
    select distinct on (u.customer_id, u.month)
      u.customer_id, u.month, s.plan_id, coalesce(c.segment, 'unclassified') as segment
    from (select distinct customer_id, usage_month as month from raw.monthly_usage
      where (select ok from verified)) u
    join raw.subscriptions s on s.customer_id = u.customer_id
      and s.started_on < u.month + interval '1 month'
    left join raw.customers c on c.customer_id = u.customer_id
    order by u.customer_id, u.month, s.started_on desc, s.subscription_id desc
  ),
  model_usage as materialized (
    select a.month, a.customer_id, a.plan_id, a.segment, u.model_id, r.model_name,
      sum(u.requests_count) as requests,
      sum(u.compute_units) as compute_units,
      sum(u.compute_units::numeric * r.synthetic_serving_cost_per_1k_units / 1000) as cost
    from usage_plan a
    join raw.monthly_usage u on u.customer_id = a.customer_id and u.usage_month = a.month
    join raw.models r using (model_id)
    group by a.month, a.customer_id, a.plan_id, a.segment, u.model_id, r.model_name
  ),
  account_usage as (
    select month, customer_id, plan_id, segment, sum(requests) as requests,
      round(100 * sum(cost)) as serving_cost_cents
    from model_usage group by month, customer_id, plan_id, segment
  ),
  allowance as (
    select customer_id, date_trunc('month', event_date::timestamp)::date as month,
      sum(event_count) filter (where event_type = 'allowance_reached') as encounters,
      sum(event_count) filter (where event_type = 'upgrade_prompt') as prompts
    from raw.allowance_events where (select ok from verified)
    group by 1, 2
  ),
  usage_totals as (
    select u.month, u.plan_id, u.segment,
      count(*) filter (where u.requests > 0) as active_users,
      sum(u.requests) as requests,
      sum(u.serving_cost_cents) as serving_cost_cents,
      count(*) filter (where u.requests > 0 and a.encounters > 0) as accounts_at_limit,
      coalesce(sum(a.encounters), 0) as encounters,
      coalesce(sum(a.prompts), 0) as prompts
    from account_usage u left join allowance a using (month, customer_id)
    group by u.month, u.plan_id, u.segment
  ),
  models as (
    select month, plan_id, segment, model_id, model_name,
      sum(requests) as requests, sum(compute_units) as compute_units,
      round(100 * sum(cost)) as cost_cents
    from model_usage group by month, plan_id, segment, model_id, model_name
  ),
  model_groups as (
    select month, plan_id, segment, jsonb_agg(jsonb_build_object(
      'id', model_id, 'name', model_name, 'requests', requests, 'computeUnits', compute_units,
      'costCents', cost_cents
    ) order by model_id) as detail
    from models group by month, plan_id, segment
  ),
  scopes as (
    select month, plan_id, segment from billing
    union select month, plan_id, segment from usage_totals
    union select month, plan_id, segment from movement
  )
  select jsonb_build_object('synthetic', (select ok from verified), 'rows',
    coalesce(jsonb_agg(jsonb_build_object(
      'month', s.month, 'planId', s.plan_id, 'planName', p.plan_name, 'segment', s.segment,
      'activeUsers', coalesce(u.active_users, 0), 'requests', coalesce(u.requests, 0),
      'allowanceEncounters', coalesce(u.encounters, 0), 'allowanceAccounts', coalesce(u.accounts_at_limit, 0),
      'upgradePrompts', coalesce(u.prompts, 0), 'revenueCents', coalesce(b.revenue_cents, 0),
      'servingCostCents', coalesce(u.serving_cost_cents, 0), 'mrrCents', coalesce(b.mrr_cents, 0),
      'paidAccounts', coalesce(b.paid_accounts, 0), 'mrrAddedCents', coalesce(v.added_cents, 0),
      'mrrLostCents', coalesce(v.lost_cents, 0), 'models', coalesce(g.detail, '[]'::jsonb)
    ) order by s.month, p.monthly_price_usd, s.plan_id, s.segment), '[]'::jsonb)
  )
  from scopes s
  join months m using (month)
  join raw.plans p using (plan_id)
  left join billing b using (month, plan_id, segment)
  left join movement v using (month, plan_id, segment)
  left join usage_totals u using (month, plan_id, segment)
  left join model_groups g using (month, plan_id, segment);
$$;

revoke all on function public.ai_monetisation_dashboard_v2() from public, anon, authenticated, service_role;
grant execute on function public.ai_monetisation_dashboard_v2() to anon;

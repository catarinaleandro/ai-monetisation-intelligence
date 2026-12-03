create table analytics.conversion_scenario_accounts (
  account_id text primary key,
  segment text not null,
  free_started_on date not null,
  allowance_reached_on date,
  paid_started_on date,
  paid_plan text,
  check (allowance_reached_on between free_started_on and free_started_on + 6),
  check (paid_started_on between free_started_on and free_started_on + 30),
  check ((paid_started_on is null) = (paid_plan is null)),
  check (paid_plan in ('Plus', 'Pro', 'Team'))
);

alter table analytics.conversion_scenario_accounts enable row level security;
revoke all on analytics.conversion_scenario_accounts from public, anon, authenticated;

-- Fixed synthetic scenario. Engagement affects both usage limits and conversion propensity.
with seeds as (
  select month::date as cohort, segment, n,
    to_char(month, 'YYYY-MM') || '-' || segment || '-' || n as account_id
  from generate_series(date '2026-06-01', date '2026-11-01', interval '1 month') month
  cross join (values ('enterprise'), ('professional'), ('small_business'), ('student')) groups(segment)
  cross join generate_series(1, 120) n
), signals as (
  select *,
    cohort + (get_byte(decode(md5(account_id || ':start'), 'hex'), 0) % 28) as start_on,
    get_byte(decode(md5(account_id || ':engagement'), 'hex'), 0) < 90 as high_engagement,
    get_byte(decode(md5(account_id || ':allowance'), 'hex'), 0) as allowance_score,
    get_byte(decode(md5(account_id || ':conversion'), 'hex'), 0) as conversion_score,
    get_byte(decode(md5(account_id || ':timing'), 'hex'), 0) as timing,
    get_byte(decode(md5(account_id || ':plan'), 'hex'), 0) as plan_score
  from seeds
), outcomes as (
  select *,
    case when allowance_score < (case when high_engagement then 148 else 32 end)
      then start_on + (allowance_score % 7) end as limit_on,
    case when conversion_score < (case when high_engagement then 48 else 19 end)
      then start_on + 2 + (timing % 29) end as paid_on
  from signals
)
insert into analytics.conversion_scenario_accounts
select account_id, segment, start_on,
  case when paid_on is null or limit_on < paid_on then limit_on end,
  paid_on,
  case when paid_on is not null then
    case when segment in ('enterprise', 'small_business') and plan_score < 82 then 'Team'
      when plan_score < 100 then 'Pro' else 'Plus' end
  end
from outcomes;

create function public.ai_monetisation_conversion()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with observation as (
    select date '2026-11-30' as observed_through
  ), observed as (
    select date_trunc('month', a.free_started_on::timestamp)::date as month, a.segment,
      (a.allowance_reached_on is not null and a.allowance_reached_on <= s.observed_through) as hit_limit,
      (a.paid_started_on is not null and a.paid_started_on < a.free_started_on + 7
        and a.paid_started_on <= s.observed_through) as converted_early,
      (a.paid_started_on is not null and a.paid_started_on between a.free_started_on + 7 and a.free_started_on + 30
        and a.paid_started_on <= s.observed_through) as converted,
      a.paid_plan
    from analytics.conversion_scenario_accounts a cross join observation s
    where a.free_started_on <= s.observed_through
  ), counts as (
    select month, segment, count(*) as signups,
      count(*) filter (where converted_early) as early_conversions,
      count(*) filter (where hit_limit and not converted_early) as limit_accounts,
      count(*) filter (where not hit_limit and not converted_early) as other_accounts,
      count(*) filter (where hit_limit and converted) as limit_conversions,
      count(*) filter (where not hit_limit and converted) as other_conversions,
      count(*) filter (where converted and paid_plan = 'Plus') as plus,
      count(*) filter (where converted and paid_plan = 'Pro') as pro,
      count(*) filter (where converted and paid_plan = 'Team') as team
    from observed group by month, segment
  ), results as (
    select c.*, (month + interval '1 month')::date - 1 + 30 <= s.observed_through as complete
    from counts c cross join observation s
  )
  select jsonb_build_object(
    'synthetic', true, 'observedThrough', (select observed_through from observation),
    'rows', coalesce(jsonb_agg(jsonb_build_object(
      'month', month, 'segment', segment, 'signups', signups, 'complete', complete,
      'earlyConversions', case when complete then early_conversions end,
      'limitAccounts', case when complete then limit_accounts end,
      'otherAccounts', case when complete then other_accounts end,
      'limitConversions', case when complete then limit_conversions end,
      'otherConversions', case when complete then other_conversions end,
      'plus', case when complete then plus end,
      'pro', case when complete then pro end,
      'team', case when complete then team end
    ) order by month, segment), '[]'::jsonb)
  )
  from results;
$$;

revoke all on function public.ai_monetisation_conversion() from public, anon, authenticated, service_role;
grant execute on function public.ai_monetisation_conversion() to anon;

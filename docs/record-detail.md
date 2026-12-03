# Account-month record detail

[October Plus Enterprise explorer](https://ai-monetisation-intelligence.vercel.app/records?month=2026-10-01&plan=PLUS&segment=enterprise&from=usage)

Revenue and Usage & costs both pass calendar month, plan and segment to the explorer. The return link uses the requesting diagnostic and the same scope. A record is one synthetic customer account in one calendar month. Its stable key is customer ID plus month. A selected account shows the underlying usage IDs and model rows. Search accepts an ID prefix, sort is stable, and the server returns at most 25 accounts per page. The cohort totals stay fixed during search and pagination. The RPC uses the existing dashboard backend credential and returns synthetic account identifiers and usage fields only.

## Reconciliation

October 2026, Plus Enterprise: 1,000 account-months, 933 active users, 235,151 requests and $3,206.97 serving cost. An active user is a distinct account with positive monthly request totals. The following direct source calculation attributes each account to the latest subscription started before the next month, and rounds cost once per account-month before summing.

```sql
with cohort as (
  select c.customer_id
  from raw.customers c
  where c.segment = 'enterprise'
    and (select s.plan_id from raw.subscriptions s
      where s.customer_id = c.customer_id and s.started_on < date '2026-11-01'
      order by s.started_on desc, s.subscription_id desc limit 1) = 'PLUS'
), account_month as (
  select u.customer_id, sum(u.requests_count) as requests,
    round(sum(u.compute_units::numeric * m.synthetic_serving_cost_per_1k_units / 1000), 2) as cost_usd
  from cohort c join raw.monthly_usage u using (customer_id)
  join raw.models m using (model_id)
  where u.usage_month = date '2026-10-01'
  group by u.customer_id
)
select count(*) as account_months, count(*) filter (where requests > 0) as active_users,
  sum(requests) as requests, sum(cost_usd) as serving_cost_usd
from account_month;
```

The detail layer excludes raw subscription prices, contact information and location fields. The example URL is shareable because the dataset and all account identifiers are synthetic.

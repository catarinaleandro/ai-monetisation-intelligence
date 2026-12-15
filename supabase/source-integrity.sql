-- AI Monetisation Intelligence synthetic source contract only.
-- NOT for the separate retail raw ingestion tables (which deliberately contain bad data).
-- Apply to staging after inspecting source-schema-preflight.sql and checking backfill/locking.
-- Transaction fails on existing invalid rows; never silently repair or delete source observations.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';

-- Enforce app identifier uniqueness without replacing existing primary keys.
do $$
declare entry record; relation regclass; has_key boolean;
begin
  for entry in select * from (values
    ('customers','customer_id'),('plans','plan_id'),('models','model_id'),
    ('subscriptions','subscription_id'),('monthly_usage','usage_id')
  ) as v(tbl,col_name)
  loop
    relation:=to_regclass(format('raw.%I',entry.tbl));
    if relation is null then raise exception 'Missing source table raw.%',entry.tbl; end if;
    execute format('alter table raw.%I alter column %I set not null',entry.tbl,entry.col_name);
    select exists(select 1 from pg_constraint c join pg_attribute a
      on a.attrelid=c.conrelid and a.attname=entry.col_name
      where c.conrelid=relation and c.contype in ('p','u') and c.conkey=array[a.attnum]) into has_key;
    if not has_key then
      execute format('alter table raw.%I add constraint %I unique (%I)',entry.tbl,'ami_unique_'||entry.col_name,entry.col_name);
    end if;
  end loop;
end $$;

-- Names are purpose-specific and intentionally fail rather than overwrite any existing constraints.
alter table raw.subscriptions
  add constraint ami_subscription_customer_fk foreign key(customer_id) references raw.customers(customer_id),
  add constraint ami_subscription_plan_fk foreign key(plan_id) references raw.plans(plan_id),
  add constraint ami_subscription_dates check (customer_id is not null and plan_id is not null and started_on is not null and (ended_on is null or ended_on>started_on));

alter table raw.monthly_usage
  add constraint ami_usage_customer_fk foreign key(customer_id) references raw.customers(customer_id),
  add constraint ami_usage_model_fk foreign key(model_id) references raw.models(model_id),
  add constraint ami_usage_domain check (customer_id is not null and model_id is not null and usage_month is not null and extract(day from usage_month)=1
     and requests_count is not null and requests_count>=0 and compute_units is not null and compute_units>=0 and requests_count::text not in ('NaN','Infinity','-Infinity') and compute_units::text not in ('NaN','Infinity','-Infinity'));
alter table raw.allowance_events
  add constraint ami_allowance_customer_fk foreign key(customer_id) references raw.customers(customer_id),
  add constraint ami_allowance_domain check (customer_id is not null and event_date is not null and event_count is not null and event_count>=0 and event_count::text not in ('NaN','Infinity','-Infinity'));
alter table raw.plans add constraint ami_plan_price check (monthly_price_usd is not null and monthly_price_usd>=0 and monthly_price_usd::text not in ('NaN','Infinity','-Infinity'));
alter table raw.models add constraint ami_model_cost check (synthetic_serving_cost_per_1k_units is not null and synthetic_serving_cost_per_1k_units>=0
  and synthetic_serving_cost_per_1k_units::text not in ('NaN','Infinity','-Infinity'));

-- Source data is accessed via authorized RPCs only. Verify independent consumers first.
do $$
declare t text;
begin
  foreach t in array array['customers','plans','models','subscriptions','monthly_usage','allowance_events']
  loop
    execute format('alter table raw.%I enable row level security',t);
    execute format('revoke all on raw.%I from public,anon,authenticated',t);
  end loop;
end $$;
revoke all on all tables in schema analytics from public,anon,authenticated;
revoke usage on schema raw,analytics from public,anon,authenticated;

-- Support bounded record lookups and recent-period join patterns.
create index if not exists ami_usage_lookup on raw.monthly_usage(usage_month,customer_id,model_id);
create index if not exists ami_subscriptions_lookup on raw.subscriptions(customer_id,started_on desc,subscription_id desc);
create index if not exists ami_allowance_lookup on raw.allowance_events(event_date,customer_id);
commit;

# Executive overview design and evidence

**Audience.** A monetisation product manager reviewing a synthetic AI subscription business at the monthly operating review.

**Decision.** Choose a plan, cohort or cost driver to investigate before proposing an allowance, model-routing or retention experiment. The dashboard provides a starting point for investigation using synthetic operating figures.

[Executive overview](https://ai-monetisation-intelligence.vercel.app/) · [Course Block 2](https://ie-lessons-tracker.vercel.app/course/2/blocks/2)

## 1. Co-design the overview and app structure

I asked the coding assistant for two layouts that help a monetisation PM decide whether a change in usage, cost or recurring revenue needs follow-up.

| Layout | Reading order | Assessment |
| --- | --- | --- |
| KPI and decision brief | Select scope, scan performance, compare revenue with serving cost, then follow a scoped investigation link | Selected. The overview connects the signal with the next decision. |
| Plan comparison first | Scan a cross-plan matrix, inspect anomalies, then review monthly totals | Better suited to diagnosing a known issue. It makes the first-pass executive read heavier and gives the time trend less space. |

### Selected wireframe

```mermaid
flowchart TB
    Scope["Reporting month · Subscription plan · Customer segment"]
    KPI["MRR · Serving cost · Contribution margin · Active users · Allowance reach"]
    Trend["Monthly revenue and serving cost · USD"]
    Brief["Where to look next · Engagement · Cost · Allowances"]
    Scope --> KPI
    KPI --> Trend
    KPI --> Brief
```

**Visual system.** Use the existing Instrument Serif for page and section titles, Barlow for labels and tabular numerals for KPIs. Align controls and cards to one content grid. Blue identifies charts and navigation, while text and signed deltas carry metric direction alongside the color cues. The chart uses paired monthly bars with a common zero baseline and dollar scale. Its question is whether subscription revenue and serving cost are moving together. Selecting a bar pair changes the reporting month. The neighbouring decision brief links to the corresponding diagnostics.

```mermaid
flowchart TB
    Executive["Executive overview"]
    Revenue["Revenue and plan economics"]
    Usage["Usage trends and serving cost"]
    Allowances["Allowance pressure"]
    Detail["Plan × month × customer segment detail"]
    Executive --> Revenue & Usage & Allowances
    Revenue --> Detail
    Usage --> Detail
    Allowances --> Detail
```

The diagnostic links preserve period, plan and segment. The revenue page provides plan-level detail. A separate underlying account-record detail journey is reserved for Block 4 of Session 2.

## 2. Build the executive overview

**Prompt excerpt.** “Build a compact monthly operating review for an AI monetisation PM. Show five decision-relevant metrics, compare compatible periods and make the follow-up links carry the selected cohort.”

The screen shows month-end MRR, AI serving cost, contribution margin, monthly active AI users and unique-account allowance reach. Estimated subscription revenue remains visible in the paired trend. The scope line identifies the synthetic monthly snapshot and latest included month. Exact chart values are available through **Show chart data**. Metric definitions are expandable. A missing or undefined comparison is labeled unavailable.

**Concrete improvement.** I replaced the generic monthly brief with three linked investigations covering engagement and revenue, cost concentration, and allowance pressure. For November, the overview shows 9,600 active AI users, down 1.4%, while MRR held at $206,000. It also shows that Free accounted for 63% of serving cost and that 11.8% of active users reached an allowance. The first statement helps the PM distinguish an engagement signal from a change in recurring revenue.

[Default overview](https://ai-monetisation-intelligence.vercel.app/)

## 3. Make filters and comparisons trustworthy

**Prompt excerpt.** “Make the period, plan and customer segment explicit across the overview. Add one reset control and reconcile October Plus Enterprise MAU independently from the source records.”

The source check counted distinct accounts with positive request counts from synthetic monthly usage, joined to the Plus Enterprise subscription/customer scope. Both source and screen show 1,000 in September and 933 in October. The change is `(933 − 1,000) / 1,000 = −6.7%`. October also shows $18,000 month-end MRR. The chart is a full-window trend at the same plan and segment scope, and the selected bar identifies the month used by the cards.

```sql
with scope as (
  select customer_id
  from raw.subscriptions
  join raw.customers using (customer_id)
  where plan_id = 'PLUS' and segment = 'enterprise'
)
select usage_month,
       count(distinct monthly_usage.customer_id)
         filter (where requests_count > 0) as active_ai_users
from raw.monthly_usage
join scope using (customer_id)
where usage_month between date '2026-07-01' and date '2026-10-01'
group by usage_month
order by usage_month;
```

| Month | Source active AI users |
| --- | ---: |
| July 2026 | 1,000 |
| August 2026 | 1,000 |
| September 2026 | 1,000 |
| October 2026 | 933 |

I tested October Team / Student and confirmed the page displayed **No data for this selection**. Pressing Enter on Reset restored November and all plans and segments. The source is a fixed snapshot of calendar months. Missing periods or an undefined denominator suppress the comparison.

[October Plus Enterprise](https://ai-monetisation-intelligence.vercel.app/?month=2026-10-01&plan=PLUS&segment=enterprise) · [Empty Team / Student case](https://ai-monetisation-intelligence.vercel.app/?month=2026-10-01&plan=TEAM&segment=student)

## 4. Polish and test the overview experience

**Prompt excerpt.** “Review the overview at desktop and a narrow screen, test keyboard navigation and supply exact chart values in a data table.”

| Check | Result |
| --- | --- |
| Desktop overview | Opened live and inspected the KPI, trend and decision panels. |
| Narrow-screen layout | Tested at 390 × 844 px. Document width was 390 px and the reporting filters ended within the viewport. |
| Keyboard | Tab showed a solid focus outline on the skip link. Enter moved focus to the filter region. Enter opened the chart-data table, reset the filters, and opened the scoped usage diagnostic. |
| Exact chart values | Opened the chart-data table using the keyboard and verified the table identified its metric and reporting months. |
| Loading and error | Added a route-loading message and verified the live success and empty states. The forced data-error case and visual loading state were not observed in the browser. |

Before, exact chart figures depended on individual chart controls, and the generic monthly brief did not link to the relevant investigation. After, the chart has a keyboard-openable table and the decision panel links directly to the diagnostic routes.

## 5. Extension — useful comparison mode

The **Previous 3-month average** compares the selected month with the equal-weight average of three consecutive prior calendar months for the same plan and segment. It reduces reliance on a single prior month. Missing or undefined inputs suppress the affected comparison. This is a descriptive baseline, with no target or causal claim.

For October Plus Enterprise, the July–September average was `(1,000 + 1,000 + 1,000) / 3 = 1,000`. October still showed 933 MAU and −6.7% when I selected this comparison in the live overview. The underlying KPI stays unchanged.

## 6. Extension — simulated usability review

**Reviewer.** Assistant walkthrough.

**Task.** Starting at the October overview, determine whether the Plus Enterprise usage decline coincides with a recurring-revenue change, then open the diagnostic view with the same filters.

**Observed difficulty.** The old monthly brief drew attention to the plan with the largest cost share. It left the user to combine the engagement and revenue cards and choose a destination from the global navigation.

**Improvement and retest.** The new brief pairs the 6.7% MAU decline with the $660 MRR decline in the same scope and offers **Investigate usage trends** directly below it. I activated that link with Enter. The usage view retained October, Plus and Enterprise and showed 933 active users in its October chart entry.

[Scoped usage diagnostic](https://ai-monetisation-intelligence.vercel.app/usage?month=2026-10-01&plan=PLUS&segment=enterprise)

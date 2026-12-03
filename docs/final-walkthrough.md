# AI Monetisation Intelligence · Final walkthrough

Audience: the monetisation product manager for a fictional AI subscription business. Decision: where to investigate rising unit cost and whether to test a change to model routing.

Data: a synthetic Supabase snapshot covering June–November 2026. Usage is recorded by account, model and month. Subscription coverage drives monthly recurring revenue, and allowance events are counted at account-month grain. See the [executive model and KPI notes](executive-overview.md) and [record reconciliation SQL](record-detail.md).

## Four-minute route

| Time | Open | What to show |
| --- | --- | --- |
| 0:00–0:45 | [November overview](https://ai-monetisation-intelligence.vercel.app/?month=2026-11-01) | Show the decision and synthetic data label. MRR held at $206,000 while serving cost fell from $78,390.39 to $70,753.00 and active users fell from 9,733 to 9,600. |
| 0:45–1:30 | [October Revenue](https://ai-monetisation-intelligence.vercel.app/revenue?month=2026-10-01) | Free was 72.25% of serving cost and 72.84% of requests. After normalising, Pro had the highest cost per 1,000 requests at $19.91, versus $15.58 on Free. |
| 1:30–2:20 | [November Plus Enterprise Usage](https://ai-monetisation-intelligence.vercel.app/usage?month=2026-11-01&plan=PLUS&segment=enterprise) | From October to November, requests fell from 235,151 to 175,200 while serving cost rose from $3,206.97 to $3,760. The Reasoning model handled 80,500 November requests and accounted for $3,441.38 of estimated model cost. |
| 2:20–3:10 | [November account C000015](https://ai-monetisation-intelligence.vercel.app/records?month=2026-11-01&plan=PLUS&segment=enterprise&from=usage&account=C000015#account-detail) | Open the model rows. This account made 540 requests, including 231 Reasoning requests, which cost about $9.88 of its $10.86. Contrast with the [October account](https://ai-monetisation-intelligence.vercel.app/records?month=2026-10-01&plan=PLUS&segment=enterprise&from=usage&account=C000015#account-detail). |
| 3:10–4:00 | [Routing cost scenario](https://ai-monetisation-intelligence.vercel.app/usage?month=2026-11-01&plan=PLUS&segment=enterprise#routing-scenario) | Show the editable 5%, 10% and 20% shifts from Reasoning to Balanced. Propose a one-week controlled pilot on eligible work. |

## Decision

The monetisation PM and serving engineering should define a one-week pilot for low-risk Plus Enterprise workflows. Start with a capped 10% routing shift inside the eligible slice. Compare cost per successful request against a holdout or paired workload evaluation. Example gates are at least 10% lower cost per successful request, task success within 1 percentage point of the holdout, and p95 latency within 5% of baseline. Treat these as proposed thresholds. Pause or revise the pilot if substitutable workflows are scarce or if the quality or latency gates fail.

The scenario estimates monthly savings of $151.14, $302.28 and $604.56 for 5%, 10% and 20% of all November Reasoning requests shifted to Balanced. It uses the aggregate rates for the selected month and does not forecast changes in demand, task quality, latency, or traffic eligibility. The synthetic observations and illustrative scenario require validation before they inform an operational decision. The account provides traceability, and one account is insufficient to establish representativeness.

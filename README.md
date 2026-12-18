# AI Monetisation Intelligence

**An executive decision-support dashboard for an AI subscription business.**

[Open the live application](https://ai-monetisation-intelligence.vercel.app) · [Current deployed application source](https://github.com/catarinaleandro/ai-monetisation-intelligence/tree/production/software-hardening) · [Production-readiness audit](https://github.com/catarinaleandro/ai-monetisation-intelligence/blob/docs/session-6-test-sheet/docs/session-6-test-sheet.md)

Built with Next.js, TypeScript, Supabase, Vercel, Gemini/Groq and n8n. The business and its data are fictional; the application is a working portfolio demonstration, not a financial report about a real company.

## Business problem and product objective

An AI subscription business must grow recurring revenue and customer engagement while controlling the variable cost of serving model requests. A monetisation product manager needs to know **which customer cohorts are changing, why the change matters, and what action should be investigated**, without treating AI-generated interpretations as verified facts.

The application combines revenue, AI usage, model economics, allowance pressure and conversion in a single decision-support workspace. Its objective is to shorten the path from a detected change to a traceable, human-reviewed next step. It supports investigation and scenario analysis rather than automatically changing prices, customer access or model routing.

### Product questions

- Is recurring subscription revenue growing, and is contribution margin improving or deteriorating?
- Are serving costs rising because of usage volume, model mix or cost per request?
- Which subscription plans and customer segments encounter allowance limits, and how does allowance exposure relate to conversion?
- Which cohorts warrant an investigation, and who should review a proposed action?

### User and workflow

The primary user is a monetisation product manager, supported by product analysts and authorized operators. They select a reporting month, subscription plan and customer segment; investigate a headline KPI; drill into its drivers; use AI to explain or query the evidence; and review a proposed action before authorizing a write or external delivery.

| Page | Decision it supports |
| --- | --- |
| Overview | Prioritize a change in revenue, margin, usage or allowance pressure. |
| Revenue | Investigate recurring revenue, paid accounts and subscription movement. |
| Usage & costs | Understand request volume and model serving economics; explore routing assumptions and contextual actions. |
| Allowances | Identify cohorts under allowance pressure and upgrade-prompt exposure. |
| Conversion | Compare simulated conversion rates by first-week allowance exposure; association, not causation. |
| Actions | Review investigation proposals and approval history within the selected scope. |

The reporting month, plan and customer segment travel with navigation in shareable URLs. The monthly economics and active-user charts also act as month selectors.

## System architecture

```mermaid
flowchart TD
    U["Product manager / authorized operator"] --> UI["Next.js dashboard on Vercel"]
    UI --> API["Server-side reporting and API handlers"]
    API --> DB["Supabase: synthetic source data, SQL aggregates, RLS"]
    DB --> API
    API --> Q["Verified KPI calculations and rules"]
    Q --> UI
    API --> LLM["Gemini / Groq: explanation, intent, draft"]
    LLM --> V["Validate output and scope"]
    V --> Q
    API --> N["n8n: selection-guide assessment"]
    G["Versioned selection guide"] --> N
    N --> R["Validate route: ready, needs info, unavailable"]
    R --> UI
    R -->|Explicit assess and save| A["Supabase assessment record"]
    UI --> H{"Human review of proposed action"}
    H -->|Reject / cancel| C["No external action"]
    H -->|Authorize| W["Staff-gated server action"]
    W --> E["Resend / Trello / GitHub / permitted planning write"]
    W --> L["Record audit trail and action receipt"]
```

The public dashboard reads synthetic aggregates; source observations remain read-only. Server-side routes validate inputs and responses, keep provider credentials out of the browser and apply quotas. Privileged staff operations are separated from public reporting. External integrations require their own configuration and authorized operation. The diagram shows the implemented application paths at a conceptual level; it does not assert that every production integration has passed all reliability or security checks.

## Deterministic, probabilistic and hybrid design

| Approach | Where it is used | Why |
| --- | --- | --- |
| **Deterministic** | SQL aggregation; revenue, MRR and contribution calculations; filter validation; the >5% month-on-month active-user trigger; scoped access checks and approval gates | Reproducible business facts and rules should not depend on a model. |
| **Probabilistic** | Natural-language interpretation, explanation wording and suggested action drafts | Allows different phrasing, context and exploratory questions, but may be wrong or ambiguous. |
| **Hybrid** | Explain with AI, Ask your data, action suggestions, and n8n selection assessment | Combine a model's language capabilities with verified calculations, fixed rules, bounded scope and human decisions. |

For example, Ask your data uses a model to classify a supported KPI request; deterministic server code retrieves the selected report and formats the actual number. Unsupported or unclear requests are refused rather than inventing figures. Explain with AI uses calculated current and previous-period results to explain the change. The 5% threshold is a deterministic trigger; AI can propose a response, but approval is a separate human step.

## Agent workflow and human control

The n8n selection assessment reads a reference guide and checks whether the selected reporting cohort has enough detail for a review. The workflow distinguishes:

- **Ready (R1):** a complete cohort selection.
- **Needs information (R2):** a required filter is missing; the user receives a targeted follow-up.
- **Unavailable:** the reference or assessment cannot be validated; the test copy refuses to persist a result when the guide is missing.

The app offers a read-only **Assess selection** preview and a separate **Assess and save** request. It checks input scope, validates response shape, and protects saved assessments using a scoped server-generated ownership token. The assessment's constrained write is not an arbitrary model-controlled tool. The current save path recomputes the result, so the exact preview is not yet cryptographically bound to the subsequently stored record (issue [#13](https://github.com/catarinaleandro/ai-monetisation-intelligence/issues/13)).

For business actions, a deterministic decline of more than 5% in active AI users can trigger an AI-generated investigation proposal. The reviewer can approve, reject or cancel. External email, Trello/GitHub actions and routing-assumption updates require explicit confirmation and applicable staff authorization; review does not itself execute an action. Receipts and audit records support verification and reconciliation. The original synthetic KPI data is not rewritten.

## Try the live demonstration

1. Open the [production dashboard](https://ai-monetisation-intelligence.vercel.app).
2. On Overview, select November 2026 and explore the KPI cards and **Explain with AI** for contribution margin.
3. Use **Ask your data** to query a supported KPI, then ask a follow-up such as “And last month?”.
4. Open [November 2026 · Plus · Enterprise in Usage & costs](https://ai-monetisation-intelligence.vercel.app/usage?month=2026-11-01&plan=PLUS&segment=enterprise) to investigate model costs and review an action without executing it.
5. Open [October 2026 · Plus · Enterprise in Actions](https://ai-monetisation-intelligence.vercel.app/actions?month=2026-10-01&plan=PLUS&segment=enterprise) to examine the scoped investigation proposal.

Public synthetic reporting does not require sign-in. Privileged actions require an authorized staff session and configured providers; no API keys or personal credentials are included here.

## Production-readiness assessment

The [full 24-check test sheet](https://github.com/catarinaleandro/ai-monetisation-intelligence/blob/docs/session-6-test-sheet/docs/session-6-test-sheet.md) records the data, software, AI and agent tests, evidence, limitations and GitHub issues as of 18 December 2026.

| Layer | Reliability | Safety |
| --- | --- | --- |
| Data | Red — scale benchmark (D3) | Red — historical actor attribution (D6) |
| Software | Amber — boundary and dependency coverage | Amber — incomplete deployed auth/HTML coverage |
| AI | Green — tested synthetic scope after fixes | Green — tested synthetic scope |
| Agents | Amber — error handling and retry consistency | Red — precise credential scope unverified (AG5) |

Selected results: 207,408 source records checked with zero tested integrity violations; RLS enabled on all 17 application tables; measured read-only load test reported 200 requests without errors and desktop Lighthouse 100/100 (LCP 0.4s; original load-test stdout not retained); AI golden set 12/12 on both runs and after fixes. An isolated n8n workflow run succeeded in 1.849 seconds with mocked model/storage; it is not evidence of live provider and persistence reliability.

**Release decision:** no-go for unrestricted production release. The public read-only synthetic demo can remain accessible. The top priorities are [verify least-privilege n8n persistence access (#12)](https://github.com/catarinaleandro/ai-monetisation-intelligence/issues/12), [verify an authentic attributed staff correction (#5)](https://github.com/catarinaleandro/ai-monetisation-intelligence/issues/5), and [optimize and retest aggregate query performance (#4)](https://github.com/catarinaleandro/ai-monetisation-intelligence/issues/4). Partial tests and simulated dependencies are not treated as full production passes. A real customer deployment would also require stronger isolation and end-to-end authorization, load, privacy and operational validation.

## Technical setup and implementation notes

The following setup details include earlier coursework configuration retained for reproducibility. The live release is on the [production hardening branch](https://github.com/catarinaleandro/ai-monetisation-intelligence/tree/production/software-hardening); refer to its [software hardening notes](https://github.com/catarinaleandro/ai-monetisation-intelligence/blob/production/software-hardening/docs/software-hardening.md) and [staff audit notes](https://github.com/catarinaleandro/ai-monetisation-intelligence/blob/production/software-hardening/docs/staff-audit-d6.md) for updated authorization and operational constraints. Legacy passphrase instructions below describe earlier exercise configuration, not the current staff authorization model.

## Run locally

Use Node.js 20.9 or later.

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and set `SUPABASE_PUBLISHABLE_KEY` to the project’s publishable key.
3. Run `npm run dev` and open [localhost:3000](http://localhost:3000).

Run `npm run build` to check the production build.

## Data and deployment

The existing Supabase project is `itnudfmbpehxglufpqib`. The dashboard reads `public.ai_monetisation_dashboard_v2()` via the Supabase Data API. The function returns month, plan and segment aggregates, including model usage, allowance reach, month-end paid accounts and MRR movement. Revenue is based on subscription coverage and prorated by calendar days, with the end date treated as the first uncovered day. MRR reflects coverage on the last day of the month. Model cost estimates use rounding by model and may differ slightly from the customer-rounded dashboard total. Monthly usage is attributed to the latest plan that started before the next month. It checks that the input records are flagged as synthetic. The original tables, data and views remain intact.

The included migrations record the functions already deployed to this project. A separate development database needs the source tables and views before applying this migration.

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in Vercel. The application reads them server-side and revalidates the overview every five minutes. The production deployment uses the Next.js framework preset.

## AI explanation

Set `GEMINI_API_KEY` as a server-side environment variable in Vercel, or in `.env.local` for local development. The contribution margin card sends only the selected filters to the server. The server calculates both periods from Supabase aggregates and asks Gemini 3.1 Flash-Lite to explain them. An undefined margin or an absent previous month is passed as null. The key stays on the server.

## Ask your data

The chat uses synthetic monthly KPIs for the selected plan and segment. In the deployed hardening version it sends scope and bounded user-turn context to the intent classifier, validates the classification, and calculates the answer from server-side Supabase aggregates. Suggested questions fill the input for review. Configure the server-side `GROQ_API_KEY` to use Groq `openai/gpt-oss-20b`. When it is absent, the chat uses the existing server-side `GEMINI_API_KEY`.

## AI suggestions

Overview and Actions check the selected month and filters when they load. A drop of more than 5% in monthly active AI users versus the prior calendar month, using the same plan and segment, can generate a proposed investigation task or data issue. The check skips missing months and zero prior-month counts. Groq is used when configured, with Gemini as the alternative. A proposal is saved for its reporting scope. Only a reviewer decision of Approve creates an inbox item. In the hardened deployment staff identity is supplied by the server, not a reviewer-entered name. Review history retains timestamps and scoped records.

For a new environment, apply the workflow migration, generate a random 32-byte hex key, configure it as the server-only `DASHBOARD_WORKFLOW_KEY`, and set the SHA-256 hex digest of that key in the private `dashboard_workflow.server_key` singleton row. Existing source figures are read through the existing aggregate endpoint.

## Conversion scenario

The Conversion page uses a separate, reproducible simulation of dated Free starts, allowance events, and paid starts through November 2026. Month and segment filter the signup cohorts. The plan filter stays available on the main dashboard pages. The comparison measures first-week allowance exposure and starts of paid plans on days 7–30, excludes earlier paid starts, and suppresses rates for incomplete cohorts. Scenario accounts are excluded from dashboard financial and usage metrics. The data generator gives higher-engagement accounts a greater probability of both reaching an allowance and converting, so the figures illustrate association only.

Existing Actions links with `demo=1` use their own browser inbox and review history. Both modes use the same 5% threshold. In the demo, October 2026 Plus / Enterprise and Plus / Small business provide two distinct proposals for review.

## Executive overview

The overview is designed for a monetisation product manager deciding whether to investigate recurring revenue, model serving cost, user engagement or allowance pressure. KPI comparisons use the same filters and default to the adjacent prior month. The optional trailing benchmark averages the preceding three consecutive months and displays a comparison only when all three compatible values are available. The decision panel stays on the adjacent prior-month comparison and links to scoped diagnostics. Chart data tables offer exact values alongside the interactive plots.

## Contextual email

From **Usage & costs**, choose a month, plan and segment, then open **Review contextual email**. The dashboard prefills an editable subject and body with the selected scope, serving cost, requests, prior month's figures when available and a dashboard link. Opening the form only checks whether configuration is present.

Set these server-side Vercel variables for Production and redeploy after adding or changing them:

- `RESEND_API_KEY`: a Resend API key with sending access.
- `RESEND_TEST_RECIPIENT`: one allowed email address. With the default test sender, use the address associated with your Resend account.
- `EMAIL_SEND_PASSPHRASE`: a unique, randomly generated passphrase of at least 24 characters. Enter it privately in the send form after reviewing the message.
- `RESEND_FROM_EMAIL` (optional): a sender under a verified Resend domain. Leave it unset to use `onboarding@resend.dev`.

The form asks for the recipient explicitly. The server permits only the configured address, validates the send passphrase and supplies a stable Resend idempotency key for the exact reviewed message. Use the provider dashboard and the recipient inbox to verify acceptance and receipt separately. Do not share credentials in coursework screenshots.

## Session 3 action workflows

Usage & costs also includes a scoped Supabase routing assumption, a reviewed Trello task and a reviewed GitHub issue. See the [setup, checkpoint drafts and evidence guide](docs/session-3-actions.md). Each action requires explicit review. The synthetic serving-cost observations remain read-only.

# AI Monetisation Intelligence

A Next.js executive dashboard for a fictional AI subscription product. The Supabase dataset is entirely synthetic.

The dashboard has six pages: Overview, Revenue, Usage & costs, Allowances, Conversion, and Actions. The reporting month, plan, and customer segment travel with navigation in shareable URLs. The monthly economics and active-user charts also act as month selectors.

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

The chat uses synthetic monthly KPIs for the selected plan and segment. It sends the latest question and up to three prior messages alongside the Supabase aggregates. Suggested questions fill the input for review. Configure the server-side `GROQ_API_KEY` to use Groq `openai/gpt-oss-20b`. When it is absent, the chat uses the existing server-side `GEMINI_API_KEY`.

## AI suggestions

Overview and Actions check the selected month and filters when they load. A drop of more than 5% in monthly active AI users versus the prior calendar month, using the same plan and segment, can generate a proposed investigation task or data issue. The check skips missing months and zero prior-month counts. Groq is used when configured, with Gemini as the alternative. A proposal is saved for its reporting scope. Only a reviewer decision of Approve creates an inbox item. Rejections and approvals are saved with the reviewer-entered name and timestamp. Inbox and review records are scoped to an HttpOnly browser session.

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

## Production security upgrade (staged, not deployed)

The application now requires an invited Supabase Auth member and operation-specific permissions.
Follow [the production hardening rollout](docs/production-hardening.md) before merging or deploying:
the matching SQL upgrade, private role assignments, independently scoped credentials, snapshot refresh
schedule and database/provider tests are mandatory. The earlier anonymous-demo setup above is historical
and must not be used for this hardened branch.

# AI Monetisation Intelligence

A Next.js executive dashboard for a fictional AI subscription product. The Supabase dataset is entirely synthetic.

The overview shows estimated subscription revenue, serving cost, simplified contribution, monthly active AI users, usage and allowance encounters. The month, subscription plan and customer segment selectors update the metrics and plan breakdown. The revenue and cost chart also acts as a month selector.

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

The dashboard checks the selected month and filters when it loads. A drop of more than 10% in monthly active AI users versus the prior calendar month, using the same plan and segment, can generate a proposed investigation task or data issue. The check skips missing months and zero prior-month counts. Groq is used when configured, with Gemini as the alternative. A proposal is saved for its reporting scope. Only a reviewer decision of Approve creates an inbox item. Rejections and approvals are saved with the reviewer-entered name and timestamp. Inbox and review records are scoped to an HttpOnly browser session.

For a new environment, apply the workflow migration, generate a random 32-byte hex key, configure it as the server-only `DASHBOARD_WORKFLOW_KEY`, and set the SHA-256 hex digest of that key in the private `dashboard_workflow.server_key` singleton row. Existing source figures are read through the existing aggregate endpoint.

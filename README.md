# AI Monetisation Intelligence

A Next.js executive dashboard for a fictional AI subscription product. The Supabase dataset is entirely synthetic.

The overview shows estimated subscription revenue, serving cost, simplified contribution, monthly active AI users, usage and allowance encounters. The reporting-month selector updates the metrics and plan breakdown. The revenue and cost chart also acts as a month selector.

## Run locally

Use Node.js 20.9 or later.

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and set `SUPABASE_PUBLISHABLE_KEY` to the project’s publishable key.
3. Run `npm run dev` and open [localhost:3000](http://localhost:3000).

Run `npm run build` to check the production build.

## Data and deployment

The existing Supabase project is `itnudfmbpehxglufpqib`. The dashboard reads `public.ai_monetisation_overview()` via the Supabase Data API. This function uses the existing `analytics.monthly_plan_metrics` view and returns monthly aggregates only. It checks that the input records are flagged as synthetic. The original tables, data and views remain intact.

The included migration records the function already deployed to this project. A separate development database needs the source tables and views before applying this migration.

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in Vercel. The application reads them server-side and revalidates the overview every five minutes. The production deployment uses the Next.js framework preset.

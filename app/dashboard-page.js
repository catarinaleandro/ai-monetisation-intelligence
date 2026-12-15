import { dashboardSession } from "../lib/auth";
import Overview from "./overview";
import { dashboardHref } from "./dashboard-navigation";
import { getDashboard, getConversion } from "../lib/supabase";

export default async function DashboardPage({ section, searchParams }) {
  const session = await dashboardSession();
  const [rows, query, conversion] = await Promise.all([getDashboard(), searchParams,
    section.id === "conversion" ? getConversion() : null]);
  const filters = {
    month: typeof query?.month === "string" ? query.month : "",
    plan: typeof query?.plan === "string" ? query.plan : "",
    segment: typeof query?.segment === "string" ? query.segment : "",
  };

  return (
    <>
      <header className="topbar">
        <div className="shell topbar-inner">
          <a href="/" className="brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>AI Monetisation Intelligence</a>
          <span className="badge"><span aria-hidden="true" />Synthetic data</span>{session ? <form method="post" action="/api/sign-out"><button type="submit">Sign out</button></form> : <a href="/sign-in">Staff sign in</a>}
        </div>
      </header>
      <main className="shell">
        {rows?.length ? <Overview key={dashboardHref(section.href, filters)} rows={rows} section={section} initialFilters={filters} conversion={conversion} role={session?.role ?? null} demo={section.id === "actions" && query?.demo === "1"} /> : (
          <section className="panel unavailable">
            <h1>{rows ? "No reporting months yet" : "Overview temporarily unavailable"}</h1>
            <p>{rows ? "The synthetic dataset returned no monthly results." : "The dashboard could not load the synthetic data from Supabase."}</p>
            <a href={dashboardHref(section.href, filters)}>Reload dashboard</a>
          </section>
        )}
        <footer><span>Synthetic data for a fictional subscription product</span><span>Amounts in USD</span></footer>
      </main>
    </>
  );
}

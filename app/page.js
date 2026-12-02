import Overview from "./overview";
import { getDashboard } from "../lib/supabase";

export default async function Home() {
  const rows = await getDashboard();

  return (
    <>
      <header className="topbar">
        <div className="shell topbar-inner">
          <a href="/" className="brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>AI Monetisation Intelligence</a>
          <span className="badge"><span aria-hidden="true" />Synthetic data</span>
        </div>
      </header>
      <main className="shell">
        <section className="intro" aria-labelledby="title">
          <h1 id="title">Executive overview</h1>
          <p>Track what subscribers pay, what AI costs to serve, and what’s left over.</p>
        </section>
        {rows?.length ? <Overview rows={rows} /> : (
          <section className="panel unavailable">
            <h2>{rows ? "No reporting months yet" : "Overview temporarily unavailable"}</h2>
            <p>{rows ? "The synthetic dataset returned no monthly results." : "The dashboard could not load the synthetic data from Supabase."}</p>
            <a href="/">Reload overview</a>
          </section>
        )}
        <footer><span>Synthetic data for a fictional subscription product</span><span>Amounts in USD</span></footer>
      </main>
    </>
  );
}

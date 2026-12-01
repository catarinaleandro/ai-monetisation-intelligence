import Overview from "./overview";
import { getOverview } from "../lib/supabase";

export default async function Home() {
  const months = await getOverview();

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
          <p>Subscription economics and AI usage for a fictional product.</p>
        </section>
        {months?.length ? <Overview months={months} /> : (
          <section className="panel unavailable">
            <h2>{months ? "No reporting months yet" : "Overview temporarily unavailable"}</h2>
            <p>{months ? "The synthetic dataset returned no monthly results." : "The dashboard could not load the synthetic data from Supabase."}</p>
            <a href="/">Reload overview</a>
          </section>
        )}
        <footer>Synthetic dataset · Fictional product · USD</footer>
      </main>
    </>
  );
}

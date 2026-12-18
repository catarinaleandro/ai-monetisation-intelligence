import { redirect } from "next/navigation";
import { dashboardSession } from "../../lib/auth";

export default async function SignIn({ searchParams }) {
  if (await dashboardSession()) redirect("/");
  const failure = (await searchParams)?.error;
  return <main className="shell">
    <section className="panel" style={{maxWidth:460, margin:"10vh auto", padding:"32px"}}>
      <h1>Sign in to AI Monetisation Intelligence</h1>
      <p>Public reports are available without signing in. Account records, AI requests and privileged actions require an authorized account.</p>
      {failure && <p role="alert">Sign-in unsuccessful. Check your credentials or contact the dashboard administrator.</p>}
      <form method="post" action="/api/sign-in" style={{display:"grid", gap:"12px"}}>
        <label htmlFor="email">Email</label>
        <input name="email" id="email" type="email" required autoComplete="username" maxLength={254}/>
        <label htmlFor="password">Password</label>
        <input name="password" id="password" type="password" required autoComplete="current-password" maxLength={512}/>
        <button type="submit">Sign in</button>
      </form>
    </section>
  </main>;
}

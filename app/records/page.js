import { redirect } from "next/navigation";
import { dashboardSession } from "../../lib/auth";
import Link from "next/link";
import { dashboardHref, recordsHref } from "../dashboard-navigation";
import { getAccountRecords } from "../../lib/supabase";
import styles from "./records.module.css";

export const metadata = { title: "Account-month records | AI Monetisation Intelligence" };

const count = new Intl.NumberFormat("en-US");
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const modelUsd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
const monthName = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const origins = {
  revenue: { href: "/revenue", label: "Revenue" },
  usage: { href: "/usage", label: "Usage & costs" },
};
const orders = { cost: "Highest serving cost", requests: "Most requests", account: "Account ID" };

function text(value, length) {
  return typeof value === "string" ? value.trim().slice(0, length) : "";
}

function label(value) {
  if (!value) return "";
  return value[0].toUpperCase() + value.slice(1).toLowerCase().replaceAll("_", " ");
}

function AccountDetail({ entry, selected, month, clearHref }) {
  if (!selected) return null;
  return <section className={styles.detail} id="account-detail" aria-labelledby="account-title" tabIndex={-1}>
    <h2 id="account-title">{entry ? "Account " + entry.id : "Account not found in this selection"}</h2>
    {entry ? <>
      <p>{monthName.format(new Date(month))} · {label(entry.plan)} · {label(entry.segment)}</p>
      <p>{count.format(entry.requests)} requests · {count.format(entry.units)} compute units · {usd.format(entry.cost_cents / 100)} serving cost · {count.format(entry.encounters)} allowance encounters</p>
      <div className={styles.scroll} role="region" aria-label="Selected account model rows" tabIndex={0}>
        <table>
          <caption>Underlying model usage</caption>
          <thead><tr><th scope="col">Usage record</th><th scope="col">Model</th><th scope="col">Requests</th><th scope="col">Compute units</th><th scope="col">Cost (USD)</th></tr></thead>
          <tbody>{entry.models.map(model => <tr key={model.id}>
            <th scope="row">{model.id}</th><td>{model.model}</td><td>{count.format(model.requests)}</td>
            <td>{count.format(model.units)}</td><td>{modelUsd.format(model.cost_usd)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p>Account cost is rounded after summing the underlying model costs.</p>
    </> : <p>No synthetic account matches that ID within the selected month, plan and segment.</p>}
    <Link href={clearHref} prefetch={false}>Close account detail</Link>
  </section>;
}

export default async function AccountRecords({ searchParams }) {
  const session = await dashboardSession();
  if (!session) redirect("/sign-in");
  if (!["auditor","operator"].includes(session.role)) return <main className="shell"><h1>Access restricted</h1><p>Only authorized account auditors and operators can view individual account records.</p><Link href="/">Return to overview</Link></main>;
  const query = await searchParams;
  const month = text(query?.month, 10);
  const scope = {
    month: /^\d{4}-(0[1-9]|1[0-2])-01$/.test(month) ? month : "",
    plan: text(query?.plan, 32),
    segment: text(query?.segment, 48),
  };
  const from = query?.from === "usage" ? "usage" : "revenue";
  const search = text(query?.q, 64);
  const account = text(query?.account, 64);
  const sort = Object.hasOwn(orders, query?.sort) ? query.sort : "cost";
  const page = Math.min(1000, Math.max(1, Number.parseInt(query?.page, 10) || 1));
  const data = await getAccountRecords({ ...scope, search, sort, page, account });
  const filters = { ...scope, month: data?.month ?? scope.month };
  const origin = origins[from];
  const href = (options = {}) => recordsHref(filters, { from, q: search, sort, ...options });
  const scopedMonth = filters.month ? monthName.format(new Date(filters.month)) : "Latest reporting month";

  return <>
    <header className="topbar"><div className="shell topbar-inner">
      <Link href={dashboardHref("/", filters)} className="brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>AI Monetisation Intelligence</Link>
      <span className="badge"><span aria-hidden="true" />Synthetic data</span>
    </div></header>
    <main className={"shell " + styles.page}>
      <a href="#record-controls" className="dashboard-skip">Skip to record controls</a>
      <nav className={styles.path} aria-label="Record navigation">
        <Link href={dashboardHref("/", filters)}>Overview</Link>
        <Link href={dashboardHref(origin.href, filters)}>Back to {origin.label}</Link>
      </nav>
      <section className="intro">
        <h1>Account-month records</h1>
        <p>Trace usage and serving cost from the diagnostic to individual synthetic accounts.</p>
      </section>
      <p id="record-controls" tabIndex={-1} className={styles.scope}>
        {scopedMonth} · {label(filters.plan) || "All plans"} · {label(filters.segment) || "All segments"}
      </p>
      {!data ? <section className={styles.status} role="alert">
        <h2>Account records temporarily unavailable</h2>
        <p>The records could not be loaded. Retry with the same selection or return to the diagnostic.</p>
        <a href={href({ page, account })}>Retry loading records</a>
      </section> : <>
        <dl className={styles.stats} aria-label="Totals for all accounts in this cohort">
          <div><dt>Account-months</dt><dd>{count.format(data.totals.accounts)}</dd></div>
          <div><dt>Active AI users</dt><dd>{count.format(data.totals.active)}</dd></div>
          <div><dt>AI requests</dt><dd>{count.format(data.totals.requests)}</dd></div>
          <div><dt>Est. serving cost</dt><dd>{usd.format(data.totals.cost_cents / 100)}</dd></div>
        </dl>
        <form className={styles.controls} action="/records" method="get" role="search" aria-label="Filter synthetic accounts">
          <input name="month" type="hidden" value={filters.month} />
          {filters.plan && <input name="plan" type="hidden" value={filters.plan} />}
          {filters.segment && <input name="segment" type="hidden" value={filters.segment} />}
          <input name="from" type="hidden" value={from} />
          <label>Account ID starts with<input type="search" name="q" defaultValue={search} maxLength={64} /></label>
          <label>Sort by<select name="sort" defaultValue={sort}>
            {Object.entries(orders).map(([id, option]) => <option value={id} key={id}>{option}</option>)}
          </select></label>
          <button type="submit">Apply</button>
          <Link href={recordsHref(filters, { from })} prefetch={false}>Reset record controls</Link>
          <Link href={recordsHref({}, { from })} prefetch={false}>Reset all filters</Link>
        </form>
        <AccountDetail entry={data.selected} selected={account} month={filters.month} clearHref={href({ page: data.page })} />
        <p role="status"><strong>{count.format(data.matches)} matching records</strong> · Cohort totals above include all accounts.</p>
        {data.rows.length ? <>
          <div className={styles.scroll} role="region" aria-label="Account records table" tabIndex={0}>
            <table>
              <caption>Synthetic accounts · rows {(data.page - 1) * data.pageSize + 1}–{(data.page - 1) * data.pageSize + data.rows.length} of {count.format(data.matches)}</caption>
              <thead><tr><th scope="col">Account ID</th><th scope="col">Plan</th><th scope="col">Segment</th><th scope="col">Requests</th><th scope="col">Serving cost (USD)</th><th scope="col">Active</th></tr></thead>
              <tbody>{data.rows.map(row => <tr key={row.id}>
                <th scope="row"><Link href={href({ page: data.page, account: row.id }) + "#account-detail"} prefetch={false} aria-current={account === row.id ? "true" : undefined}>{row.id}</Link></th>
                <td>{label(row.plan)}</td><td>{label(row.segment)}</td><td>{count.format(row.requests)}</td>
                <td>{usd.format(row.cost_cents / 100)}</td><td>{row.requests > 0 ? "Yes" : "No"}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <nav className={styles.pagination} aria-label="Record pages">
            {data.page > 1 && <Link href={href({ page: data.page - 1, account })} prefetch={false}>Previous page</Link>}
            <span>Page {count.format(data.page)} of {count.format(data.pages)}</span>
            {data.page < data.pages && <Link href={href({ page: data.page + 1, account })} prefetch={false}>Next page</Link>}
          </nav>
        </> : <section className={styles.status}>
          <h2>{search ? "No account IDs match this search" : "No account records in this selection"}</h2>
          <p>{search ? "Try a shorter account ID prefix or reset the record controls." : "Reset filters or pick another scope from the diagnostic."}</p>
        </section>}
      </>}
      <footer><span>Synthetic data for a fictional subscription product</span><span>Amounts in USD</span></footer>
    </main>
  </>;
}

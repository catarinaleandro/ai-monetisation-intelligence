const count = new Intl.NumberFormat("en-US");
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });
const monthName = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const dateName = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

const fields = [
  "signups", "earlyConversions", "limitAccounts", "otherAccounts",
  "limitConversions", "otherConversions", "plus", "pro", "team",
];

function groupCohorts(rows, segment) {
  const monthly = new Map();
  for (const row of rows) {
    if (segment && row.segment !== segment) continue;
    const cohort = monthly.get(row.month) ?? { month: row.month, complete: true };
    cohort.complete &&= row.complete;
    for (const field of fields) cohort[field] = (cohort[field] ?? 0) + (row[field] ?? 0);
    monthly.set(row.month, cohort);
  }
  return [...monthly.values()].sort((left, right) => left.month.localeCompare(right.month));
}

function rate(converted, eligible) {
  return eligible > 0 ? percent.format(converted / eligible) : "—";
}

export default function Conversion({ report, month, segment, selectMonth }) {
  if (!report) return <p className="filter-empty" role="status">Conversion data is temporarily unavailable.</p>;

  const cohorts = groupCohorts(report.rows, segment);
  const selected = cohorts.find(cohort => cohort.month === month);
  const latest = cohorts.findLast(cohort => cohort.complete);
  const groups = selected?.complete ? [
    { label: "Reached an allowance", eligible: selected.limitAccounts, converted: selected.limitConversions },
    { label: "No allowance reached", eligible: selected.otherAccounts, converted: selected.otherConversions },
  ] : [];

  return (
    <div className="dashboard-page-content conversion">
      <p className="conversion-note">Simulated signup cohorts · Observed through {dateName.format(new Date(report.observedThrough))}. These accounts are modelled independently of the dashboard’s revenue and usage totals.</p>
      {selected?.complete ? <div className="monetisation-detail">
        <section className="panel detail-panel" aria-labelledby="conversion-comparison">
          <h2 id="conversion-comparison">Conversion by allowance exposure</h2>
          <p>{monthName.format(new Date(month))} · {count.format(selected.signups)} Free signups</p>
          <ul className="detail-bars model-bars">
            {groups.map(group => <li key={group.label}>
              <span>{group.label}</span>
              <span className="model-track" aria-hidden="true"><i style={{ width: (group.eligible ? 100 * group.converted / group.eligible : 0) + "%" }} /></span>
              <strong>{rate(group.converted, group.eligible)}</strong>
              <small>{count.format(group.converted)} of {count.format(group.eligible)} eligible accounts converted</small>
            </li>)}
          </ul>
        </section>
        <section className="panel detail-panel" aria-labelledby="converted-plans">
          <h2 id="converted-plans">Plans chosen after week one</h2>
          <dl className="detail-stats">
            {["Plus", "Pro", "Team"].map(plan => <div key={plan}>
              <dt>{plan}</dt><dd>{count.format(selected[plan.toLowerCase()])}</dd>
            </div>)}
            <div><dt>Earlier conversions excluded from comparison</dt><dd>{count.format(selected.earlyConversions)}</dd></div>
          </dl>
        </section>
      </div> : <section className="panel detail-panel conversion-incomplete">
        <h2>Conversion comparison unavailable</h2>
        <p>{selected ? "This signup cohort is still within its 30-day observation window." : "No simulated signups match this selection."}</p>
        {latest && <button type="button" onClick={() => selectMonth(latest.month)}>
          View {monthName.format(new Date(latest.month))}
        </button>}
      </section>}
      <section className="panel plan-panel" aria-labelledby="conversion-cohorts">
        <div className="section-heading"><h2 id="conversion-cohorts">Monthly signup cohorts</h2></div>
        <div className="table-wrap">
          <table role="table">
            <thead role="rowgroup"><tr role="row">
              <th scope="col" role="columnheader">Signup month</th>
              <th scope="col" role="columnheader">Free signups</th>
              <th scope="col" role="columnheader">Reached an allowance</th>
              <th scope="col" role="columnheader">No allowance reached</th>
            </tr></thead>
            <tbody role="rowgroup">{cohorts.map(cohort => (
              <tr key={cohort.month} role="row">
                <th scope="row" role="rowheader"><button type="button" aria-pressed={month === cohort.month}
                  onClick={() => selectMonth(cohort.month)}>{monthName.format(new Date(cohort.month))}</button></th>
                <td role="cell" data-label="Free signups">{count.format(cohort.signups)}</td>
                <td role="cell" data-label="Reached an allowance">{cohort.complete ? rate(cohort.limitConversions, cohort.limitAccounts) : "In progress"}</td>
                <td role="cell" data-label="No allowance reached">{cohort.complete ? rate(cohort.otherConversions, cohort.otherAccounts) : "In progress"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
      <details className="definitions">
        <summary>How conversion is measured</summary>
        <p>Accounts enter a cohort when they start Free. The comparison includes accounts still on Free after the first seven days. Allowance exposure is measured in those seven days. Conversion means starting a paid plan from day 7 through day 30 after the Free start date. Rates appear once the entire monthly cohort has completed 30 days of follow-up.</p>
        <p>The simulation gives highly engaged accounts a greater chance of both reaching a limit and upgrading. The comparison illustrates an association and cannot establish a causal effect.</p>
      </details>
    </div>
  );
}

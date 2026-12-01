"use client";

import { useState } from "react";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const count = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const monthName = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

function change(current, prior, points) {
  if (prior == null || current == null || (!points && prior === 0)) return null;
  return points ? current - prior : 100 * (current - prior) / Math.abs(prior);
}

function Metric({ label, value, previous, format, points = false, lowerIsBetter = false }) {
  const delta = change(value, previous, points);
  const rounded = delta === null ? null : Number(delta.toFixed(1));
  const tone = rounded === null || rounded === 0 ? "" : (rounded > 0) !== lowerIsBetter ? "good" : "watch";

  return (
    <article className="metric">
      <h2>{label}</h2>
      <div className="metric-value">{value == null ? "—" : format(value)}</div>
      <p className="comparison">
        {rounded === null ? "No monthly comparison" : <>
          <span className={tone}>{rounded > 0 ? "+" : ""}{rounded.toFixed(1)}{points ? " pp" : "%"}</span> vs prior month
        </>}
      </p>
    </article>
  );
}

function EconomicsChart({ months, month, selectMonth }) {
  const peak = Math.max(1, ...months.flatMap(row => [row.revenue, row.servingCost]));
  const step = Math.max(1, Math.ceil(peak / 5 / 1000) * 1000);
  const scale = step * 5;
  const ticks = Array.from({ length: 6 }, (_, index) => scale - index * step);

  return (
    <section className="panel chart-panel" aria-labelledby="economics">
      <div className="chart-header">
        <div><h2 id="economics">Revenue and serving cost</h2><p>Monthly estimates in USD</p></div>
        <div className="legend"><span><i className="revenue" />Revenue</span><span><i className="cost" />Serving cost</span></div>
      </div>
      <div className="plot">
        <div className="ticks" aria-hidden="true">{ticks.map(tick => <span key={tick}>${compact.format(tick)}</span>)}</div>
        <div className="gridlines" aria-hidden="true">{ticks.map(tick => <i key={tick} />)}</div>
        <div className="bars">
          {months.map(row => (
            <button type="button" key={row.month} className="bar-button"
              aria-pressed={row.month === month}
              aria-label={monthName.format(new Date(row.month)) + ", revenue " + usd.format(row.revenue) + ", serving cost " + usd.format(row.servingCost)}
              title={usd.format(row.revenue) + " revenue · " + usd.format(row.servingCost) + " serving cost"}
              onClick={() => selectMonth(row.month)}>
              <span className="bar-pair" aria-hidden="true">
                <i className="bar revenue" style={{ height: 100 * row.revenue / scale + "%" }} />
                <i className="bar cost" style={{ height: 100 * row.servingCost / scale + "%" }} />
              </span>
              <span className="bar-label">{monthShort.format(new Date(row.month))}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function PlanTable({ current }) {
  return (
    <section className="panel plan-panel" aria-labelledby="plans">
      <div className="section-heading"><h2 id="plans">Plan performance</h2><p>{monthName.format(new Date(current.month))} · Synthetic data</p></div>
      <div className="table-scroll" role="region" aria-label="Plan performance table" tabIndex={0}>
        <table>
          <thead><tr>
            <th scope="col">Plan</th><th scope="col">Active AI users</th><th scope="col">Est. revenue</th>
            <th scope="col">Est. serving cost</th><th scope="col">Contribution</th><th scope="col">Allowance encounters</th>
          </tr></thead>
          <tbody>{current.plans.map(plan => (
            <tr key={plan.id}>
              <th scope="row"><span className="plan-name">{plan.name}</span></th>
              <td>{count.format(plan.activeUsers)}</td><td>{usd.format(plan.revenue)}</td>
              <td>{usd.format(plan.servingCost)}</td>
              <td className={plan.contribution < 0 ? "watch" : ""}>{usd.format(plan.contribution)}</td>
              <td>{count.format(plan.allowanceEncounters)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

export default function Overview({ months }) {
  const [month, setMonth] = useState(months.at(-1).month);
  const index = months.findIndex(row => row.month === month);
  const current = months[index];
  const prior = months[index - 1];

  return (
    <>
      <div className="period">
        <p><strong>Dataset window</strong> <span>{monthName.format(new Date(months[0].month))} – {monthName.format(new Date(months.at(-1).month))}</span></p>
        <label>Reporting month <select value={month} onChange={event => setMonth(event.target.value)}>
          {[...months].reverse().map(row => <option key={row.month} value={row.month}>{monthName.format(new Date(row.month))}</option>)}
        </select></label>
      </div>
      <section className="metrics" aria-label="Key metrics">
        <Metric label="Est. subscription revenue" value={current.revenue} previous={prior?.revenue} format={usd.format} />
        <Metric label="Est. AI serving cost" value={current.servingCost} previous={prior?.servingCost} format={usd.format} lowerIsBetter />
        <Metric label="Contribution margin" value={current.margin} previous={prior?.margin} format={value => value.toFixed(2) + "%"} points />
        <Metric label="Monthly active AI users" value={current.activeUsers} previous={prior?.activeUsers} format={count.format} />
      </section>
      <div className="analysis">
        <EconomicsChart months={months} month={month} selectMonth={setMonth} />
        <section className="panel signals" aria-labelledby="signals">
          <h2 id="signals">Usage and contribution</h2>
          <p>{monthName.format(new Date(month))}</p>
          <dl>
            <div><dt>AI requests</dt><dd title={count.format(current.requests)}>{compact.format(current.requests)}</dd></div>
            <div><dt>Allowance encounters</dt><dd>{count.format(current.allowanceEncounters)}</dd></div>
            <div><dt>Simplified contribution</dt><dd>{usd.format(current.contribution)}</dd></div>
          </dl>
        </section>
      </div>
      <PlanTable current={current} />
      <details className="definitions">
        <summary>Metric definitions and data source</summary>
        <dl>
          <div><dt>Estimated subscription revenue</dt><dd>Sum of plan prices for accounts with at least one AI request in the reporting month.</dd></div>
          <div><dt>AI serving cost</dt><dd>Model-specific compute units multiplied by synthetic serving rates, summed after rounding each account’s monthly cost to cents.</dd></div>
          <div><dt>Simplified contribution</dt><dd>Estimated revenue less AI serving cost. Contribution margin divides that amount by estimated revenue.</dd></div>
          <div><dt>Monthly active AI users</dt><dd>Accounts with at least one AI request during the month.</dd></div>
          <div><dt>Allowance encounters</dt><dd>Sum of recorded allowance-reached events. An account can have multiple encounters.</dd></div>
          <div><dt>Source</dt><dd>Monthly aggregates from the existing Supabase analytics views. All figures use synthetic data.</dd></div>
        </dl>
      </details>
    </>
  );
}

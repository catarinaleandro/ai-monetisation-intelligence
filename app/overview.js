"use client";

import { useMemo, useState } from "react";
import AskData from "./ask-data";
import MonetisationDetail from "./monetisation-detail";
import WorkflowCard from "./workflow";
import MarginExplanation from "./margin-explanation";
import { marginChange, previousMonth, reportByMonth, segmentLabel } from "../lib/dashboard";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const count = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const monthName = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

function change(current, prior, points) {
  if (points) return marginChange(current, prior);
  if (prior == null || current == null || prior === 0) return null;
  return 100 * (current - prior) / Math.abs(prior);
}

function Metric({ label, value, previous, format, points = false, lowerIsBetter = false, children }) {
  const delta = change(value, previous, points);
  const rounded = delta === null ? null : Number(delta.toFixed(1));
  const tone = rounded === null || rounded === 0 ? "" : (rounded > 0) !== lowerIsBetter ? "good" : "watch";

  return (
    <article className="metric">
      <h2>{label}</h2>
      <div className="metric-value">{value == null ? "—" : format(value)}</div>
      <p className="comparison">
        {value == null && points ? "Margin requires positive revenue" : rounded === null ? "No monthly comparison" : <>
          <span className={tone}>{rounded > 0 ? "+" : ""}{rounded.toFixed(1)}{points ? " pp" : "%"}</span> vs prior month
        </>}
      </p>
      {children}
    </article>
  );
}

function EconomicsChart({ months, month, selectMonth }) {
  const peak = Math.max(1, ...months.flatMap(row => [row.revenue, row.servingCost]));
  const targetStep = peak / 5;
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, targetStep)));
  const multiple = [1, 2, 2.5, 5, 10].find(value => value * magnitude >= targetStep);
  const step = multiple * magnitude;
  const scale = step * 5;
  const ticks = Array.from({ length: 6 }, (_, index) => scale - index * step);

  return (
    <section className="panel chart-panel" aria-labelledby="economics">
      <div className="chart-header">
        <div><h2 id="economics">Subscription revenue and AI serving cost</h2><p>Monthly estimates in USD. Select a month to drill in.</p></div>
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
      <div className="table-wrap">
        <table role="table">
          <thead role="rowgroup"><tr role="row">
            <th scope="col" role="columnheader">Plan</th><th scope="col" role="columnheader">Active AI users</th><th scope="col" role="columnheader">Est. revenue</th>
            <th scope="col" role="columnheader">Est. serving cost</th><th scope="col" role="columnheader">Contribution</th><th scope="col" role="columnheader">Allowance encounters</th>
          </tr></thead>
          <tbody role="rowgroup">{current.plans.map(plan => (
            <tr key={plan.id} role="row">
              <th scope="row" role="rowheader"><span className="plan-name">{plan.name}</span></th>
              <td role="cell" data-label="Active AI users">{count.format(plan.activeUsers)}</td>
              <td role="cell" data-label="Est. revenue">{usd.format(plan.revenue)}</td>
              <td role="cell" data-label="Est. serving cost">{usd.format(plan.servingCost)}</td>
              <td role="cell" data-label="Contribution" className={plan.contribution < 0 ? "watch" : ""}>{usd.format(plan.contribution)}</td>
              <td role="cell" data-label="Allowance encounters">{count.format(plan.allowanceEncounters)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

function MonthlyBrief({ current, prior }) {
  const costLeader = current.plans.reduce((leader, plan) =>
    !leader || plan.servingCost > leader.servingCost ? plan : leader, null);
  const costShare = costLeader && current.servingCost > 0
    ? Math.round(100 * costLeader.servingCost / current.servingCost)
    : null;
  const contributionDelta = change(current.contribution, prior?.contribution, false);
  const roundedDelta = contributionDelta === null ? null : Number(contributionDelta.toFixed(1));

  return (
    <section className="signals" aria-labelledby="signals">
      <div className="brief-header">
        <p className="eyebrow">{monthName.format(new Date(current.month))}</p>
        <h2 id="signals">Monthly brief</h2>
      </div>
      <p className="brief-copy">{costShare === null
        ? "Serving cost share is unavailable for this month."
        : <><strong>{costLeader.name}</strong> accounted for <strong>{costShare}%</strong> of estimated AI serving cost.</>}</p>
      <dl>
        <div>
          <dt>Simplified contribution</dt>
          <dd>
            {usd.format(current.contribution)}
            {roundedDelta !== null && <small className="brief-delta">
              {roundedDelta > 0 ? "+" : ""}{roundedDelta.toFixed(1)}% vs prior month
            </small>}
          </dd>
        </div>
        <div><dt>AI requests</dt><dd>{count.format(current.requests)}</dd></div>
        <div><dt>Allowance encounters</dt><dd>{count.format(current.allowanceEncounters)}</dd></div>
      </dl>
    </section>
  );
}

export default function Overview({ rows }) {
  const { reportingMonths, plans, segments } = useMemo(() => ({
    reportingMonths: [...new Set(rows.map(row => row.month))].sort(),
    plans: [...new Map(rows.map(row => [row.planId, row.planName]))],
    segments: [...new Set(rows.map(row => row.segment))].sort(),
  }), [rows]);
  const [month, setMonth] = useState(reportingMonths.at(-1));
  const [plan, setPlan] = useState("");
  const [segment, setSegment] = useState("");
  const months = useMemo(() => reportByMonth(rows, plan, segment), [rows, plan, segment]);
  const current = months.find(row => row.month === month);
  const prior = months.find(row => row.month === previousMonth(month));

  return (
    <>
      <div className="period">
        <p><strong>Dataset window</strong> <span>{monthName.format(new Date(reportingMonths[0]))} – {monthName.format(new Date(reportingMonths.at(-1)))}</span></p>
        <div className="filters">
          <label>Reporting month <select value={month} onChange={event => setMonth(event.target.value)}>
            {[...reportingMonths].reverse().map(value => <option key={value} value={value}>{monthName.format(new Date(value))}</option>)}
          </select></label>
          <label>Subscription plan <select value={plan} onChange={event => setPlan(event.target.value)}>
            <option value="">All plans</option>
            {plans.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <label>Customer segment <select value={segment} onChange={event => setSegment(event.target.value)}>
            <option value="">All segments</option>
            {segments.map(value => <option key={value} value={value}>{segmentLabel(value)}</option>)}
          </select></label>
        </div>
      </div>
      {current ? <>
        <section className="metrics" aria-label="Key metrics">
          <Metric label="Month-end MRR" value={current.mrr} previous={prior?.mrr} format={usd.format} />
          <Metric label="Est. subscription revenue" value={current.revenue} previous={prior?.revenue} format={usd.format} />
          <Metric label="Est. AI serving cost" value={current.servingCost} previous={prior?.servingCost} format={usd.format} lowerIsBetter />
          <Metric label="Contribution margin (%)" value={current.margin} previous={prior?.margin} format={value => value.toFixed(2) + "%"} points>
            <MarginExplanation key={JSON.stringify([month, plan, segment])} filters={{ month, plan, segment }} />
          </Metric>
          <Metric label="Monthly active AI users" value={current.activeUsers} previous={prior?.activeUsers} format={count.format} />
        </section>
        <div className="analysis">
          <EconomicsChart months={months} month={month} selectMonth={setMonth} />
          <MonthlyBrief current={current} prior={prior} />
        </div>
        <MonetisationDetail current={current} prior={prior} />
        <PlanTable current={current} />
      </> : <p className="filter-empty" role="status">No data matches these filters. Choose a different plan or customer segment.</p>}
      <WorkflowCard key={JSON.stringify([month, plan, segment])} filters={{ month, plan, segment }} />
      {current && <AskData filters={{ month, plan, segment }} />}
      <details className="definitions">
        <summary>Metric definitions and data source</summary>
        <dl>
          <div><dt>Estimated subscription revenue</dt><dd>Plan prices prorated by covered calendar days, regardless of AI usage. Subscription end dates are treated as the first uncovered day.</dd></div>
          <div><dt>Month-end MRR</dt><dd>Monthly list-price run rate for subscriptions covering the last day of the selected month. This is a synthetic estimate from subscription dates.</dd></div>
          <div><dt>AI serving cost</dt><dd>Model-specific compute units multiplied by synthetic serving rates, summed after rounding each account’s monthly cost to cents.</dd></div>
          <div><dt>Simplified contribution</dt><dd>Estimated revenue less AI serving cost. Contribution margin divides that amount by estimated revenue.</dd></div>
          <div><dt>Monthly active AI users</dt><dd>Accounts with at least one AI request during the month.</dd></div>
          <div><dt>Allowance encounters</dt><dd>Sum of recorded allowance-reached events. An account can have multiple encounters.</dd></div>
          <div><dt>Allowance reach rate</dt><dd>Share of accounts with at least one AI request that also reached an allowance during the month. One account is counted once.</dd></div>
          <div><dt>Source</dt><dd>Monthly aggregates from the existing Supabase analytics views. All figures use synthetic data.</dd></div>
        </dl>
      </details>
    </>
  );
}

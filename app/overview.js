"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { dashboardHref, sections } from "./dashboard-navigation";
import AskData from "./ask-data";
import Conversion from "./conversion";
import { AllowanceByPlan, AllowancePressure, ModelCosts, PlanContribution, RevenueMovement } from "./monetisation-detail";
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

const economicsSeries = [
  { key: "revenue", label: "Revenue", format: usd.format },
  { key: "servingCost", label: "Serving cost", format: usd.format, style: "cost" },
];
const activeUsersSeries = [{ key: "activeUsers", label: "Active AI users", format: count.format }];

function MonthlyChart({ months, month, selectMonth, title, currency = false, series }) {
  const peak = Math.max(1, ...months.flatMap(row => series.map(item => row[item.key])));
  const targetStep = peak / 5;
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, targetStep)));
  const multiple = [1, 2, 2.5, 5, 10].find(value => value * magnitude >= targetStep);
  const step = multiple * magnitude;
  const scale = step * 5;
  const ticks = Array.from({ length: 6 }, (_, index) => scale - index * step);

  return (
    <section className="panel chart-panel" aria-labelledby="economics">
      <div className="chart-header">
        <div><h2 id="economics">{title}</h2><p>{currency ? "Monthly estimates in USD. " : ""}Select a month to see its figures.</p></div>
        {series.length > 1 && <div className="legend">{series.map(item => <span key={item.key}><i className={item.style ?? "revenue"} />{item.label}</span>)}</div>}
      </div>
      <div className="plot">
        <div className="ticks" aria-hidden="true">{ticks.map(tick => <span key={tick}>{currency && "$"}{compact.format(tick)}</span>)}</div>
        <div className="gridlines" aria-hidden="true">{ticks.map(tick => <i key={tick} />)}</div>
        <div className="bars">
          {months.map(row => {
            const values = series.map(item => item.label + " " + item.format(row[item.key])).join(" · ");
            return <button type="button" key={row.month} className="bar-button"
              aria-pressed={row.month === month}
              aria-label={monthName.format(new Date(row.month)) + ", " + values}
              title={values}
              onClick={() => selectMonth(row.month)}>
              <span className="bar-pair" aria-hidden="true">
                {series.map(item => <i key={item.key} className={"bar " + (item.style ?? "revenue")} style={{ height: 100 * row[item.key] / scale + "%" }} />)}
              </span>
              <span className="bar-label">{monthShort.format(new Date(row.month))}</span>
            </button>;
          })}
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

export default function Overview({ rows, section, initialFilters, conversion, demo }) {
  const { reportingMonths, plans, segments } = useMemo(() => ({
    reportingMonths: [...new Set(rows.map(row => row.month))].sort(),
    plans: [...new Map(rows.map(row => [row.planId, row.planName]))],
    segments: [...new Set(rows.map(row => row.segment))].sort(),
  }), [rows]);
  const [filters, setFilters] = useState(() => ({
    month: reportingMonths.includes(initialFilters.month) ? initialFilters.month
      : section.id === "conversion" ? conversion?.rows.findLast(row => row.complete)?.month ?? reportingMonths.at(-1)
      : reportingMonths.at(-1),
    plan: plans.some(([id]) => id === initialFilters.plan) ? initialFilters.plan : "",
    segment: segments.includes(initialFilters.segment) ? initialFilters.segment : "",
  }));
  const { month, plan, segment } = filters;
  function changeFilter(name, value) {
    const next = { ...filters, [name]: value };
    setFilters(next);
    window.history.replaceState(null, "", dashboardHref(section.href, next) + (demo ? "&demo=1" : ""));
  }
  const months = useMemo(() => reportByMonth(rows, plan, segment), [rows, plan, segment]);
  const current = months.find(row => row.month === month);
  const prior = months.find(row => row.month === previousMonth(month));
  const isConversion = section.id === "conversion";
  const scopeKey = JSON.stringify([month, plan, segment]);
  const chartProps = { months, month, selectMonth: value => changeFilter("month", value) };

  return (
    <>
      <nav className="dashboard-nav" aria-label="Dashboard pages">
        {sections.map(page => {
          // The newest reporting month may still be collecting conversion outcomes.
          const targetFilters = page.id === "conversion" && !isConversion && month === reportingMonths.at(-1)
            ? { ...filters, month: "" }
            : filters;
          return <Link key={page.id} href={dashboardHref(page.href, targetFilters)}
            aria-current={page.id === section.id ? "page" : undefined}>{page.label}</Link>;
        })}
      </nav>
      <section className="intro" aria-labelledby="title">
        <h1 id="title">{section.title}</h1>
        <p>{section.description}</p>
      </section>
      <div className="period">
        <p><strong>Dataset window</strong> <span>{monthName.format(new Date(reportingMonths[0]))} – {monthName.format(new Date(reportingMonths.at(-1)))}</span></p>
        <div className="filters">
          <label>{isConversion ? "Signup cohort" : "Reporting month"} <select value={month} onChange={event => changeFilter("month", event.target.value)}>
            {[...reportingMonths].reverse().map(value => <option key={value} value={value}>{monthName.format(new Date(value))}</option>)}
          </select></label>
          {!isConversion && <label>Subscription plan <select value={plan} onChange={event => changeFilter("plan", event.target.value)}>
            <option value="">All plans</option>
            {plans.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select></label>}
          <label>Customer segment <select value={segment} onChange={event => changeFilter("segment", event.target.value)}>
            <option value="">All segments</option>
            {segments.map(value => <option key={value} value={value}>{segmentLabel(value)}</option>)}
          </select></label>
        </div>
      </div>
      {!isConversion && section.id !== "actions" && !current && <p className="filter-empty" role="status">No data matches these filters. Choose a different plan or customer segment.</p>}
      {section.id === "overview" && current && <>
        <section className="metrics" aria-label="Key metrics">
          <Metric label="Month-end MRR" value={current.mrr} previous={prior?.mrr} format={usd.format} />
          <Metric label="Est. subscription revenue" value={current.revenue} previous={prior?.revenue} format={usd.format} />
          <Metric label="Est. AI serving cost" value={current.servingCost} previous={prior?.servingCost} format={usd.format} lowerIsBetter />
          <Metric label="Contribution margin (%)" value={current.margin} previous={prior?.margin} format={value => value.toFixed(2) + "%"} points>
            <MarginExplanation key={scopeKey} filters={filters} />
          </Metric>
          <Metric label="Monthly active AI users" value={current.activeUsers} previous={prior?.activeUsers} format={count.format} />
        </section>
        <div className="analysis">
          <MonthlyChart {...chartProps} title="Subscription revenue and AI serving cost" currency series={economicsSeries} />
          <MonthlyBrief current={current} prior={prior} />
        </div>
      </>}
      {section.id === "revenue" && current && <>
        <div className="monetisation-detail">
          <RevenueMovement current={current} prior={prior} />
          <PlanContribution current={current} />
        </div>
        <PlanTable current={current} />
      </>}
      {section.id === "usage" && current && <div className="dashboard-page-content analysis">
        <MonthlyChart {...chartProps} title="Monthly active AI users" series={activeUsersSeries} />
        <ModelCosts current={current} />
      </div>}
      {section.id === "allowances" && current && <div className="monetisation-detail">
        <AllowancePressure current={current} />
        <AllowanceByPlan current={current} />
      </div>}
      {section.id === "overview" && <WorkflowCard key={scopeKey} filters={filters} reviewHref={dashboardHref("/actions", filters)} />}
      {section.id === "actions" && <>
        <div className="workflow-summary">
          {demo ? <>
            <div><strong>Demo mode</strong><p>Reviews here use a separate demo inbox.</p></div>
            <Link href={dashboardHref("/actions", filters)}>Exit demo</Link>
          </> : <>
            <p>Try the review workflow with an example from the synthetic dataset.</p>
            <Link href="/actions?month=2026-10-01&plan=PLUS&segment=enterprise&demo=1">Open 5% demo</Link>
          </>}
        </div>
        <WorkflowCard key={scopeKey + ":" + demo} filters={filters} demo={demo} />
      </>}
      {isConversion && <Conversion report={conversion} month={month} segment={segment} selectMonth={chartProps.selectMonth} />}
      {!isConversion && current && <AskData filters={filters} />}
      {!isConversion && <details className="definitions">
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
      </details>}
    </>
  );
}

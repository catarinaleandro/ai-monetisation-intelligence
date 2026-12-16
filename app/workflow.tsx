"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { actionLabels, destinations, activeUserDropThresholdPct, type ActiveUserComparison, type Decision, type Workflow } from "../lib/workflow";

type Filters = { month: string; plan: string; segment: string };
type State = Workflow & { comparison?: ActiveUserComparison; staff?: boolean };

const count = new Intl.NumberFormat("en-US");
const percent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });
const dateTime = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York",
});

async function workflow(payload: object, signal?: AbortSignal): Promise<State> {
  const response = await fetch("/api/workflow", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload), signal,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "The workflow could not be updated.");
  return data;
}

export default function WorkflowCard({ filters, reviewHref, demo = false }: { filters: Filters; reviewHref?: string; demo?: boolean }) {
  const [state, setState] = useState<State | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const { month, plan, segment } = filters;
  const proposal = state?.proposal;
  const comparison = state?.comparison;

  useEffect(() => {
    const controller = new AbortController();
    workflow({ operation: "check", month, plan, segment, demo }, controller.signal)
      .then(setState)
      .catch(err => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [month, plan, segment, demo, retry]);

  async function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const decision = button?.value as Decision | undefined;
    if (!proposal || working || (decision !== "approved" && decision !== "rejected")) return;

    setWorking(true);
    setError("");
    try {
      const result = await workflow({ operation: "decide", id: proposal.id, decision, demo });
      setState({ ...result, comparison, staff:true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The decision could not be saved.");
    } finally {
      setWorking(false);
    }
  }

  if (reviewHref) {
    const message = comparison?.triggered && !proposal ? "Threshold met. Staff sign-in required to generate a suggestion." : error ? "The active-user check is temporarily unavailable."
      : !state ? "Checking monthly active AI users…"
      : proposal?.status === "pending" ? "A suggestion is ready for review."
      : proposal ? "The suggestion for this selection has been reviewed."
      : "No saved suggestion for this selection.";
    return (
      <section className="workflow-summary" aria-labelledby="workflow-summary-title">
        <div><h2 id="workflow-summary-title">AI suggestions</h2><p role="status">{message}</p></div>
        <Link href={reviewHref}>Open Actions</Link>
      </section>
    );
  }

  return (
    <section className="panel workflow" aria-labelledby="workflow-title">
      <div className="section-heading">
        <div><h2 id="workflow-title">AI suggestions</h2>
          <p>Review the suggestion before creating a task or opening a data issue. <a href="/staff">Staff sign-in</a> is required to save decisions. {state?.staff && <strong>Verified staff session active.</strong>}</p></div>
      </div>
      <p className="workflow-rule"><strong>Review rule</strong> Monthly active AI users drop more than {activeUserDropThresholdPct}% vs prior month</p>

      {!state && !error && <p role="status">Checking monthly active AI users…</p>}
      {state && !comparison?.triggered && <p role="status">{comparison == null
        ? "A comparison needs data for both months and a positive prior-month user count."
        : `Monthly active AI users did not drop more than ${activeUserDropThresholdPct}%.`}</p>}
      {comparison && !proposal && <p>Previous month: {count.format(comparison.previous)} active users · Current month: {count.format(comparison.current)} · {comparison.dropPct>=0?"Decline":"Growth"}: <strong>{percent.format(Math.abs(comparison.dropPct))}%</strong>.</p>}
      {comparison?.triggered && !proposal && !state?.staff && <p>Threshold met. <a href="/staff">Sign in as staff</a> to generate and review an action.</p>}
      {proposal && <div className="workflow-proposal" aria-labelledby="proposal-title">
        <div className="workflow-proposal-header">
          <h3 id="proposal-title">{proposal.title}</h3>
          <span className="workflow-status">{proposal.status === "pending" ? "Pending approval" : proposal.status}</span>
        </div>
        {comparison && <p>
          Monthly active AI users fell from {count.format(comparison.previous)} to {count.format(comparison.current)},
          a drop of <strong>{percent.format(comparison.dropPct)}%</strong> ({count.format(comparison.usersLost)} fewer users).
        </p>}
        <p><strong>{actionLabels[proposal.action]}</strong> · {destinations[proposal.action]}</p>
        <p className="workflow-draft">{proposal.draft}</p>
        {proposal.status === "pending" && <form className="workflow-review" onSubmit={decide}>
          <div className="workflow-controls">
            <button type="submit" value="approved" disabled={working}>Approve</button>
            <button type="submit" value="rejected" className="workflow-secondary" disabled={working}>Reject</button>
          </div>
          <p>Your authenticated account is recorded automatically.</p>
        </form>}
        {proposal.status === "approved" && <p role="status">Approved and delivered to the {destinations[proposal.action].toLowerCase()}.</p>}
        {proposal.status === "rejected" && <p role="status">Rejected. No action was created.</p>}
      </div>}
      {error && <div role="alert"><p className="watch">{error}</p>
        <button className="workflow-secondary" type="button" onClick={() => { setError(""); setRetry(value => value + 1); }}>Reload suggestions</button>
      </div>}

      {state && !state.staff && <p>Sign in to view your saved action inbox and approval history.</p>}
      {state?.staff && <div className="workflow-records">
        <section aria-labelledby="workflow-inbox">
          <h3 id="workflow-inbox">Action inbox</h3>
          {!state.deliveries.length && <p>Approved tasks and data issues arrive here.</p>}
          {state.deliveries.map(item => <article key={item.id} className="workflow-record">
            <p><strong>{item.title}</strong></p>
            <p>{destinations[item.action]} · {dateTime.format(new Date(item.arrived_at))} ET</p>
            <p className="workflow-draft">{item.draft}</p>
          </article>)}
        </section>
        <section aria-labelledby="workflow-audit">
          <h3 id="workflow-audit">Approval record</h3>
          {!state.audit.length && <p>Decisions appear here after review.</p>}
          {state.audit.map(item => <article key={item.id} className="workflow-record">
            <p><strong>{item.status === "approved" ? "Approved" : "Rejected"} by {item.reviewer}</strong></p>
            <p>{item.decided_at && dateTime.format(new Date(item.decided_at))} ET · {item.scope_label}</p>
            <p>{actionLabels[item.action]} · {item.title}</p>
          </article>)}
          <p>Review records are linked to the verified staff account.</p>
        </section>
      </div>}
    </section>
  );
}

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { actionLabels, destinations, marginThreshold, type Decision, type Workflow } from "../lib/workflow";

type Filters = { month: string; plan: string; segment: string };
type State = Workflow & { triggered?: boolean };

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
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

export default function WorkflowCard({ filters, current }: {
  filters: Filters;
  current?: { margin: number | null; revenue: number; servingCost: number };
}) {
  const [state, setState] = useState<State | null>(null);
  const [reviewer, setReviewer] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const { month, plan, segment } = filters;
  const proposal = state?.proposal;

  useEffect(() => {
    const controller = new AbortController();
    workflow({ operation: "check", month, plan, segment }, controller.signal)
      .then(setState)
      .catch(err => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [month, plan, segment, retry]);

  async function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const decision = button?.value as Decision | undefined;
    if (!proposal || working || !reviewer.trim() || (decision !== "approved" && decision !== "rejected")) return;

    setWorking(true);
    setError("");
    try {
      const result = await workflow({ operation: "decide", id: proposal.id, decision, reviewer });
      setState({ ...result, triggered: state?.triggered });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The decision could not be saved.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="panel workflow" aria-labelledby="workflow-title">
      <div className="section-heading">
        <div><h2 id="workflow-title">AI suggestions</h2>
          <p>Review the suggestion before creating a task or opening a data issue.</p></div>
      </div>
      <p className="workflow-rule"><strong>Review rule</strong> Contribution margin below {marginThreshold}%</p>

      {!state && !error && <p role="status">Checking the margin and looking for suggestions…</p>}
      {state && !state.triggered && <p role="status">{current?.margin == null
        ? "A margin check requires positive revenue and a matching reporting period."
        : "The margin is at or above the review threshold."}</p>}
      {proposal && <div className="workflow-proposal" aria-labelledby="proposal-title">
        <div className="workflow-proposal-header">
          <h3 id="proposal-title">{proposal.title}</h3>
          <span className="workflow-status">{proposal.status === "pending" ? "Pending approval" : proposal.status}</span>
        </div>
        {current?.margin != null && <p>
          Contribution margin was <strong>{current.margin.toFixed(2)}%</strong> against the {marginThreshold}% threshold.
          Estimated revenue was {currency.format(current.revenue)} and serving cost was {currency.format(current.servingCost)}.
        </p>}
        <p><strong>{actionLabels[proposal.action]}</strong> · {destinations[proposal.action]}</p>
        <p className="workflow-draft">{proposal.draft}</p>
        {proposal.status === "pending" && <form className="workflow-review" onSubmit={decide}>
          <label htmlFor="workflow-reviewer">Reviewer name</label>
          <div className="workflow-controls">
            <input id="workflow-reviewer" value={reviewer} onChange={event => setReviewer(event.target.value)}
              minLength={2} maxLength={80} required autoComplete="name" disabled={working} />
            <button type="submit" value="approved" disabled={working}>Approve</button>
            <button type="submit" value="rejected" className="workflow-secondary" disabled={working}>Reject</button>
          </div>
          <p>Enter your name for the review record.</p>
        </form>}
        {proposal.status === "approved" && <p role="status">Approved and delivered to the {destinations[proposal.action].toLowerCase()}.</p>}
        {proposal.status === "rejected" && <p role="status">Rejected. No action was created.</p>}
      </div>}
      {error && <div role="alert"><p className="watch">{error}</p>
        <button className="workflow-secondary" type="button" onClick={() => { setError(""); setRetry(value => value + 1); }}>Reload suggestions</button>
      </div>}

      {state && <div className="workflow-records">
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
          <p>Reviewer names are entered by the reviewer. Records are specific to this browser.</p>
        </section>
      </div>}
    </section>
  );
}

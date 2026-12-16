"use client";

import { useEffect, useRef, useState } from "react";

type Selection = { month: string; plan: string | null; segment: string | null };
type Result = { ruleId: string; result: "complete" | "needs_input"; evidence: string };

type Saved = { id: string; sourceRecordId: string; status: "ready" | "needs_info";
  ruleId: string; reason: string; question: string | null; createdAt: string };

async function readSaved(id: string, signal?: AbortSignal): Promise<Saved> {
  const response = await fetch("/api/assess-selection/saved/" + encodeURIComponent(id), { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Could not reopen the saved result.");
  return data;
}

export default function SelectionAssessment({ month, plan, segment }: Selection) {
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState<"preview" | "save" | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [error, setError] = useState("");
  const attempt = useRef<{scope:string,id:string}|null>(null);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("assessment");
    if (!id) return;
    const controller = new AbortController();
    readSaved(id, controller.signal).then(setSaved).catch((cause: Error) => {
      if (!controller.signal.aborted) setError(cause.message);
    });
    return () => controller.abort();
  }, []);

  function saveId(){ const scope=JSON.stringify([month,plan,segment]); if(attempt.current?.scope!==scope)attempt.current={scope,id:crypto.randomUUID()};return attempt.current.id; }
  async function assess(save: boolean) {
    setPending(save ? "save" : "preview");
    setResult(null);
    setError("");
    try {
      const response = await fetch("/api/assess-selection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, plan, segment, save, requestId: save ? saveId() : undefined }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "The guide assessment is unavailable.");
        return;
      }
      if (save) {
        const url = new URL(window.location.href);
        url.searchParams.set("assessment", data.id);
        window.history.replaceState(null, "", url);
        setSaved(await readSaved(data.id));
      } else {
        setResult(data);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not reach the guide assessment.");
    } finally {
      setPending(null);
    }
  }

  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long", year: "numeric", timeZone: "UTC",
  }).format(new Date(month + "T00:00:00Z"));

  return (
    <section className="panel workflow" aria-labelledby="selection-guide-title">
      <h2 id="selection-guide-title">Check selection</h2>
      <p>
        Check whether your current dashboard filters have enough detail for a cohort review.
        Each check reads the <a href="/guides/selection-completeness.md">current selection guide</a> in n8n.
      </p>
      <p className="workflow-rule">
        <strong>Current selection</strong> {monthLabel} · {plan ?? "All plans"} · {segment ?? "All segments"}
      </p>
      <p className="workflow-rule">
        An “All” filter leaves that field unspecified. The result shows the rule used and the first required field to select, if any.
      </p>
      <div className="workflow-controls">
        <button className="workflow-secondary" type="button" onClick={() => assess(false)} disabled={pending !== null}>
          {pending === "preview" ? "Assessing…" : "Assess selection"}
        </button>
        <button className="workflow-secondary" type="button" onClick={() => assess(true)} disabled={pending !== null}>
          {pending === "save" ? "Saving…" : "Assess and save"}
        </button>
      </div>
      <div role="status">
        {result && <p className="workflow-rule">
          <strong>{result.ruleId} · {result.result === "complete" ? "Complete" : "Needs input"}</strong>
          {" — "}{result.evidence}
        </p>}
      </div>
      {saved && <section className="workflow-proposal" aria-labelledby="saved-assessment-title">
        <h3 id="saved-assessment-title">{saved.status === "ready" ? "Ready · Final assessment" : "Needs info · Draft assessment"}</h3>
        <p><strong>{saved.ruleId}</strong> — {saved.reason}</p>
        {saved.question && <p><strong>Follow-up</strong> {saved.question}</p>}
        <p>Source selection {saved.sourceRecordId}</p>
        <p>Saved result ID <code>{saved.id}</code></p>
      </section>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

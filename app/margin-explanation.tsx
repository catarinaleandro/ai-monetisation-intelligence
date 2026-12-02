"use client";

import { useState } from "react";

type Filters = { month: string; plan: string; segment: string };
type ExplanationState = { status: "loading" } | { status: "error" | "success"; text: string } | null;

export default function MarginExplanation({ filters }: { filters: Filters }) {
  const [result, setResult] = useState<ExplanationState>(null);

  async function explain() {
    setResult({ status: "loading" });
    try {
      const response = await fetch("/api/explain-margin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(filters),
      });
      const data = await response.json();
      if (!response.ok || typeof data.explanation !== "string") {
        setResult({ status: "error", text: typeof data.error === "string" ? data.error : "Could not generate an explanation. Try again." });
        return;
      }
      setResult({ status: "success", text: data.explanation });
    } catch {
      setResult({ status: "error", text: "Could not generate an explanation. Try again." });
    }
  }

  return (
    <div className="explain">
      <button type="button" className="explain-button" onClick={explain} disabled={result?.status === "loading"}>
        {result?.status === "loading" ? "Explaining…" : result?.status === "success" ? "Explain again" : "Explain with AI"}
      </button>
      <div aria-live="polite" aria-atomic="true">
        {result?.status === "success" && <div className="explain-card">
          <p className="eyebrow">Gemini explanation</p>
          <p>{result.text}</p>
        </div>}
        {result?.status === "loading" && <p className="explain-message">Preparing a comparison…</p>}
        {result?.status === "error" && <p className="explain-message watch">{result.text}</p>}
      </div>
    </div>
  );
}

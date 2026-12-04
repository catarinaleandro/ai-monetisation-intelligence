"use client";

import { useState } from "react";
import { dashboardHref } from "./dashboard-navigation";
import { segmentLabel } from "../lib/dashboard";
import styles from "./routing-scenario.module.css";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const count = new Intl.NumberFormat("en-US");
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

function snapshot(report) {
  const rates = report.requests ? " (" + dollars.format(1000 * report.servingCost / report.requests) + " per 1,000 requests)" : "";
  return monthLabel.format(new Date(report.month)) + ": " + count.format(report.activeUsers) +
    " active AI users, " + count.format(report.requests) + " AI requests, " + dollars.format(report.servingCost) + " serving cost" + rates + ".";
}

function buildEmailDraft(current, prior, scope, source) {
  let subject = "AI usage and serving costs";
  let opening = "Ahead of our next monetisation review, here is the AI usage and serving cost update for " + scope + ".";
  let nextStep = "There is no prior-month comparison for this selection. Please flag any questions about the reported figures before the review.";

  if (current.requests === 0 || prior?.requests === 0) {
    subject = "Check reported request volume";
    opening = "Ahead of our next monetisation review, please check the period with zero reported AI requests for " + scope + ".";
    nextStep = "Could Analytics confirm whether zero requests reflects actual activity or missing usage data? A month with zero requests has no cost per 1,000 requests.";
  } else if (prior) {
    const currentCost = Math.round(current.servingCost * 100);
    const priorCost = Math.round(prior.servingCost * 100);
    nextStep = "Please flag any change in total usage or serving cost that we should discuss at the review.";
    if (currentCost > priorCost && current.requests < prior.requests) {
      subject = "Serving costs rose as requests fell";
      opening = "Ahead of our next monetisation review, I’d like to understand why serving costs rose as AI requests fell for " + scope + ".";
      nextStep = "Could Analytics compare request volume and cost per 1,000 requests by model across both months? Please bring a breakdown of changes in model mix and per-model costs to the review so we can decide whether to test a routing change.";
    } else {
      const unitCost = 1000 * current.servingCost / current.requests;
      const priorUnitCost = 1000 * prior.servingCost / prior.requests;
      if (dollars.format(unitCost) !== dollars.format(priorUnitCost)) {
        const direction = unitCost > priorUnitCost ? "rose" : "fell";
        subject = "Serving cost per 1,000 requests " + direction;
        opening = "Ahead of our next monetisation review, I’d like to understand why serving cost per 1,000 AI requests " + direction + " for " + scope + ".";
        nextStep = "Could Analytics compare model mix and cost per 1,000 requests by model across both months and share the breakdown at the review?";
      }
    }
  }

  return {
    subject: subject + " | " + scope,
    body: [
      "Hi team,",
      "",
      opening,
      "",
      snapshot(current),
      ...(prior ? [snapshot(prior)] : []),
      "",
      nextStep,
      "",
      "Thanks,",
      "AI Monetisation",
      "",
      "These figures describe the synthetic dashboard dataset.",
      "Source: " + source,
    ].join("\n"),
  };
}

export default function EmailFinding({ current, prior, filters }) {
  const scope = [
    monthLabel.format(new Date(filters.month)),
    filters.plan ? current.plans[0]?.name ?? filters.plan : "All plans",
    filters.segment ? segmentLabel(filters.segment) : "All segments",
  ].join(" · ");
  const [isOpen, setIsOpen] = useState(false);
  const [connection, setConnection] = useState("checking");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [recipient, setRecipient] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState("");

  async function open() {
    const draft = buildEmailDraft(
      current, prior, scope, new URL(dashboardHref("/usage", filters), window.location.origin),
    );
    setSubject(draft.subject);
    setBody(draft.body);
    setIsOpen(true);
    try {
      const result = await fetch("/api/email-finding", { cache: "no-store" });
      if (!result.ok) throw new Error("Status unavailable");
      setConnection((await result.json()).configured ? "configured" : "missing");
    } catch {
      setConnection("unavailable");
    }
  }

  async function send(event) {
    event.preventDefault();
    if (!confirmed || pending) return;
    setPending(true);
    setOutcome("");
    try {
      const result = await fetch("/api/email-finding", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient, subject, body, passphrase, confirmed }),
      });
      const data = await result.json();
      if (!result.ok) {
        setOutcome(data.error || "Acceptance could not be confirmed.");
        return;
      }
      setOutcome("Resend accepted the email. Message ID: " + data.id + ". Verify receipt in the permitted inbox.");
      setPassphrase("");
      setConfirmed(false);
    } catch {
      setOutcome("Acceptance could not be confirmed. Check Resend activity before trying again.");
    } finally {
      setPending(false);
    }
  }

  return <section className={"panel detail-panel " + styles.scenario} id="email-finding" aria-labelledby="email-finding-title">
    <h2 id="email-finding-title">Email this finding</h2>
    {!isOpen ? <button type="button" className="reset-filters" onClick={open}>Review contextual email</button> : <>
      <p>{scope}</p>
      <p role="status">{{
        checking: "Checking email configuration…",
        configured: "Email settings are present. Delivery can be verified after a reviewed send.",
        missing: "Draft available. Email sending needs a Resend key, permitted recipient and send passphrase.",
        unavailable: "Email configuration could not be checked. Reload to try again.",
      }[connection]}</p>
      <form className="email-review" onSubmit={send}>
        <label>Recipient<input type="email" autoComplete="email" maxLength="254" required value={recipient}
          onChange={event => { setRecipient(event.target.value); setConfirmed(false); }} /></label>
        <label>Subject<input type="text" maxLength="180" required value={subject}
          onChange={event => { setSubject(event.target.value); setConfirmed(false); }} /></label>
        <label>Message<textarea rows="8" maxLength="5000" required value={body}
          onChange={event => { setBody(event.target.value); setConfirmed(false); }} /></label>
        {connection === "configured" && <>
          <label>Send passphrase<input type="password" autoComplete="off" required value={passphrase}
            maxLength="256" onChange={event => setPassphrase(event.target.value)} /></label>
          <label className="email-review-confirm"><input type="checkbox" checked={confirmed}
            onChange={event => setConfirmed(event.target.checked)} /> I reviewed the recipient, subject and message</label>
        </>}
        <button className="reset-filters" type="submit" disabled={connection !== "configured" || !confirmed || pending}>
          {pending ? "Sending…" : "Confirm and send"}
        </button>
        {outcome && <p role="status">{outcome}</p>}
      </form>
    </>}
  </section>;
}

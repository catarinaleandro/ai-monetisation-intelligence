"use client";

import { useEffect, useState } from "react";
import { segmentLabel } from "../lib/dashboard";
import styles from "./routing-scenario.module.css";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const counts = new Intl.NumberFormat("en-US");

async function requestAction(method, data) {
  const base = "/api/session-actions";
  const response = method === "GET"
    ? await fetch(base + "?" + new URLSearchParams(data), { cache: "no-store" })
    : await fetch(base, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Action status is unavailable.");
  return result;
}

function Approval({ passphrase, setPassphrase, confirmed, setConfirmed, label, disabled }) {
  return <>
    <label>Session 3 action passphrase<input type="password" maxLength="256" autoComplete="off" value={passphrase}
      onChange={event => setPassphrase(event.target.value)} required /></label>
    <label className="email-review-confirm"><input type="checkbox" checked={confirmed}
      onChange={event => setConfirmed(event.target.checked)} /> I reviewed the details and destination</label>
    <button type="submit" className="reset-filters" disabled={disabled || !confirmed || !passphrase}>{label}</button>
  </>;
}

export function ScenarioWriteback({ filters, share, setShare }) {
  const { month, plan, segment } = filters;
  const [saved, setSaved] = useState(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    requestAction("GET", { kind: "scenario", month, plan, segment }).then(data => {
      if (!active) return;
      setSaved(data);
      if (data.version > 0) setShare(String(data.share));
    }).catch(() => { if (active) setNotice("Saved assumptions could not be loaded. The projection remains available."); });
    return () => { active = false; };
  }, [month, plan, segment, setShare]);

  useEffect(() => { setConfirmed(false); }, [share]);

  async function reload() {
    setConfirmed(false);
    setBusy(true);
    try {
      const data = await requestAction("GET", { kind: "scenario", ...filters });
      setSaved(data);
      setShare(String(data.share));
      setNotice("Loaded the latest stored assumption.");
    } catch { setNotice("The saved assumption could not be loaded."); }
    finally { setBusy(false); }
  }

  async function save(event) {
    event.preventDefault();
    if (!saved || !confirmed || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const result = await requestAction("POST", { kind: "scenario", ...filters,
        share: Number(share), version: saved.version, reason, confirmed, passphrase });
      setSaved(result);
      setShare(String(result.share));
      setReason("");
      setNotice("Supabase saved " + result.share + "% (version " + result.version + ").");
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); setConfirmed(false); setPassphrase(""); }
  }

  const valid = share !== "" && Number.isInteger(Number(share)) && Number(share) >= 0 && Number(share) <= 100;
  return <section className={styles.scenario} id="save-routing-assumption" aria-labelledby="save-assumption-title">
    <h3 id="save-assumption-title">Save the routing assumption</h3>
    <p>Destination: synthetic planning settings in Supabase for the selected month, plan and segment. <a href="/staff">Staff sign-in</a> is required to save.</p>
    {saved && <p>{saved.version ? "Saved: " + saved.share + "% (version " + saved.version + ")." : "Default: 10%. No assumption has been saved for this scope."}</p>}
    {!open && <button type="button" className="reset-filters" disabled={!saved} onClick={() => setOpen(true)}>Review numeric change</button>}
    {open && saved && <form className="email-review" onSubmit={save}>
      <p>Current {saved.share}% → Proposed {valid ? share + "%" : "enter a whole percentage"}.</p>
      <label>Reason for change<textarea minLength="10" maxLength="500" required value={reason}
        onChange={event => { setReason(event.target.value); setConfirmed(false); }} /></label>
      <Approval passphrase={passphrase} setPassphrase={setPassphrase} confirmed={confirmed} setConfirmed={setConfirmed}
        label="Confirm and save assumption" disabled={busy || !valid || Number(share) === saved.share || reason.trim().length < 10} />
      <button type="button" className="reset-filters" onClick={reload} disabled={busy}>Load current Supabase value</button>
    </form>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}

export function FollowupReview({ kind, current, prior, filters }) {
  const trello = kind === "trello";
  const label = trello ? "Trello task" : "GitHub issue";
  const scope = [filters.month.slice(0, 7), filters.plan ? current.plans[0]?.name ?? filters.plan : "All plans",
    filters.segment ? segmentLabel(filters.segment) : "All segments"].join(" · ");
  const subtotal = current.models.reduce((sum, model) => sum + model.costCents, 0) / 100;
  const [opened, setOpened] = useState(false);
  const [connection, setConnection] = useState(null);
  const [title, setTitle] = useState((trello ? "Review model routing" : "Reconcile model-cost subtotal") + " | " + scope);
  const [details, setDetails] = useState(trello
    ? `Scope: ${scope} (synthetic data).
Observed: ${counts.format(current.requests)} requests and ${money.format(current.servingCost)} serving cost.${prior ? " Prior month: " + counts.format(prior.requests) + " requests and " + money.format(prior.servingCost) + "." : ""}
Follow-up: review request mix and compare a small Reasoning-to-Balanced pilot in the routing scenario.
Done when: the analyst records the candidate share, projected cost and a quality or latency guardrail.`
    : `Scope: ${scope} (synthetic data).
Observed: total serving cost is ${money.format(current.servingCost)} and the sum of model cost rows is ${money.format(subtotal)}, a difference of ${money.format(current.servingCost - subtotal)}.
Expected: each subtotal should reconcile to the headline or the dashboard should explain the basis difference.
Reproduce: select this scope in Usage & costs and compare Serving cost by model with the headline.
Hypothesis to test: rounding or different treatment of unallocated costs. The cause is unverified.`);
  const [passphrase, setPassphrase] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [receipt, setReceipt] = useState(null);

  async function open() {
    setOpened(true);
    try { setConnection(await requestAction("GET", { kind })); }
    catch { setConnection({ connected: false }); }
  }

  async function create(event) {
    event.preventDefault();
    if (!connection?.connected || !confirmed || busy || receipt) return;
    setBusy(true);
    setNotice("");
    try {
      setReceipt(await requestAction("POST", { ...filters, kind, title, details, confirmed, passphrase }));
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); setConfirmed(false); setPassphrase(""); }
  }

  return <section className={"panel detail-panel " + styles.scenario} id={kind + "-finding"} aria-labelledby={kind + "-title"}>
    <h2 id={kind + "-title"}>{label} from this finding</h2>
    {!opened ? <button type="button" className="reset-filters" onClick={open}>Review {label}</button> : <>
      <p>{scope}</p>
      <p role="status">{!connection ? "Checking destination…" : connection.connected
        ? "Destination: " + connection.destination
        : (connection.destination ? "Intended destination: " + connection.destination + ". " : "") + "Draft only. The provider connection is not verified."}</p>
      <form className="email-review" onSubmit={create}>
        <label>Title<input required maxLength="150" value={title}
          onChange={event => { setTitle(event.target.value); setConfirmed(false); setReceipt(null); }} /></label>
        <label>Description<textarea required rows="8" maxLength="4000" value={details}
          onChange={event => { setDetails(event.target.value); setConfirmed(false); setReceipt(null); }} /></label>
        <p>The submitted description will include a link to this scope and an action reference.</p>
        {connection?.connected && <Approval passphrase={passphrase} setPassphrase={setPassphrase} confirmed={confirmed}
          setConfirmed={setConfirmed} label={"Confirm and create " + label} disabled={busy || Boolean(receipt)} />}
      </form>
      {receipt && <p role="status"><a href={receipt.url} target="_blank" rel="noreferrer">Open {label}</a> · Reference {receipt.reference}</p>}
      {notice && <p role="status">{notice}</p>}
    </>}
  </section>;
}

"use client";

import { useState } from "react";
import { estimateRoutingScenario } from "../lib/routing-scenario";
import styles from "./routing-scenario.module.css";
import { ScenarioWriteback } from "./session3-actions";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const count = new Intl.NumberFormat("en-US");

export default function RoutingScenario({ current, filters }) {
  const models = current.models.filter(model => model.requests > 0);
  const [sourceId, setSourceId] = useState(models[0]?.id);
  const [destinationId, setDestinationId] = useState(models[1]?.id);
  const [share, setShare] = useState("10");
  if (models.length < 2) return null;

  const source = models.find(model => model.id === sourceId);
  const destination = models.find(model => model.id === destinationId);
  const result = estimateRoutingScenario({
    baseline: current.servingCost, source, destination, share: share === "" ? NaN : Number(share),
  });

  function selectSource(id) {
    setSourceId(id);
    if (id === destinationId) setDestinationId(models.find(model => model.id !== id).id);
  }

  return <section className={"panel detail-panel " + styles.scenario} id="routing-scenario" aria-labelledby="routing-scenario-title">
    <h2 id="routing-scenario-title">Routing cost scenario</h2>
    <p>Test the cost of shifting a share of one model’s requests within the selected month, plan and segment. This projection uses observed average model rates and assumes total demand stays fixed.</p>

    <div className={styles.controls}>
      <label>From model<select value={sourceId} onChange={event => selectSource(event.target.value)}>
        {models.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}
      </select></label>
      <label>To model<select value={destinationId} onChange={event => setDestinationId(event.target.value)}>
        {models.filter(model => model.id !== sourceId).map(model => <option key={model.id} value={model.id}>{model.name}</option>)}
      </select></label>
      <label>Share of source requests (%)<input type="number" min="0" max="100" step="1" inputMode="numeric"
        value={share} onChange={event => setShare(event.target.value)} /></label>
    </div>

    <div aria-live="polite">
      {result ? <>
        <dl className={styles.results}>
          <div><dt>Observed serving cost</dt><dd>{dollars.format(current.servingCost)}</dd></div>
          <div><dt>Requests shifted</dt><dd>{count.format(result.shifted)}</dd></div>
          <div><dt>Projected serving cost</dt><dd>{dollars.format(result.projected)}</dd></div>
          <div><dt>Projected {result.savings < 0 ? "cost increase" : "savings"}</dt><dd>{dollars.format(Math.abs(result.savings))}</dd></div>
        </dl>
        <p>{dollars.format(result.sourceRate * 1000)} vs {dollars.format(result.destinationRate * 1000)} per 1,000 requests. Savings equal shifted requests times the difference in rates per request.</p>
      </> : <p>Enter a percentage from 0 to 100 and choose two different models.</p>}
    </div>
    <p>Before a rollout, run a small routing test and measure task success, latency and cost per successful request.</p>
    <ScenarioWriteback filters={filters} share={share} setShare={setShare} />
  </section>;
}

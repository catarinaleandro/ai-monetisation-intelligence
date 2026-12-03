const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const unitCost = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const count = new Intl.NumberFormat("en-US");
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });

export default function MonetisationDetail({ current, prior }) {
  const modelCost = current.models.reduce((sum, model) => sum + model.costCents, 0);
  const plans = [...current.plans].sort((left, right) => right.contribution - left.contribution);
  const planScale = Math.max(1, ...plans.map(plan => Math.abs(plan.contribution)));

  return (
    <div className="monetisation-detail">
      <section className="panel detail-panel" aria-labelledby="mrr-movement">
        <h2 id="mrr-movement">Recurring revenue movement</h2>
        <p>{count.format(current.paidAccounts)} paid accounts at month end</p>
        {prior ? <dl className="detail-stats">
          <div><dt>Prior month MRR</dt><dd>{dollars.format(prior.mrr)}</dd></div>
          <div><dt>MRR added</dt><dd className="good">+{dollars.format(current.mrrAdded)}</dd></div>
          <div><dt>MRR lost</dt><dd className="watch">{current.mrrLost ? dollars.format(-current.mrrLost) : dollars.format(0)}</dd></div>
          <div><dt>Month-end MRR</dt><dd>{dollars.format(current.mrr)}</dd></div>
        </dl> : <p>Movement requires a prior reporting month.</p>}
      </section>
      <section className="panel detail-panel" aria-labelledby="plan-contribution">
        <h2 id="plan-contribution">Contribution by plan</h2>
        <p>Estimated subscription revenue less AI serving cost</p>
        <ul className="detail-bars">
          {plans.map(plan => <li key={plan.id}>
            <span>{plan.name}</span>
            <span className="contribution-track" aria-hidden="true">
              <i className={plan.contribution < 0 ? "negative" : "positive"} style={{ width: 50 * Math.abs(plan.contribution) / planScale + "%" }} />
            </span>
            <strong>{dollars.format(plan.contribution)}</strong>
          </li>)}
        </ul>
      </section>
      <section className="panel detail-panel" aria-labelledby="model-cost">
        <h2 id="model-cost">Serving cost by model</h2>
        <p>{current.requests > 0 ? unitCost.format(1000 * current.servingCost / current.requests) + " per 1,000 requests across models" : "No requests for these filters."}</p>
        {modelCost > 0 && <ul className="detail-bars model-bars">
          {current.models.map(model => <li key={model.id}>
            <span>{model.name}</span>
            <span className="model-track" aria-hidden="true"><i style={{ width: 100 * model.costCents / modelCost + "%" }} /></span>
            <strong>{dollars.format(model.costCents / 100)}</strong>
            <small>{count.format(model.requests)} requests{model.requests > 0 && " · " + unitCost.format(10 * model.costCents / model.requests) + " per 1,000"}</small>
          </li>)}
        </ul>}
      </section>
      <section className="panel detail-panel" aria-labelledby="allowance-pressure">
        <h2 id="allowance-pressure">Allowance pressure</h2>
        <p>{current.activeUsers > 0
          ? percent.format(current.allowanceAccounts / current.activeUsers) + " of active AI users reached an allowance"
          : "No active AI users for these filters."}</p>
        <dl className="detail-stats">
          <div><dt>Active users at limit</dt><dd>{count.format(current.allowanceAccounts)}</dd></div>
          <div><dt>Total encounters</dt><dd>{count.format(current.allowanceEncounters)}</dd></div>
          <div><dt>Upgrade prompts</dt><dd>{count.format(current.upgradePrompts)}</dd></div>
        </dl>
      </section>
    </div>
  );
}

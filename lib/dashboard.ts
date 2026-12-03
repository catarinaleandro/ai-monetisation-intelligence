type ModelUsage = { id: string; name: string; requests: number; computeUnits: number; costCents: number };

export type Cohort = {
  month: string;
  planId: string;
  planName: string;
  segment: string;
  activeUsers: number;
  requests: number;
  allowanceEncounters: number;
  revenueCents: number;
  servingCostCents: number;
  mrrCents: number;
  paidAccounts: number;
  mrrAddedCents: number;
  mrrLostCents: number;
  allowanceAccounts: number;
  upgradePrompts: number;
  models: ModelUsage[];
};

type Totals = Pick<Cohort, "activeUsers" | "requests" | "allowanceEncounters" | "revenueCents" | "servingCostCents" | "mrrCents" | "paidAccounts" | "mrrAddedCents" | "mrrLostCents" | "allowanceAccounts" | "upgradePrompts">;

type PlanSnapshot = ReturnType<typeof snapshot> & { id: string; name: string };
export type MonthReport = ReturnType<typeof snapshot> & { month: string; plans: PlanSnapshot[]; models: ModelUsage[] };

const totals = (): Totals => ({
  activeUsers: 0, requests: 0, allowanceEncounters: 0, revenueCents: 0, servingCostCents: 0,
  mrrCents: 0, paidAccounts: 0, mrrAddedCents: 0, mrrLostCents: 0, allowanceAccounts: 0, upgradePrompts: 0,
});

function add(target: Totals, row: Cohort) {
  target.activeUsers += row.activeUsers;
  target.requests += row.requests;
  target.allowanceEncounters += row.allowanceEncounters;
  target.revenueCents += row.revenueCents;
  target.servingCostCents += row.servingCostCents;
  target.mrrCents += row.mrrCents;
  target.paidAccounts += row.paidAccounts;
  target.mrrAddedCents += row.mrrAddedCents;
  target.mrrLostCents += row.mrrLostCents;
  target.allowanceAccounts += row.allowanceAccounts;
  target.upgradePrompts += row.upgradePrompts;
}

export function marginChange(current: number | null, prior: number | null | undefined) {
  if (current === null || prior == null) return null;
  return (Math.round(current * 100) - Math.round(prior * 100)) / 100;
}


function snapshot({ revenueCents, servingCostCents, mrrCents, mrrAddedCents, mrrLostCents, ...counts }: Totals) {
  const contributionCents = revenueCents - servingCostCents;
  // Round the integer-cent ratio to hundredths of a percentage point, including ties.
  let margin = null;
  if (revenueCents > 0) {
    const numerator = Math.abs(contributionCents) * 10_000;
    const whole = Math.floor(numerator / revenueCents);
    const halfOrMore = 2 * (numerator % revenueCents) >= revenueCents;
    margin = Math.sign(contributionCents) * (whole + Number(halfOrMore)) / 100;
  }
  return {
    ...counts,
    allowanceReach: counts.activeUsers > 0 ? 100 * counts.allowanceAccounts / counts.activeUsers : null,
    revenue: revenueCents / 100,
    servingCost: servingCostCents / 100,
    contribution: contributionCents / 100,
    margin,
    mrr: mrrCents / 100,
    mrrAdded: mrrAddedCents / 100,
    mrrLost: mrrLostCents / 100,
  };
}

export function reportByMonth(rows: Cohort[], plan: string, segment: string): MonthReport[] {
  const months = new Map<string, { total: Totals; plans: Map<string, Totals & { id: string; name: string }>; models: Map<string, ModelUsage> }>();

  for (const row of rows) {
    if ((plan && row.planId !== plan) || (segment && row.segment !== segment)) continue;
    let month = months.get(row.month);
    if (!month) {
      month = { total: totals(), plans: new Map(), models: new Map() };
      months.set(row.month, month);
    }
    let planTotal = month.plans.get(row.planId);
    if (!planTotal) {
      planTotal = { ...totals(), id: row.planId, name: row.planName };
      month.plans.set(row.planId, planTotal);
    }
    add(month.total, row);
    add(planTotal, row);
    for (const model of row.models) {
      const existing = month.models.get(model.id);
      if (existing) {
        existing.requests += model.requests;
        existing.computeUnits += model.computeUnits;
        existing.costCents += model.costCents;
      } else {
        month.models.set(model.id, { ...model });
      }
    }
  }

  return [...months.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([month, data]) => ({
    month,
    ...snapshot(data.total),
    models: [...data.models.values()].sort((left, right) => right.costCents - left.costCents || left.name.localeCompare(right.name)),
    plans: [...data.plans.values()].map(({ id, name, ...metrics }) => ({ id, name, ...snapshot(metrics) })),
  }));
}

export function previousMonth(month: string) {
  const date = new Date(month + "T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 10);
}

export function segmentLabel(segment: string) {
  return segment.replaceAll("_", " ").replace(/^./, character => character.toUpperCase());
}

export function priorThreeMonths(reports: MonthReport[], month: string) {
  const first = previousMonth(month);
  const second = previousMonth(first);
  const third = previousMonth(second);
  const earlier = [first, second, third].map(date => reports.find(report => report.month === date));
  if (earlier.some(report => !report)) return undefined;

  function average(metric: "mrr" | "servingCost" | "margin" | "activeUsers" | "allowanceReach") {
    const values = earlier.flatMap(report => report?.[metric] ?? []);
    return values.length === 3 ? values.reduce((sum, value) => sum + value, 0) / 3 : null;
  }

  return {
    mrr: average("mrr"),
    servingCost: average("servingCost"),
    margin: average("margin"),
    activeUsers: average("activeUsers"),
    allowanceReach: average("allowanceReach"),
  };
}

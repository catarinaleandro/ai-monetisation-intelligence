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
};

type Totals = Pick<Cohort, "activeUsers" | "requests" | "allowanceEncounters" | "revenueCents" | "servingCostCents">;

type PlanSnapshot = ReturnType<typeof snapshot> & { id: string; name: string };
export type MonthReport = ReturnType<typeof snapshot> & { month: string; plans: PlanSnapshot[] };

const totals = (): Totals => ({
  activeUsers: 0, requests: 0, allowanceEncounters: 0, revenueCents: 0, servingCostCents: 0,
});

function add(target: Totals, row: Cohort) {
  target.activeUsers += row.activeUsers;
  target.requests += row.requests;
  target.allowanceEncounters += row.allowanceEncounters;
  target.revenueCents += row.revenueCents;
  target.servingCostCents += row.servingCostCents;
}

export function marginChange(current: number | null, prior: number | null | undefined) {
  if (current === null || prior == null) return null;
  return (Math.round(current * 100) - Math.round(prior * 100)) / 100;
}


function snapshot({ revenueCents, servingCostCents, ...counts }: Totals) {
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
    revenue: revenueCents / 100,
    servingCost: servingCostCents / 100,
    contribution: contributionCents / 100,
    margin,
  };
}

export function reportByMonth(rows: Cohort[], plan: string, segment: string): MonthReport[] {
  const months = new Map<string, { total: Totals; plans: Map<string, Totals & { id: string; name: string }> }>();

  for (const row of rows) {
    if ((plan && row.planId !== plan) || (segment && row.segment !== segment)) continue;
    let month = months.get(row.month);
    if (!month) {
      month = { total: totals(), plans: new Map() };
      months.set(row.month, month);
    }
    let planTotal = month.plans.get(row.planId);
    if (!planTotal) {
      planTotal = { ...totals(), id: row.planId, name: row.planName };
      month.plans.set(row.planId, planTotal);
    }
    add(month.total, row);
    add(planTotal, row);
  }

  return [...months.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([month, data]) => ({
    month,
    ...snapshot(data.total),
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

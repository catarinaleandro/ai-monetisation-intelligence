export const activeUserDropThresholdPct = 10;
export const demoActiveUserDropThresholdPct = 5;

export function compareActiveUsers(current: number | undefined, previous: number | undefined, thresholdPct = activeUserDropThresholdPct) {
  if (current == null || previous == null || previous <= 0) return null;

  const usersLost = previous - current;
  return {
    current,
    previous,
    usersLost,
    dropPct: (100 * usersLost) / previous,
    triggered: 100 * usersLost > thresholdPct * previous,
  };
}

export type ActiveUserComparison = ReturnType<typeof compareActiveUsers>;

export const actionLabels = {
  task: "Create an investigation task",
  data_issue: "Open a data issue",
} as const;

export const destinations = {
  task: "Team task inbox",
  data_issue: "Data issue inbox",
} as const;

export type Action = keyof typeof actionLabels;
export type Status = "pending" | "approved" | "rejected";
export type Decision = Exclude<Status, "pending">;

type RecordBase = { id: string; action: Action; title: string };
export type Audit = RecordBase & { scope_label: string; status: Status; reviewer: string | null; decided_at: string | null };
export type Delivery = RecordBase & { draft: string; arrived_at: string };
export type Workflow = { proposal: (Audit & { draft: string }) | null; audit: Audit[]; deliveries: Delivery[] };

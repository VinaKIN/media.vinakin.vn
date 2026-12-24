const day = 86400000;
export const automation = {
  source: "custom_extension",
  enabled: false,
  timezone: "UTC",
  layers: ["approval", "alert", "notification"],
  approval: {
    levels: ["same-team-manager", "same-tenant-director"],
    rejectReason: true,
  },
  recipients: [],
  threshold: null,
  send: false,
  activityRoute: { gps: false, camera: false, retention: null },
} as const;
export const rules = [
  {
    trigger: "approval.requested",
    condition: "policy configured",
    recipients: "assigned approvers",
    stop: "rejected or final decision",
  },
  {
    trigger: "quote",
    condition: "elapsed > 5d",
    recipients: "assigned owner",
    stop: "stage changed",
  },
  {
    trigger: "overdue",
    condition: "now > due",
    recipients: "assigned owner",
    stop: "paid",
  },
  {
    trigger: "silent7",
    condition: "7d <= elapsed < 15d",
    recipients: "assigned owner",
    stop: "replied",
  },
  {
    trigger: "silent15",
    condition: "elapsed >= 15d",
    recipients: "assigned owner",
    stop: "replied",
  },
  {
    trigger: "notification",
    condition: "explicit opt-in and approved template",
    recipients: "approved recipient",
    stop: "withdrawn or sent",
  },
] as const;
export function notificationKey(
  tenant: string,
  id: string,
  trigger: (typeof rules)[number]["trigger"],
  cycleStart: number,
) {
  return JSON.stringify([tenant, id, trigger, cycleStart]);
}
export function alerts(
  now: number,
  state: {
    quoteSince?: number;
    paid?: boolean;
    due?: number;
    lastContact?: number;
    replied?: boolean;
  },
) {
  const output: ("silent7" | "silent15" | "overdue" | "quote")[] = [];
  if (state.quoteSince !== undefined && now - state.quoteSince > 5 * day)
    output.push("quote");
  if (state.due !== undefined && state.paid === false && now > state.due)
    output.push("overdue");
  if (state.lastContact !== undefined && state.replied === false) {
    const elapsed = (now - state.lastContact) / day;
    if (elapsed >= 15) output.push("silent15");
    else if (elapsed >= 7) output.push("silent7");
  }
  return output;
}
// Planning only: callers must persist the receipt key atomically with enqueue.
export function pendingAlerts(
  now: number,
  tenant: string,
  record: string,
  state: Parameters<typeof alerts>[1],
  receipts: ReadonlySet<string>,
) {
  return alerts(now, state).flatMap((trigger) => {
    const start =
      trigger === "quote"
        ? state.quoteSince
        : trigger === "overdue"
          ? state.due
          : state.lastContact;
    if (start === undefined) return [];
    const key = notificationKey(tenant, record, trigger, start);
    return receipts.has(key) ? [] : [{ trigger, key }];
  });
}

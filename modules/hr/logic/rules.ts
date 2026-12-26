import type { Book, Policy, Edition, Employee, Calculation } from "../types";
import { initialOvertime } from "../overtime-options";
import { initialPunctuality } from "../punctuality-options";
import { defaultRequests } from "../request-options";
import { OptionsSchema, type Options } from "../attendance-options";

export const policyKeys = {
  attendance: ["standard", "accuracy", "radius", "outside"],
  overtime: ["weekday", "rest", "holiday"],
  leave: ["annual", "longAbsence", "holidays"],
  punctuality: ["tolerance"],
  requests: ["remote"],
} as const satisfies Record<string, readonly (keyof Policy)[]>;
export type Rule = keyof typeof policyKeys;

export const defaultOptions = OptionsSchema.parse({});
export const defaultPolicy: Policy = {
  radius: { VP: 150, KHO: 150, CT: 150 },
  accuracy: 60,
  standard: 26,
  annual: 12,
  tolerance: 0,
  weekday: 150,
  rest: 200,
  holiday: 300,
  remote: true,
  outside: true,
  longAbsence: 3,
  holidays: [],
};
export function ancestors(db: Book, unit: string) {
  const list: string[] = [];
  let cursor = unit;
  while (cursor && !list.includes(cursor)) {
    list.push(cursor);
    cursor = db.units?.find((u) => u.id === cursor)?.parent ?? "";
  }
  return [...list, ""];
}
function nearest<T extends { unit?: string; from: string; version: number; inherit?: boolean }>(
  list: T[] | undefined,
  path: string[],
  day: string,
) {
  if (!list?.length) return;
  for (const unit of path) {
    let best: T | undefined;
    for (const r of list)
      if (
        (r.unit ?? "") === unit &&
        r.from <= day &&
        (!best || best.from < r.from || (best.from === r.from && best.version < r.version))
      )
        best = r;
    if (best && !best.inherit) return best;
  }
}
// Each family inherits independently. An explicit reset resumes following future parent versions.
export function effective(db: Book, unit: string, d: string) {
  const path = ancestors(db, unit);
  const old = nearest(db.policyVersions, path, d);
  const base = old?.policy ?? db.regulations?.initial ?? db.policy,
    calc = old?.calculation ?? db.calculation ?? {};
  const current: Partial<Record<Rule, Edition>> = {};
  let options: Options = {
    ...defaultOptions,
    partialShift: calc.partialShift ?? "minutes",
    partialMonth: calc.partialMonth ?? "actual",
    standard: calc.standard ?? "calendar",
  };
  const policy = { ...base };
  let version = old?.version ?? (db.policyHistory?.length ?? 0) + 1;
  const log = db.regulations?.history;
  if (log?.length) version = old?.version ?? Math.max(1, log[0].version - 1);
  if (log?.length)
    for (const key of Object.keys(policyKeys) as Rule[]) {
      const r = nearest(
        log.filter((x) => x.section === key),
        path,
        d,
      );
      if (!r) continue;
      current[key] = r;
      for (const field of policyKeys[key]) Object.assign(policy, { [field]: r.policy[field] });
      if (key === "attendance" && r.options) options = r.options;
      version = Math.max(version, r.version);
    }
  const calculation: Calculation = {
    ...calc,
    partialShift: options.partialShift,
    partialMonth: options.partialMonth,
    standard: options.standard,
  };
  const overtime = current.overtime?.overtime ?? initialOvertime(policy, calculation);
  const punctuality = current.punctuality?.punctuality ?? initialPunctuality(calculation);
  return {
    version,
    policy,
    calculation,
    options,
    current,
    overtime,
    leave: current.leave?.leave,
    punctuality,
    requests: current.requests?.requests ?? defaultRequests(),
  };
}
export const rulesOn = (db: Book, p: Employee, d: string) => effective(db, p.unit ?? p.org, d);
export function standardFor(db: Book, p: Employee, d: string, scheduled: number) {
  const { policy, options } = rulesOn(db, p, d);
  const targets = options.targets;
  const find = (by: Options["targets"][number]["by"], key?: string) =>
    targets.find((t) => t.by === by && t.key === key)?.days;
  const unit = ancestors(db, p.unit ?? p.org)
    .map((key) => find("unit", key))
    .find((n) => n !== undefined);
  return (
    find("employee", p.id) ??
    p.standard ??
    find("title", p.title) ??
    find("workplace", p.workplace ?? p.org) ??
    find("labor", p.labor) ??
    unit ??
    (options.standard === "manual" ? policy.standard : scheduled)
  );
}

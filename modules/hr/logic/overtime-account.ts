import type { Book, Employee, Form } from "../types";
import { limitLabels, type Overtime, type OTPart } from "../overtime-options";
import { dateAt, period, scheduleOn, stamp, weekDay } from "./schedule";
import { calculateOT, durationText } from "./overtime";
import { dayFacts } from "./workday";

type Candidate = Pick<Form, "id" | "from" | "start" | "end" | "otChoice">;
type Limit = keyof Overtime["limits"];
const monday = (day: string) => dateAt(day, -((weekDay(day) + 6) % 7));
const group = (day: string, key: Limit) =>
  key === "week" ? monday(day) : key === "month" ? period(day) : key === "year" ? day.slice(0, 4) : day;
export function plannedOT(db: Book, p: Employee, f: Candidate) {
  if (!f.from || !f.start || !f.end || f.start === f.end) return [];
  return calculateOT(db, p, f.from, scheduleOn(db, p, f.from), [f], 0, 0, f.from, true).otParts;
}
// Read only dates with OT evidence or an approved attendance correction. Locked days use their snapshots.
export function confirmed(db: Book, p: Employee, today: string, include: (d: string) => boolean) {
  const dates = new Set<string>();
  const add = (d: string) => {
    if (d <= today && (include(d) || include(dateAt(d, 1)))) dates.add(d);
  };
  for (const v of db.punches) if (v.employee === p.id) add(v.day);
  for (const f of db.forms)
    if (f.employee === p.id && f.status === "Đã duyệt" && ["LAM_THEM", "CAP_NHAT_CONG"].includes(f.kind))
      add(f.from);
  for (const saved of Object.values(db.periods))
    if (saved.locked && saved.days) {
      for (const key of Object.keys(saved.days)) if (key.startsWith(p.id + "/")) add(key.slice(-10));
    }
  return [...dates]
    .flatMap((d) => dayFacts(db, p, d, today).facts.otParts)
    .filter((r) => include(r.day) && r.day <= today);
}

// A minute reserved on a request and present in a punch is counted just once.
function counted(rows: OTPart[]) {
  const spans = rows
    .filter((r) => r.start !== undefined)
    .map((r) => [r.start!, r.start! + r.minutes])
    .sort((a, b) => a[0] - b[0]);
  let total = 0,
    end = 0;
  for (const [a, b] of spans) {
    total += Math.max(0, b - Math.max(a, end));
    end = Math.max(b, end);
  }
  return total + rows.filter((r) => r.start === undefined).reduce((s, r) => s + r.minutes, 0);
}
export function checkOvertime(db: Book, p: Employee, f: Candidate, today: string) {
  const parts = plannedOT(db, p, f);
  const days = [...new Set(parts.map((r) => r.day))];
  const checks: {
    key: Limit;
    day: string;
    limit: number | null;
    minutes: number;
    exceeds: boolean;
    block: boolean;
  }[] = [];
  const warnings: string[] = [];
  if (!days.length) return { parts, checks, warnings, blocked: false };
  const include = (d: string) =>
    days.some((day) => day.slice(0, 4) === d.slice(0, 4) || monday(d) === monday(day));
  const rows = new Map<string, OTPart[]>();
  function add(r: OTPart) {
    if (!include(r.day)) return;
    if (!rows.has(r.day)) rows.set(r.day, []);
    rows.get(r.day)!.push(r);
  }
  for (const r of confirmed(db, p, today, include)) add(r);
  for (const other of db.forms) {
    if (
      other.employee !== p.id ||
      other.kind !== "LAM_THEM" ||
      other.id === f.id ||
      !["Đã duyệt", "Chờ duyệt"].includes(other.status)
    )
      continue;
    if (!include(other.from) && !include(other.to)) continue;
    for (const r of plannedOT(db, p, other)) if (!db.periods[period(r.day)]?.locked) add(r);
  }
  for (const r of parts) add(r);
  const sums = [...rows].map(([day, entries]) => ({ day, minutes: counted(entries) }));
  for (const day of days) {
    const plan = scheduleOn(db, p, day),
      o = plan.overtime;
    const keys: Limit[] = [plan.dayType === "weekday" ? "weekday" : "rest", "week", "month", "year"];
    for (const key of keys) {
      const limit = o.limits[key],
        bucket = group(day, key);
      if (
        checks.some(
          (x) =>
            x.key === key &&
            group(x.day, key) === bucket &&
            x.limit === limit &&
            x.block === (o.excess === "block"),
        )
      )
        continue;
      let minutes = sums.reduce((n, x) => (group(x.day, key) === bucket ? n + x.minutes : n), 0);
      // Older closed books have totals but no per-day rows. Use their immutable month totals.
      if (key === "year" || key === "month") {
        for (const [month, m] of Object.entries(db.periods)) {
          if (!m.locked || m.days || group(month + "-01", key) !== bucket) continue;
          const frozen = m.rows.find((r) => r.id === p.id);
          if (frozen) {
            minutes -= sums.filter((r) => period(r.day) === month).reduce((s, r) => s + r.minutes, 0);
            minutes += frozen.ot.reduce((s, v) => s + v, 0);
          }
        }
      }
      if (key === "month" || key === "year")
        minutes += (db.priorOT ?? [])
          .filter((x) => x.employee === p.id && group(x.month + "-01", key) === bucket)
          .reduce((n, x) => n + x.minutes, 0);
      const exceeds = limit !== null && minutes > limit;
      checks.push({ key, day, limit, minutes, exceeds, block: o.excess === "block" });
      if (exceeds)
        warnings.push(
          "Vượt hạn mức " +
            limitLabels[key] +
            " · " +
            stamp(day) +
            " · " +
            durationText(minutes) +
            " / " +
            durationText(limit!),
        );
    }
  }
  return { parts, checks, warnings, blocked: checks.some((c) => c.exceeds && c.block) };
}

// A derived fund has no second posting when an event is retried or an old book reopens.
export function compFund(db: Book, p: Employee, today: string) {
  const entries = confirmed(db, p, today, () => true).filter((r) => r.benefit === "comp" && r.request);
  const lots = entries
    .map((r) => {
      const opt = scheduleOn(db, p, r.day).leaveRule;
      const expires = opt?.expireComp ? dateAt(r.day, opt.compDays!) : "";
      return {
        key: [r.request, r.day, r.start ?? "", r.band ?? ""].join("/"),
        day: r.day,
        expires,
        minutes: r.minutes,
        request: r.request,
      };
    })
    .sort((a, b) => (a.expires || "z").localeCompare(b.expires || "z") || a.day.localeCompare(b.day));
  const earned = lots.reduce((s, l) => s + l.minutes, 0);
  let used = 0,
    held = 0,
    shortage = 0;
  for (const f of db.forms)
    if (f.employee === p.id && f.kind === "BU" && ["Chờ duyệt", "Đã duyệt"].includes(f.status)) {
      for (const row of f.compUse ?? []) {
        if (f.status === "Chờ duyệt") held += row.minutes;
        else used += row.minutes;
        let due = row.minutes;
        for (const l of lots)
          if (l.key === row.key && due > 0) {
            const take = Math.min(l.minutes, due);
            l.minutes -= take;
            due -= take;
          }
        shortage += due;
      }
    }
  const expired = lots.reduce((s, l) => s + (l.expires && l.expires < today ? l.minutes : 0), 0);
  return { entries, earned, held, used, expired, lots, shortage, remaining: earned - held - used - expired };
}
export function reserveComp(db: Book, p: Employee, f: Form, today: string) {
  const fund = compFund(db, p, today);
  const use: NonNullable<Form["compUse"]> = [];
  for (const { day, minutes } of f.leavePlan ?? []) {
    let need = minutes;
    for (const lot of fund.lots) {
      if (
        !need ||
        !lot.minutes ||
        lot.day > day ||
        (lot.expires && (lot.expires < day || lot.expires < today))
      )
        continue;
      const take = Math.min(need, lot.minutes);
      use.push({ key: lot.key, day, minutes: take });
      lot.minutes -= take;
      need -= take;
    }
    if (need || fund.shortage) throw Error("Quỹ nghỉ bù không đủ phút còn hạn cho " + stamp(day) + ".");
  }
  if (!use.length) throw Error("Cần kiểm tra thời lượng nghỉ bù.");
  f.compUse = use;
}

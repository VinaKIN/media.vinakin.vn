import type { Book, Employee, Form } from "../types";
import { ratesFor, type Area, type OTPart, type Overtime } from "../overtime-options";
import { after, dateAt, employed, mins, scheduleOn, shiftWindow } from "./schedule";

type Plan = ReturnType<typeof scheduleOn>;
export type Interval = Pick<Form, "from" | "start" | "end">;
type Request = Pick<Form, "id" | "start" | "end" | "otChoice">;
const triple = (): [number, number, number] => [0, 0, 0];
const windowOf = (f: Pick<Interval, "start" | "end">) => ({
  start: mins(f.start),
  end: after(mins(f.start), f.end),
});
const inClock = (n: number, from: string, to: string) =>
  from < to ? n >= mins(from) && n < mins(to) : n >= mins(from) || n < mins(to);
const points = (plan: Plan) => {
  const { start, end, lunch, resume } = shiftWindow(plan.shift, plan.short);
  return { start, end, lunch, resume };
};
export function overlapOT(a: Interval, b: Interval) {
  const x = windowOf(a),
    y = windowOf(b),
    offset = (Date.parse(b.from) - Date.parse(a.from)) / 60000;
  return x.start < y.end + offset && x.end > y.start + offset;
}
export function overlapsShift(db: Book, p: Employee, f: Interval) {
  const v = windowOf(f);
  for (const offset of [-1, 0, 1]) {
    const plan = scheduleOn(db, p, dateAt(f.from, offset));
    if (!plan.scheduled) continue;
    const { start, end, lunch, resume } = points(plan);
    if (
      [
        [start, lunch],
        [resume, end],
      ].some(([a, b]) => b > a && v.start < b + 1440 * offset && v.end > a + 1440 * offset)
    )
      return true;
  }
  return false;
}
function areaAt(plan: Plan, t: number): Area | undefined {
  const w = points(plan),
    o = plan.overtime;
  if (plan.dayType !== "weekday") {
    if (o.restWindow && !inClock(t, o.restWindow.from, o.restWindow.to)) return;
    if (o.deductBreak && t >= w.lunch && t < w.resume) return;
    return plan.dayType;
  }
  if (t < w.start) return "before";
  if (t >= w.end) return "after";
  if (t >= w.lunch && t < w.resume) return "break";
  return;
}

type Slice = Required<Pick<OTPart, "start" | "raw">> & OTPart & { rule: Overtime; minimum: number };
// Apply the minimum and rounding once per continuous block, before splitting the credited minutes.
function finish(slices: Slice[], origin: string) {
  const output: OTPart[] = [];
  for (let i = 0; i < slices.length;) {
    const first = slices[i];
    let j = i + 1,
      total = first.raw;
    while (j < slices.length) {
      const prev = slices[j - 1],
        r = slices[j];
      if (
        prev.start + prev.raw !== r.start ||
        prev.request !== r.request ||
        prev.minimum !== r.minimum ||
        prev.rule.step !== r.rule.step ||
        prev.rule.rounding !== r.rule.rounding
      )
        break;
      total += r.raw;
      j++;
    }
    const { rounding, step } = first.rule;
    let credit =
      total < first.minimum
        ? 0
        : rounding === "off"
          ? total
          : (rounding === "nearest" ? Math.round : Math.floor)(total / step) * step;
    for (; i < j; i++) {
      const { day, type, night, start, raw, band, factor, benefit, request, version } = slices[i];
      const minutes = i === j - 1 ? credit : Math.min(raw, credit);
      credit -= minutes;
      if (minutes > 0)
        output.push({
          day,
          type,
          minutes,
          night,
          start: origin === day ? start : start % 1440,
          raw,
          band,
          factor,
          benefit,
          request,
          version,
        });
    }
  }
  return output;
}
export function calculateOT(
  db: Book,
  p: Employee,
  d: string,
  plan: Plan,
  requests: Request[],
  start: number,
  end: number,
  today: string,
  preview = false,
) {
  const ot = triple(),
    otDay = triple(),
    otNight = triple();
  const result = { ot, otDay, otNight, otParts: [] as OTPart[], otMeals: 0 };
  const windows = requests.filter((r) => r.start && r.end).map((f) => ({ ...windowOf(f), f }));
  if (!windows.length && (!(end > start) || !Object.values(plan.overtime.basis).includes("actual")))
    return result;
  const limit = Math.max(end, ...windows.map((w) => w.end));
  const cuts = new Set<number>([0, 1440, start, end, limit, ...windows.flatMap((w) => [w.start, w.end])]);
  const next = limit > 1440 ? scheduleOn(db, p, dateAt(d, 1)) : plan;
  const initial = points(plan);
  for (const offset of [0, 1440]) {
    if (offset >= limit) continue;
    const current = offset ? next : plan;
    const { overtime: o, calculation: calc } = offset && plan.overtime.split ? current : plan;
    for (const x of Object.values(points(current))) cuts.add(offset + x);
    for (const x of [
      calc.nightStart ?? "22:00",
      calc.nightEnd ?? "08:00",
      ...o.bands.flatMap((b) => [b.from, b.to]),
    ])
      cuts.add(offset + mins(x));
    if (o.restWindow) {
      cuts.add(offset + mins(o.restWindow.from));
      cuts.add(offset + mins(o.restWindow.to));
    }
  }
  const bounds = [...cuts].filter((v) => v >= 0 && v <= limit).sort((a, b) => a - b);
  const slices: Slice[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i],
      b = bounds[i + 1],
      t = a % 1440,
      overnight = a >= 1440;
    const actual = end > start && start <= a && b <= end;
    const request = windows.find((w) => w.start <= a && b <= w.end)?.f;
    if (!actual && !request) continue;
    const calendar = overnight ? next : plan;
    if ((!preview && !actual && calendar.day > today) || !employed(p, calendar.day)) continue;
    // The overnight portion of a scheduled shift remains regular time.
    const area = overnight && plan.scheduled && a < initial.end ? areaAt(plan, a) : areaAt(calendar, t);
    if (!area) continue;
    const ratePlan = overnight && plan.overtime.split ? calendar : plan;
    const { overtime: o, policy, calculation: calc } = ratePlan;
    const basis = o.basis[area];
    if (
      basis === "none" ||
      (!preview && ((basis !== "actual" && !request) || (basis !== "approved" && !actual)))
    )
      continue;
    const type = ratePlan.dayType === "holiday" ? 2 : ratePlan.dayType === "rest" ? 1 : 0;
    const night = inClock(t, calc.nightStart ?? "22:00", calc.nightEnd ?? "08:00");
    const band = o.bands.find((x) => inClock(t, x.from, x.to));
    const benefit = request?.otChoice ?? band?.benefit ?? "pay";
    if (benefit === "comp" && !preview && (!actual || !request)) continue;
    const factor = band ? band.rates[type] : night ? null : ratesFor(policy)[type];
    slices.push({
      day: ratePlan.day,
      type,
      night,
      start: a,
      raw: b - a,
      minutes: b - a,
      rule: o,
      minimum: Math.max(o.minimum, plan.shift.overtimeMin ?? 0),
      band: band ? band.from + "–" + band.to : "Ngoài khung",
      factor,
      benefit,
      request: request?.id,
      version: ratePlan.version,
    });
  }
  result.otParts = finish(slices, d);
  for (const r of result.otParts) {
    ot[r.type] += r.minutes;
    (r.night ? otNight : otDay)[r.type] += r.minutes;
    if (r.type === 1 && (r.day === d ? plan : next).overtime.restMeal) result.otMeals = 1;
  }
  return result;
}
export const durationText = (minutes: number) =>
  minutes === 0
    ? "0 phút"
    : [minutes >= 60 ? Math.floor(minutes / 60) + " giờ" : "", minutes % 60 ? (minutes % 60) + " phút" : ""]
        .filter(Boolean)
        .join(" ");

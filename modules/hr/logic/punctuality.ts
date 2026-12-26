import type { Shift, Form } from "../types";
import type { Edge, Punctuality, ReasonGroup } from "../punctuality-options";
import { after, mins, shiftWindow } from "./schedule";

export function graceFor(o: Punctuality, tolerance: number, edge: Edge, shift?: Shift) {
  const byShift =
    shift &&
    (o.shifts.find((s) => s.id === shift.id)?.[edge] ??
      (edge === "late" ? shift.lateGrace : shift.earlyGrace));
  return byShift ?? o[edge] ?? tolerance;
}

export function assessMinutes(raw: number, grace: number, o: Punctuality) {
  if (raw <= grace) return 0;
  const value = raw - (o.mode === "excess" ? grace : 0);
  if (o.round === "off") return value;
  const round = o.round === "up" ? Math.ceil : o.round === "down" ? Math.floor : Math.round;
  return Math.min(1440, round(value / o.step) * o.step);
}

export function permitWindow(shift: Shift, short: boolean, start: string, end: string) {
  const span = shiftWindow(shift, short);
  const from = after(span.start, start),
    to = after(span.start, end);
  const valid = !!start && !!end && from < to;
  return {
    from,
    to,
    late: valid && from === span.start && to < span.end,
    early: valid && from > span.start && to === span.end,
  };
}

type Approved = Pick<Form, "kind" | "start" | "end" | "reasonGroup">;
type Input = {
  shift: Shift;
  o: Punctuality;
  tolerance: number;
  open: number;
  close: number;
  lunch: number;
  resume: number;
  expected: number;
  scheduled: number;
  leave: number;
  minutes: number;
  actual: boolean;
  rawLate: number;
  rawEarly: number;
  makeup: number;
  approved: Approved[];
  partial?: "half" | "minutes";
};
export function onTime(input: Input) {
  const { o, shift, open, close, expected, minutes, scheduled, leave, actual, lunch, resume } = input;
  const assess = (edge: Edge, raw: number) => {
    const late = edge === "late";
    const grace = graceFor(o, input.tolerance, edge, shift);
    const form = input.approved.find(
      (f) =>
        (f.kind === (late ? "DI_TRE" : "VE_SOM") || f.kind === "DI_MUON_VE_SOM") &&
        mins(late ? f.start : f.end) === (late ? open : close) % 1440,
    );
    const covered = form ? Math.min(raw, after(mins(form.start), form.end) - mins(form.start)) : 0;
    const permit = o.permits[form?.reasonGroup ?? "other"];
    const value = assessMinutes(raw - (permit === "count" ? 0 : covered), grace, o);
    const band = o.bands.find((b) => b.from <= value && (b.to === null || value <= b.to));
    // Replace lost working minutes once. Lunch, approved minutes and flexible makeup are never charged twice.
    const net = (n: number) => {
      const a = late ? open : Math.max(open, close - n),
        b = late ? Math.min(close, open + n) : close;
      return Math.max(0, b - a - Math.max(0, Math.min(b, resume) - Math.max(a, lunch)));
    };
    const approvedNet = net(covered);
    let restore = permit === "paid" ? approvedNet : 0,
      fixed = 0;
    if (band && raw > covered) {
      restore += net(raw) - approvedNet;
      if (band.outcome === "minutes") restore -= Math.max(0, value - (permit === "count" ? covered : 0));
      if (band.outcome === "fixed") fixed = band.days ?? 0;
    }
    return {
      grace,
      covered,
      permit,
      value,
      counted: band?.outcome === "record" ? 0 : value,
      outcome: band?.outcome,
      restore,
      fixed,
    };
  };
  const late = assess("late", Math.max(0, input.rawLate - input.makeup)),
    early = assess("early", input.rawEarly);
  const fraction =
    actual && expected ? Math.min(1, Math.max(0, (minutes + late.restore + early.restore) / expected)) : 0;
  const ratio = input.partial === "half" && fraction > 0 && fraction < 1 ? 0.5 : fraction;
  const worked = Math.max(0, Math.min(scheduled - leave, scheduled * ratio) - late.fixed - early.fixed);
  return { late, early, worked, fraction };
}

export function trial(
  o: Punctuality,
  tolerance: number,
  shift: Shift,
  short: boolean,
  arrive: string,
  depart: string,
  group?: ReasonGroup,
  partial?: "half" | "minutes",
) {
  const { start: open, end: close, lunch, resume } = shiftWindow(shift, short);
  const from = mins(arrive) + (close > 1440 && mins(arrive) < close - 1440 ? 1440 : 0);
  const to = mins(depart) + (close > 1440 && mins(depart) < from ? 1440 : 0);
  if (!arrive || !depart || from >= to || from >= close || to <= open) return;
  const expected = (!short && shift.standardMinutes) || close - open - (resume - lunch);
  const minutes =
    Math.min(to, close) - Math.max(from, open) - Math.max(0, Math.min(to, resume) - Math.max(from, lunch));
  const rawLate = Math.max(0, from - open),
    rawEarly = Math.max(0, close - to);
  const approved: Approved[] = [];
  if (group && rawLate)
    approved.push({ kind: "DI_TRE", start: shift.start, end: arrive, reasonGroup: group });
  if (group && rawEarly)
    approved.push({ kind: "VE_SOM", start: depart, end: short ? shift.sat : shift.end, reasonGroup: group });
  return onTime({
    o,
    tolerance,
    shift,
    open,
    close,
    lunch,
    resume,
    expected,
    minutes,
    rawLate,
    rawEarly,
    approved,
    actual: true,
    makeup: 0,
    scheduled: (shift.dayCredit ?? 1) * (short ? 0.5 : 1),
    leave: 0,
    partial,
  });
}

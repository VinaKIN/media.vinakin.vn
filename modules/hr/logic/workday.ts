import { leaveType, leaveReview } from "./leave";
import { standardFor } from "./rules";
import { calculateOT } from "./overtime";
import { onTime } from "./punctuality";
import {
  isLeave,
  type Book,
  type DayFacts,
  type Employee,
  type Form,
  type HrTag,
  type Summary,
} from "../types";
import {
  dateAt,
  employed,
  leavePortion,
  endMonth,
  mins,
  period,
  range,
  reviewState,
  rulesOn,
  scheduleOn,
  shiftWindow,
} from "./schedule";

const overlap = (start: number, end: number, a: number, b: number) =>
  Math.max(0, Math.min(end, b) - Math.max(start, a));
const triple = (): [number, number, number] => [0, 0, 0];
const rounded = (value: number) => Math.round(value * 10000) / 10000;

function calculate(
  db: Book,
  p: Employee,
  d: string,
  today: string,
  items: Book["punches"],
  forms: Form[],
  fix?: Form,
): DayFacts {
  const plan = scheduleOn(db, p, d);
  const { shift, scheduled, policy, calculation, short } = plan;
  const { start, end, lunch, resume } = shiftWindow(shift, short);
  const expected = (!short && shift.standardMinutes) || end - start - (resume - lunch);
  const approved = forms.filter((f) => f.status === "Đã duyệt");
  const valid = items.filter((v) => ["Hợp lệ", "Đã duyệt"].includes(reviewState(db, v)));
  const arrive = fix?.start || valid.find((v) => v.kind === "in")?.time || "";
  const out = valid.find((v) => v.kind === "out");
  const depart = fix?.end || out?.time || "";
  const crossesMidnight = end > 1440 || approved.some((f) => f.kind === "LAM_THEM" && f.start > f.end);
  const from = arrive ? mins(arrive) + (end > 1440 && mins(arrive) < end - 1440 ? 1440 : 0) : 0;
  const to = depart
    ? mins(depart) + ((crossesMidnight && mins(depart) < from) || (!fix && out?.nextDay) ? 1440 : 0)
    : 0;
  const actual = !!arrive && !!depart && to > from && employed(p, d);
  const breaks = approved.filter((f) => isLeave(f.kind));
  const warnings: string[] = [];
  let unresolved = 0;
  let leave = 0,
    paid = 0;
  const paidByKind: Record<string, number> = {};
  for (const f of breaks) {
    const portion = leavePortion(plan, f.half);
    const days = Math.min(scheduled - leave, portion);
    const review = leaveReview(db, p, f, d);
    if (review && days) {
      warnings.push(review);
      unresolved += days;
    }
    const planned = f.leavePlan?.find((x) => x.day === d);
    const original = planned?.scheduledDays ?? planned?.days;
    if (
      original !== undefined
        ? original !== portion
        : !portion && (f.from === f.to || plan.dayType === "holiday")
    )
      warnings.push("Đơn đã duyệt trùng lịch nghỉ hoặc đổi ca. Giữ số phép đã duyệt, cần Nhân sự kiểm tra.");
    const rate = review ? 0 : (leaveType(db, p, d, f.kind)?.pay ?? 0) / 100;
    leave += days;
    paid += days * rate;
    paidByKind[f.kind] = (paidByKind[f.kind] ?? 0) + days * rate;
  }
  const open = !short && breaks.some((f) => f.half === "Sáng") ? resume : start;
  const close = !short && breaks.some((f) => f.half === "Chiều") ? lunch : end;
  const net = (a: number, b: number) =>
    overlap(a, b, open, close) - overlap(a, b, Math.max(open, lunch), Math.min(close, resume));
  const opts = plan.options;
  const requestOnly = opts.trip === "request" && approved.some((f) => f.kind === "CONG_TAC") && d <= today;
  const delay = from - open;
  const makeup =
    opts.flex &&
    actual &&
    delay > 0 &&
    delay <= opts.flexMinutes &&
    to >= close + delay &&
    to <= 1440 &&
    !breaks.length &&
    !approved.some((f) => f.kind === "LAM_THEM")
      ? delay
      : 0;
  const minutes = actual ? net(from, to) + makeup : 0;
  const needed = scheduled > leave && !requestOnly;
  const rawLate = needed && arrive ? Math.max(0, from - open) : 0;
  const rawEarly = needed && depart ? Math.max(0, close - to) : 0;
  const assessed = onTime({
    shift,
    o: plan.punctuality,
    tolerance: policy.tolerance,
    open,
    close,
    lunch,
    resume,
    expected,
    scheduled,
    leave,
    minutes,
    actual,
    rawLate,
    rawEarly,
    makeup,
    approved,
    partial: calculation.partialShift,
  });
  const late = assessed.late.counted,
    early = assessed.early.counted,
    fraction = assessed.fraction;
  for (const [edge, value] of [
    ["Đi trễ", assessed.late],
    ["Về sớm", assessed.early],
  ] as const)
    if (value.outcome === "record")
      warnings.push(edge + " " + value.value + " phút · chỉ ghi nhận, không đếm lượt");
  const holiday = plan.dayType === "holiday" && d <= today;
  const holidayWork = holiday && actual ? (shift.dayCredit ?? 1) * fraction * (short ? 0.5 : 1) : 0;
  const holidayPay = !holiday
    ? 0
    : holidayWork
      ? opts.workedHoliday === "both"
        ? plan.normal
        : opts.workedHoliday === "remaining"
          ? Math.max(0, plan.normal - holidayWork)
          : 0
      : opts.paidHoliday
        ? plan.normal
        : 0;
  if (holidayPay) {
    paid += holidayPay;
    paidByKind.HOLIDAY = holidayPay;
  }
  const actualCredit = holiday
    ? holidayWork
    : plan.dayType === "rest" && actual && shift.rates
      ? (shift.dayCredit ?? 1) * fraction
      : requestOnly
        ? scheduled - leave
        : assessed.worked;
  const multiplier =
    shift.rates?.[holiday ? 2 : plan.dayType === "rest" ? 1 : 0] ?? (holiday ? policy.holiday / 100 : 1);
  const worked = actualCredit * multiplier;
  const trip = approved.some((f) => f.kind === "CONG_TAC") ? worked : 0;
  const remote = approved.some((f) => f.kind === "TU_XA") ? worked : 0;
  const allowance = (bands: typeof shift.meals) =>
    actualCredit ? (bands?.find((b) => b.from <= actualCredit && actualCredit <= b.to)?.value ?? 0) : 0;
  const pendingIn = items.some((v) => v.kind === "in" && reviewState(db, v) === "Chờ duyệt");
  const pending =
    unresolved > 0 ||
    items.some((v) => reviewState(db, v) === "Chờ duyệt") ||
    forms.some((f) => f.status === "Chờ duyệt");
  const missing = needed && !actual && (d < today || !!depart);
  if (forms.some((f) => isLeave(f.kind) && f.status === "Chờ duyệt" && leaveReview(db, p, f, d)))
    warnings.push("Đơn nghỉ chờ duyệt còn thiếu quy định. Nhân sự cần kiểm tra.");
  const otInfo = calculateOT(
    db,
    p,
    d,
    plan,
    approved.filter((f) => f.kind === "LAM_THEM" && f.from === d),
    from,
    actual ? to : 0,
    today,
  );
  if (otInfo.otParts.some((r) => r.night && r.factor === null)) warnings.push("Cần xác nhận hệ số ban đêm");
  if (otInfo.otParts.some((r) => !r.night && r.factor === null)) warnings.push("Cần xác nhận hệ số làm thêm");
  if (
    forms.some(
      (f) =>
        isLeave(f.kind) &&
        (f.status === "Đã duyệt" ? items.length > 0 || actual : f.status === "Chờ duyệt" && actual),
    )
  )
    warnings.push("Có đơn nghỉ và có mốc chấm");
  const status =
    unresolved > 0
      ? "Chờ Nhân sự"
      : pending
        ? "Chờ duyệt"
        : missing
          ? "Thiếu mốc"
          : leave && !needed
            ? "Đã nghỉ"
            : late && early
              ? "Muộn và về sớm"
              : late
                ? "Đi muộn"
                : early
                  ? "Về sớm"
                  : requestOnly
                    ? "Công tác theo đơn"
                    : actual
                      ? "Đủ mốc"
                      : arrive
                        ? "Đã vào"
                        : !scheduled
                          ? "Ngày nghỉ"
                          : d > today
                            ? "Theo lịch"
                            : "Chưa chấm";
  return {
    shift,
    source: plan.source,
    scheduled,
    standardDay: plan.standardDay,
    expected,
    dayType: plan.dayType,
    policyVersion: plan.version,
    arrive,
    depart,
    rawLate,
    rawEarly,
    late,
    early,
    minutes,
    worked,
    paid,
    unpaid: Math.max(0, leave - paid + holidayPay - unresolved),
    unresolved,
    paidByKind,
    leave,
    credit: rounded(worked + paid),
    trip,
    remote,
    meals: (trip || paid ? 0 : allowance(shift.meals)) + otInfo.otMeals,
    dispatch: allowance(shift.dispatch),
    ...otInfo,
    pending,
    pendingIn,
    missing,
    status,
    warnings,
    validIds: valid.map((v) => v.id),
  };
}

export function dayFacts(db: Book, p: Employee, d: string, today: string) {
  const saved = db.periods[period(d)];
  const snapshot = saved?.locked && saved.days?.[p.id + "/" + d];
  const items = db.punches.filter((v) => v.employee === p.id && v.day === d);
  const forms = db.forms.filter(
    (f) =>
      f.employee === p.id &&
      f.status !== "Nháp" &&
      f.from <= d &&
      (f.kind === "LAM_THEM" || f.kind === "CAP_NHAT_CONG" ? f.from === d : d <= f.to),
  );
  const approved = forms.filter((f) => f.kind === "CAP_NHAT_CONG" && f.status === "Đã duyệt");
  const last = db.adjustments?.findLast((a) => a.employee === p.id && a.day === d);
  const fix = approved.find((f) => f.id === last?.request) ?? approved.at(-1);
  const facts = snapshot || calculate(db, p, d, today, items, forms, fix);
  return { facts, items, forms, fix };
}

export function workday(
  db: Book,
  p: Employee,
  d: string,
  today: string,
  snapshot?: Record<string, DayFacts>,
) {
  const { facts, items, forms, fix } = dayFacts(db, p, d, today);
  if (snapshot) snapshot[p.id + "/" + d] = facts;
  const tags: HrTag = {
    org: p.org,
    shift: facts.shift.id,
    request_type: forms[0]?.kind,
    sla_status: items.some((v) => v.issues.includes("Ngoài bán kính GPS"))
      ? "NGOAI_GPS"
      : facts.pending
        ? "CHO_DUYET"
        : !db.periods[period(d)]?.locked
          ? "CHUA_KHOA_CONG"
          : undefined,
  };
  return {
    ...facts,
    d,
    p,
    items,
    validItems: items.filter((v) => facts.validIds.includes(v.id)),
    forms,
    fix,
    tags,
  };
}
export type Day = ReturnType<typeof workday>;

export const needsAttendance = (r: Day) => r.scheduled > r.leave && r.status !== "Công tác theo đơn";
export const present = (r: Day) => needsAttendance(r) && !!r.arrive;
export const onLeave = (r: Day) => r.scheduled > 0 && r.leave >= r.scheduled;
export function attendance(rows: Day[]) {
  const required = rows.filter(needsAttendance);
  const inside = required.filter(present);
  return {
    required,
    inside,
    absent: required.filter((r) => !present(r)),
    leave: rows.filter(onLeave),
    waiting: rows.filter((r) => r.pendingIn),
    total: required.length,
    count: inside.length,
    percent: required.length ? Math.round((inside.length * 100) / required.length) : null,
  };
}

export function summary(p: Employee, rows: Day[], db?: Book, month = rows[0]?.d.slice(0, 7)) {
  const settings = db && month ? rulesOn(db, p, endMonth(month)) : undefined;
  const rule = settings?.calculation;
  const partial = !!month && (p.joined > month + "-01" || (!!p.left && p.left <= endMonth(month)));
  const method = partial ? (rule?.partialMonth ?? "actual") : (rule?.method ?? "actual");
  const ot = triple();
  let scheduled = 0,
    worked = 0,
    paid = 0,
    unpaid = 0,
    awaitingLeave = 0,
    late = 0,
    absent = 0,
    pending = 0,
    minutes = 0,
    shortage = 0;
  const overtimeRows: NonNullable<Summary["overtimeRows"]> = [];
  let otMeals = 0;
  const addOT = (row: Day) => {
    for (const part of row.otParts) {
      if (month && period(part.day) !== month) continue;
      ot[part.type] += part.minutes;
      const { type, night, factor = null, benefit = "pay", band = "Bản cũ", minutes } = part;
      const group = overtimeRows.find(
        (r) =>
          r.type === type &&
          r.night === night &&
          r.factor === factor &&
          r.benefit === benefit &&
          r.band === band,
      );
      if (group) group.minutes += minutes;
      else overtimeRows.push({ type, night, factor, benefit, band, minutes });
    }
    if (row.otMeals && row.otParts.some((r) => r.type === 1 && (!month || period(r.day) === month)))
      otMeals += row.otMeals;
  };
  for (const r of rows) {
    scheduled += r.scheduled;
    worked += r.worked;
    paid += r.paid;
    unpaid += r.unpaid;
    awaitingLeave += r.unresolved ?? 0;
    minutes += r.minutes;
    late += Number(!!(r.late || r.early));
    pending += Number(r.pending || r.missing);
    if (r.missing) absent += r.scheduled - r.leave;
    else if (r.arrive && r.depart) shortage += Math.max(0, r.scheduled - r.leave - r.worked);
    addOT(r);
  }
  if (db && month) {
    const prev = dateAt(month + "-01", -1);
    if (employed(p, prev)) addOT(workday(db, p, prev, month + "-01"));
  }
  const standard =
    db && month
      ? standardFor(
          db,
          p,
          endMonth(month),
          rows.reduce((n, r) => n + (r.standardDay ?? r.scheduled), 0),
        )
      : (p.standard ?? scheduled);
  const actual = worked + paid;
  const fixed = Math.max(
    0,
    standard - unpaid - awaitingLeave - (partial && method === "fixed" ? 0 : absent + shortage),
  );
  return {
    id: p.id,
    name: p.name,
    org: p.org,
    scheduled,
    standard,
    minutes,
    late,
    pending,
    ot,
    otMeals,
    meals: rows.reduce((n, r) => n + r.meals, 0),
    dispatch: rows.reduce((n, r) => n + r.dispatch, 0),
    overtimeRows,
    absent,
    leave: rows.reduce((n, r) => n + r.leave, 0),
    paid,
    unpaid,
    worked,
    shortage,
    actual,
    fixed,
    method,
    credit: rounded(method === "actual" ? actual : fixed),
  } satisfies Summary;
}

export type Scope = { unit?: string; employees?: readonly string[] };
export function totals(
  db: Book,
  month: string,
  today: string,
  scope: Scope = {},
  snapshot?: Record<string, DayFacts>,
): Summary[] {
  const saved = db.periods[month];
  const includes = (id: string, unit: string) =>
    (!scope.unit || scope.unit === unit) && (!scope.employees || scope.employees.includes(id));
  if (saved?.locked) return structuredClone(saved.rows.filter((r) => includes(r.id, r.org)));
  const first = month + "-01",
    end = endMonth(month);
  const days = range(first, end);
  return db.employees
    .filter((p) => includes(p.id, p.unit ?? p.org) && p.joined <= end && (p.left ? p.left > first : p.active))
    .map((p) => {
      const rows = days.map((d) => workday(db, p, d, today, snapshot));
      return summary(p, rows, db, month);
    });
}

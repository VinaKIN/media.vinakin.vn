import {
  isLeave,
  type Book,
  type Employee,
  type Form,
  type Punch,
  type Role,
  type Summary,
  type HrTag,
} from "../types";
export function vietnam(at: string) {
  return new Date(Date.parse(at) + 7 * 3600000).toISOString().slice(0, 16);
}
export const dateAt = (d: string, n: number) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
export const stamp = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
export const weekDay = (d: string) => new Date(d).getUTCDay();
export const period = (d: string) => d.slice(0, 7);
export const endMonth = (m: string) =>
  new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10);
export const monthAt = (m: string, n: number) =>
  new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
export const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
export function range(from: string, to: string) {
  const count = 1 + (Date.parse(to) - Date.parse(from)) / 86400000;
  if (!Number.isInteger(count) || count < 1 || count > 366) return [];
  return Array.from({ length: count }, (_, i) => dateAt(from, i));
}
export const units = (d: string, holidays: string[] = []) =>
  holidays.includes(d) || weekDay(d) === 0 ? 0 : weekDay(d) === 6 ? 0.5 : 1;
export function duration(from: string, to: string, half: Form["half"], holidays: string[] = []) {
  return range(from, to).reduce((sum, d) => {
    const n = units(d, holidays);
    return sum + (half === "Cả ngày" ? n : n === 0 || (n === 0.5 && half === "Chiều") ? 0 : 0.5);
  }, 0);
}
// Count scheduled time backwards; a working Saturday morning contributes half a day.
export function noticeBy(day: string, holidays: string[]) {
  if (!day || !Number.isFinite(Date.parse(day))) return "";
  let remaining = 2,
    cursor = day;
  while (remaining > 0) {
    cursor = dateAt(cursor, -1);
    remaining -= units(cursor, holidays);
  }
  return cursor;
}
export function shortNotice(f: Pick<Form, "from" | "kind" | "at">, holidays: string[]) {
  return (
    ["NGHI_PHEP", "NGHI_KHONG_LUONG", "KET_HON"].includes(f.kind) &&
    vietnam(f.at).slice(0, 10) > noticeBy(f.from, holidays)
  );
}
export const chosen = (db: Book, p: Employee, d: string) =>
  db.shifts.find((s) => s.id === (db.assign[p.id + "/" + d] ?? p.shift))!;
export const names = {
  employee: "VNK01",
  manager: "VNK02",
  hr: "VNK03",
  accountant: "VNK04",
  director: "VNK05",
};
export const roleOf = (id: string): Role =>
  (Object.keys(names) as Role[]).find((k) => names[k] === id) ?? "employee";
export const direct = (p: Employee, viewer: string) =>
  p.id !== viewer &&
  ((roleOf(viewer) === "manager" && p.id !== names.director) ||
    (roleOf(viewer) === "director" && p.id !== names.director));
export function visible(db: Book, viewer: string) {
  const r = roleOf(viewer),
    own = db.employees.find((e) => e.id === viewer && e.active);
  if (!own) return [];
  return db.employees.filter(
    (e) =>
      e.active &&
      (e.id === viewer || r === "hr" || r === "director" || (r === "manager" && e.id !== names.director)),
  );
}
export const lateApproval = (f: Form, at: string) =>
  f.status === "Chờ duyệt" && Date.parse(at) - Date.parse(f.stageAt) >= 86400000;
export function waitingFor(f: Form, at: string, cover?: Book["cover"]) {
  const current = f.steps[f.step];
  if (f.status !== "Chờ duyệt") return;
  const d = vietnam(at).slice(0, 10);
  if (
    cover &&
    current === "manager" &&
    cover.from <= d &&
    d <= cover.to &&
    !f.steps.includes("director") &&
    f.employee !== names.director
  )
    return "director";
  if (
    lateApproval(f, at) &&
    current !== "director" &&
    f.employee !== names.director &&
    !f.steps.includes("director")
  )
    return "director";
  return current;
}
export function canSign(f: Form, who: string, at: string, cover?: Book["cover"]) {
  return who !== f.employee && waitingFor(f, at, cover) === roleOf(who);
}
export const available = (db: Book, p: Employee) =>
  p.balance -
  db.forms
    .filter(
      (f) => f.employee === p.id && f.kind === "NGHI_PHEP" && ["Chờ duyệt", "Đã duyệt"].includes(f.status),
    )
    .reduce((n, f) => n + f.days, 0);
export function reviewState(db: Book, v: Punch) {
  const item = db.reviews.find((r) => r.id === v.id);
  return item ? (item.accept ? "Đã duyệt" : "Từ chối") : v.issues.length ? "Chờ duyệt" : "Hợp lệ";
}
export function workday(db: Book, p: Employee, d: string, today: string) {
  const shift = chosen(db, p, d);
  const scheduled = p.joined > d ? 0 : units(d, db.policy.holidays);
  const end = weekDay(d) === 6 ? shift.sat : shift.end;
  const items = db.punches.filter((v) => v.employee === p.id && v.day === d);
  const good = items.filter((v) => ["Hợp lệ", "Đã duyệt"].includes(reviewState(db, v)));
  const forms = db.forms.filter(
    (f) => f.employee === p.id && f.status !== "Nháp" && f.from <= d && d <= f.to,
  );
  const approved = forms.filter((f) => f.status === "Đã duyệt");
  const fix = approved.filter((f) => f.kind === "CAP_NHAT_CONG").at(-1);
  const arrive = fix?.start || good.find((v) => v.kind === "in")?.time || "";
  const depart = fix?.end || good.find((v) => v.kind === "out")?.time || "";
  const breaks = approved.filter((f) => isLeave(f.kind));
  const leave = Math.min(
    scheduled,
    breaks.reduce((n, f) => n + duration(d, d, f.half, db.policy.holidays), 0),
  );
  const paid = Math.min(
    leave,
    breaks
      .filter((f) => ["NGHI_PHEP", "KET_HON", "CON_KET_HON"].includes(f.kind))
      .reduce((n, f) => n + duration(d, d, f.half, db.policy.holidays), 0),
  );
  const start = breaks.some((f) => f.half === "Sáng") ? shift.resume : shift.start;
  const until = breaks.some((f) => f.half === "Chiều") ? shift.lunch : end;
  const actual = !!(arrive && depart && arrive < depart);
  const overlap = (a: number, b: number) =>
    Math.max(0, b - a - Math.max(0, Math.min(b, mins(shift.resume)) - Math.max(a, mins(shift.lunch))));
  const minutes = actual
    ? overlap(Math.max(mins(arrive), mins(start)), Math.min(mins(depart), mins(until)))
    : 0;
  const expected = overlap(mins(start), mins(until));
  const latePermit = approved.find(
    (f) => (f.kind === "DI_TRE" || f.kind === "DI_MUON_VE_SOM") && f.start === start && f.end < until,
  );
  const earlyPermit = approved.find(
    (f) => (f.kind === "VE_SOM" || f.kind === "DI_MUON_VE_SOM") && f.end === until && f.start > start,
  );
  const late =
    scheduled > leave && arrive
      ? Math.max(0, mins(arrive) - mins(latePermit?.end || start) - db.policy.tolerance)
      : 0;
  const early =
    scheduled > leave && depart
      ? Math.max(0, mins(earlyPermit?.start || until) - mins(depart) - db.policy.tolerance)
      : 0;
  const pending =
    items.some((v) => reviewState(db, v) === "Chờ duyệt") || forms.some((f) => f.status === "Chờ duyệt");
  const missing = scheduled > leave && !actual && (d < today || !!depart);
  const credit =
    paid +
    (actual && expected > 0 ? Math.round((((scheduled - leave) * minutes) / expected) * 10000) / 10000 : 0);
  const ot = [0, 0, 0] as [number, number, number];
  if (actual)
    for (const f of approved.filter((f) => f.kind === "LAM_THEM")) {
      const startOT = Math.max(mins(arrive), mins(f.start)),
        endOT = Math.min(mins(depart), mins(f.end));
      ot[db.policy.holidays.includes(d) ? 2 : !scheduled ? 1 : 0] += Math.max(0, endOT - startOT);
    }
  const status = pending
    ? "Chờ duyệt"
    : missing
      ? "Thiếu công"
      : leave > 0 && leave === scheduled
        ? "Đã nghỉ"
        : late && early
          ? "Muộn và về sớm"
          : late
            ? "Đi muộn"
            : early
              ? "Về sớm"
              : actual
                ? "Đủ mốc"
                : arrive
                  ? "Đã vào"
                  : !scheduled
                    ? "Ngày nghỉ"
                    : d > today
                      ? "Theo lịch"
                      : "Chưa chấm";
  const tags: HrTag = {
    org: p.org,
    shift: shift.id,
    request_type: forms[0]?.kind,
    sla_status: items.some((v) => v.issues.includes("Ngoài bán kính GPS"))
      ? "NGOAI_GPS"
      : pending
        ? "CHO_DUYET"
        : !db.periods[period(d)]?.locked
          ? "CHUA_KHOA_CONG"
          : undefined,
  };
  return {
    d,
    p,
    shift,
    scheduled,
    items,
    forms,
    arrive,
    depart,
    leave,
    minutes,
    late,
    early,
    credit,
    ot,
    pending,
    missing,
    status,
    tags,
    fix,
  };
}
export type Day = ReturnType<typeof workday>;
export function summary(p: Employee, rows: Day[]): Summary {
  const data: Summary = {
    id: p.id,
    name: p.name,
    org: p.org,
    scheduled: 0,
    credit: 0,
    leave: 0,
    late: 0,
    absent: 0,
    pending: 0,
    minutes: 0,
    ot: [0, 0, 0],
  };
  for (const r of rows) {
    data.scheduled += r.scheduled;
    data.credit += r.credit;
    data.leave += r.leave;
    data.minutes += r.minutes;
    data.late += Number(!!(r.late || r.early));
    data.pending += Number(r.pending || r.missing);
    if (r.missing) data.absent += r.scheduled - r.leave;
    r.ot.forEach((n, i) => (data.ot[i] += n));
  }
  data.credit = Math.round(data.credit * 10000) / 10000;
  return data;
}
export function totals(db: Book, month: string, today: string) {
  const days = range(month + "-01", endMonth(month));
  return db.employees
    .filter((p) => p.active && p.joined <= endMonth(month))
    .map((p) =>
      summary(
        p,
        days.map((d) => workday(db, p, d, today)),
      ),
    );
}

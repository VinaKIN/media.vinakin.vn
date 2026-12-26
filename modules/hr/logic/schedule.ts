import { punchWindow, shiftAt } from "./shift-plans";
import type { Roster, Book, Employee, Form, Punch, Shift } from "../types";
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

export function reviewState(db: Book, v: Punch) {
  const item = db.reviews.find((r) => r.id === v.id);
  return item ? (item.accept ? "Đã duyệt" : "Từ chối") : v.issues.length ? "Chờ duyệt" : "Hợp lệ";
}

// A shift and its punches are keyed by the date the shift starts, even after midnight.
export function rosterShift(r: Roster, p: Employee, d: string) {
  if (
    r.from > d ||
    r.to < d ||
    (r.stop && d >= r.stop) ||
    r.except?.includes(p.id) ||
    r.skipped?.includes(p.id + "/" + d) ||
    !(r.employees.includes(p.id) || r.units.includes(p.unit ?? p.org)) ||
    !r.weekdays.includes(weekDay(d))
  )
    return;
  const days = (Date.parse(d) - Date.parse(r.from)) / 86400000,
    interval = r.interval ?? r.everyWeeks ?? 1;
  if (r.cycle === "rotate" && r.rotation?.length)
    return r.rotation[Math.floor(days / interval) % r.rotation.length];
  const months = (+d.slice(0, 4) - +r.from.slice(0, 4)) * 12 + (+d.slice(5, 7) - +r.from.slice(5, 7));
  const count = r.cycle === "month" ? months : r.cycle === "day" ? days : Math.floor(days / 7);
  if (count % interval === 0) return r.shift;
}
export function schedule(db: Book, p: Employee, d: string) {
  const key = p.id + "/" + d;
  const saved = db.periods[period(d)];
  const day = saved?.locked && saved.days?.[key];
  if (day) return { employee: p.id, day: d, shift: day.shift, source: day.source, locked: true };
  const resolve = (id: string) => {
    const shift = shiftAt(db, id, d);
    if (!shift) throw Error("Không tìm thấy ca đã phân công.");
    return shift;
  };
  const lock = db.scheduleLocks?.find((x) => x.employee === p.id && x.day === d);
  const base = { employee: p.id, day: d, locked: !!saved?.locked || !!lock };
  if (lock) return { ...base, shift: resolve(lock.shift), source: lock.source };
  const request = (kind: Form["kind"]) =>
    db.forms.find(
      (f) => f.employee === p.id && f.kind === kind && f.status === "Đã duyệt" && f.from <= d && d <= f.to,
    );
  const peer = db.forms.find(
    (f) =>
      f.kind === "DOI_CA" &&
      f.peer === p.id &&
      f.from === d &&
      f.status === "Đã duyệt" &&
      f.exchange?.acceptedAt,
  );
  if (peer?.exchange) return { ...base, shift: resolve(peer.exchange.own), source: "exchange" as const };
  const exchange = request("DOI_CA");
  if (exchange) return { ...base, shift: resolve(exchange.shift), source: "exchange" as const };
  if (db.assign[key]) return { ...base, shift: resolve(db.assign[key]), source: "manual" as const };
  const registration = request("DANG_KY");
  if (registration) return { ...base, shift: resolve(registration.shift), source: "registration" as const };
  for (const r of db.rosters ?? []) {
    const id = rosterShift(r, p, d);
    if (!id) continue;
    const shift = resolve(id);
    if (r.skipRest && weekly(db, p, d, shift) === "off") continue;
    if (r.skipHoliday && confirmedHoliday(db, p, d, shift)) continue;
    return { ...base, shift, source: "roster" as const };
  }
  return { ...base, shift: resolve(p.shift), source: "default" as const };
}
export const chosen = (db: Book, p: Employee, d: string) => schedule(db, p, d).shift;
export const employed = (p: Employee, d: string) => p.joined <= d && (p.left ? d < p.left : p.active);

import { rulesOn } from "./rules";
export { rulesOn };
// Week A starts on the Monday of the anchor week, including dates before that week.
function weekly(db: Book, p: Employee, d: string, s: Shift, r = rulesOn(db, p, d).leave) {
  const w = r?.weeks.find((x) => x.title === p.title) ?? r?.weeks.find((x) => !x.title);
  if (!w)
    return weekDay(d) === 0 || (weekDay(d) === 6 && s.saturday === "off")
      ? "off"
      : weekDay(d) === 6 && (s.saturday ?? "short") === "short"
        ? "pm"
        : "work";
  const monday = (day: string) => Date.parse(day) - ((weekDay(day) + 6) % 7) * 86400000;
  const second = w.alternate && (monday(d) - monday(w.anchor)) % 1209600000 !== 0;
  return (second ? w.second : w.first)[weekDay(d)];
}
function confirmedHoliday(db: Book, p: Employee, d: string, s: Shift) {
  const { leave, policy } = rulesOn(db, p, d);
  const override = db.holidayCalendar
    ?.filter((h) => h.day === d && h.from <= d)
    .sort((a, b) => b.from.localeCompare(a.from) || b.version - a.version)[0];
  return (
    override?.active ??
    (leave
      ? leave.holidays.some(
          (h) =>
            h.confirmed &&
            (!h.title || h.title === p.title) &&
            ((h.from <= d && d <= h.to) ||
              (h.substitute === d && range(h.from, h.to).some((x) => weekly(db, p, x, s) !== "work"))),
        )
      : policy.holidays.includes(d))
  );
}
export function scheduleOn(db: Book, p: Employee, d: string) {
  const info = schedule(db, p, d);
  const { policy, calculation, version, options, overtime, leave, punctuality } = rulesOn(db, p, d);
  const holiday = db.holidayCalendar
    ?.filter((h) => h.day === d && h.from <= d)
    .sort((a, b) => b.from.localeCompare(a.from) || b.version - a.version)[0];
  const confirmed = leave
    ? leave.holidays.some(
        (h) =>
          h.confirmed &&
          (!h.title || h.title === p.title) &&
          ((h.from <= d && d <= h.to) ||
            (h.substitute === d &&
              range(h.from, h.to).some((x) => weekly(db, p, x, chosen(db, p, x)) !== "work"))),
      )
    : policy.holidays.includes(d);
  const part = weekly(db, p, d, info.shift, leave);
  const off = part === "off",
    short = part === "am" || part === "pm",
    afternoon = part === "am";
  const s = info.shift;
  const span = shiftWindow(s, false);
  const middle = clock(Math.floor((span.start + span.end) / 2) % 1440);
  const shift = afternoon
    ? { ...s, start: s.breakEnabled === false ? middle : s.resume, sat: s.end, breakEnabled: false }
    : short && (weekDay(d) !== 6 || s.saturday === "full" || s.saturday === "off")
      ? { ...s, sat: s.breakEnabled === false ? middle : s.lunch }
      : s;
  const dayType =
    (holiday?.active ?? confirmed) ? ("holiday" as const) : off ? ("rest" as const) : ("weekday" as const);
  const scheduled =
    employed(p, d) && dayType === "weekday" ? (info.shift.dayCredit ?? 1) * (short ? 0.5 : 1) : 0;
  const normal = employed(p, d) && !off ? (info.shift.dayCredit ?? 1) * (short ? 0.5 : 1) : 0;
  const standardDay = dayType === "holiday" && !options.excludeHolidays ? normal : scheduled;
  return {
    ...info,
    shift,
    afternoon,
    leaveRule: leave,
    punctuality,
    short,
    dayType,
    scheduled,
    standardDay,
    normal,
    policy,
    calculation,
    version,
    options,
    overtime,
  };
}
export const after = (start: number, time: string) => mins(time) + (mins(time) < start ? 1440 : 0);
export function shiftWindow(s: Shift, short: boolean) {
  const start = mins(s.start);
  const end = after(start, short ? s.sat : s.end);
  const lunch = s.breakEnabled === false ? end : Math.min(end, after(start, s.lunch));
  const resume = s.breakEnabled === false ? end : Math.min(end, after(start, s.resume));
  return { start, end, lunch, resume };
}

export function leavePortion(
  plan: Pick<ReturnType<typeof scheduleOn>, "scheduled" | "short" | "afternoon">,
  half: Form["half"],
) {
  if (half === "Cả ngày") return plan.scheduled;
  if (plan.short) return half === (plan.afternoon ? "Chiều" : "Sáng") ? plan.scheduled : 0;
  return plan.scheduled / 2;
}

export function scheduledDuration(db: Book, p: Employee, from: string, to: string, half: Form["half"]) {
  return range(from, to).reduce((total, d) => total + leavePortion(scheduleOn(db, p, d), half), 0);
}

// After midnight, finish an open shift on its original business date.
export function punchDay(db: Book, p: Employee, today: string, now: string, pending: Punch[]) {
  const previous = dateAt(today, -1);
  const list = [...db.punches, ...pending].filter((v) => v.employee === p.id && v.day === previous);
  if (!list.some((v) => v.kind === "in") || list.some((v) => v.kind === "out")) return today;
  const { shift, short } = scheduleOn(db, p, previous);
  const end = short ? shift.sat : shift.end;
  const out = punchWindow(shift, short, "out");
  const last = out ? (mins(out[1]) - mins(end) + 1440) % 1440 : 0;
  const night = shift.start > end && mins(now) <= Math.min(mins(shift.start) - 1, mins(end) + last);
  const ot = db.forms.some(
    (f) =>
      f.employee === p.id &&
      f.from === previous &&
      f.kind === "LAM_THEM" &&
      f.status === "Đã duyệt" &&
      f.start > f.end &&
      now <= f.end,
  );
  return night || ot ? previous : today;
}

export function progressOf(plan: ReturnType<typeof scheduleOn>, now: string, nextDay: boolean) {
  const { start, lunch, resume, end } = shiftWindow(plan.shift, plan.short);
  const time = mins(now) + (nextDay ? 1440 : 0);
  const elapsed = Math.min(time, end) - start - Math.max(0, Math.min(time, resume) - lunch);
  const expected = end - start - (resume - lunch);
  return plan.scheduled && expected ? Math.min(100, Math.max(0, Math.round((100 * elapsed) / expected))) : 0;
}

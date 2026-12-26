import { smartAlerts } from "./smart-alerts";
import { canManageDevice, waitingChange } from "./operations";
import { canVerifyPunch } from "./punch-proof";
import { canReviewRecall } from "./request-rules";
import { isLeave, type Book, type Policy, type Reminder } from "../types";
import {
  rulesOn,
  mins,
  shiftWindow,
  canSign,
  lateApproval,
  period,
  reviewState,
  roleOf,
  vietnam,
  visible,
  weekDay,
  workday,
} from "./calendar";

export const sections = {
  attendance: "Quy định chấm công",
  overtime: "Quy định làm thêm",
  leave: "Quy định nghỉ",
  punctuality: "Đi trễ và về sớm",
  requests: "Quy định làm đơn",
  templates: "Biểu mẫu",
  users: "Người dùng",
  roles: "Vai trò",
  connections: "Kết nối",
  system: "Hệ thống",
  reminders: "Nhắc nhở thông minh",
  trash: "Thùng rác",
} as const;
export type Section = keyof typeof sections;
import { policyKeys, type Rule } from "./rules";
export { policyKeys, type Rule };
export const isRule = (section: string): section is Rule => Object.hasOwn(policyKeys, section);
export function changedFields(before: Policy, after: Policy) {
  return (Object.keys(before) as (keyof Policy)[]).filter(
    (k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]),
  );
}
export function impact(db: Book, next: Policy, today: string) {
  const changes = changedFields(db.policy, next);
  const locked = Object.values(db.periods).filter((p) => p.locked).length;
  const keys = new Map<string, Set<string>>();
  const add = (id: string, day: string) => {
    if (db.periods[period(day)]?.locked) return;
    if (!keys.has(id)) keys.set(id, new Set());
    keys.get(id)!.add(day);
  };
  const dates = new Set(
    [...db.policy.holidays, ...next.holidays].filter(
      (d) => db.policy.holidays.includes(d) !== next.holidays.includes(d),
    ),
  );
  const updated = { ...db, policy: next };
  const people = new Map(db.employees.map((p) => [p.id, p]));
  for (const p of db.employees)
    for (const day of dates) if (p.active && p.joined <= day && weekDay(day) !== 0) add(p.id, day);
  const checked = new Set<string>();
  if (changes.includes("tolerance"))
    for (const v of db.punches) {
      const p = people.get(v.employee);
      const key = v.employee + "/" + v.day;
      if (!p || !p.active || db.periods[period(v.day)]?.locked || checked.has(key)) continue;
      checked.add(key);
      const old = workday(db, p, v.day, today),
        current = workday(updated, p, v.day, today);
      if (old.late !== current.late || old.early !== current.early) add(v.employee, v.day);
    }
  const ot = changes.some((k) => ["weekday", "rest", "holiday"].includes(k))
    ? db.forms.filter(
        (f) =>
          f.status === "Đã duyệt" &&
          f.kind === "LAM_THEM" &&
          !db.periods[period(f.from)]?.locked &&
          changes.includes(
            db.policy.holidays.includes(f.from) ? "holiday" : weekDay(f.from) === 0 ? "rest" : "weekday",
          ),
      ).length
    : 0;
  return {
    changes,
    locked,
    people: keys.size,
    days: [...keys.values()].reduce((s, set) => s + set.size, 0),
    ot,
    affected: Array.from(keys, ([employee, dates]) => ({
      employee,
      dates: [...dates].sort(),
    })),
  };
}

export function alertsFor(db: Book, actor: string, at: string) {
  const time = vietnam(at),
    today = time.slice(0, 10),
    now = time.slice(11);
  const staff = visible(db, actor),
    ids = new Set(staff.map((p) => p.id)),
    role = roleOf(actor);
  const enabled = (key: Reminder) => ids.has(actor) && !db.muted?.[actor]?.includes(key);
  const missed = enabled("missing")
    ? staff
        .map((p) => workday(db, p, today, today))
        .filter((r) => r.arrive && !r.depart && now >= (weekDay(today) === 6 ? r.shift.sat : r.shift.end))
    : [];
  const gaps = enabled("handover")
    ? (db.jobs ?? []).filter(
        (j) =>
          j.day === today &&
          ids.has(j.employee) &&
          db.forms.some(
            (f) =>
              f.employee === j.employee &&
              f.status === "Đã duyệt" &&
              f.from <= today &&
              f.to >= today &&
              isLeave(f.kind),
          ),
      )
    : [];
  const waiting = db.forms.filter(
    (f) =>
      ids.has(actor) &&
      ((role === "hr" && (lateApproval(f, at) || (f.status === "Chờ duyệt" && f.flow?.[f.step]?.blocked))) ||
        canSign(f, actor, at, db.cover) ||
        canReviewRecall(f, actor) ||
        (role === "hr" &&
          !!db.system &&
          f.status === "Chờ duyệt" &&
          staff.some(
            (p) =>
              p.id === f.employee &&
              (!db.system?.alertUnits.length || db.system.alertUnits.includes(p.unit ?? p.org)),
          )) ||
        (f.peer === actor && f.exchange && !f.exchange.acceptedAt && f.status === "Chờ duyệt") ||
        (f.employee === actor && f.filedBy && f.status === "Chờ duyệt") ||
        (enabled("activity") && f.employee === actor && f.status !== "Nháp")),
  );
  const evidence = db.punches.filter(
    (v) =>
      v.issues.length &&
      (reviewState(db, v) === "Chờ duyệt" ||
        (v.employee === actor && db.reviews.some((x) => x.id === v.id && vietnam(x.at).startsWith(today)))) &&
      ids.has(v.employee) &&
      (canVerifyPunch(db, actor, v, today) || v.employee === actor),
  );
  const months = Object.keys(db.periods).filter(
    (m) =>
      ids.has(actor) &&
      !db.periods[m].confirmed.includes(actor) &&
      db.periods[m].rows.some((p) => p.id === actor),
  );
  const journal = enabled("journal")
    ? (db.jobs ?? []).filter(
        (j) =>
          j.employee === actor &&
          j.day === today &&
          db.punches.some(
            (p) =>
              p.employee === actor && p.day === today && p.kind === "out" && reviewState(db, p) !== "Từ chối",
          ) &&
          !db.forms.some(
            (f) =>
              f.employee === actor &&
              isLeave(f.kind) &&
              f.status === "Đã duyệt" &&
              f.half === "Cả ngày" &&
              f.from <= today &&
              f.to >= today,
          ) &&
          !db.segments?.some(
            (s) => s.employee === actor && s.project === j.project && s.day === today && s.item === j.item,
          ),
      )
    : [];
  const reminders: string[] = [];
  const person = staff.find((p) => p.id === actor);
  if (person) {
    const { options: opts, punctuality } = rulesOn(db, person, today);
    const r = workday(db, person, today, today);
    if (punctuality.notify && enabled("activity") && (r.late || r.early)) {
      const channel = punctuality.channel === "chat" ? "VINAKIN CHAT · Mô phỏng · " : "";
      reminders.push(
        channel +
          (db.templates?.messages.late ? db.templates.messages.late + " · " : "") +
          [r.late && "Đi trễ " + r.late + " phút", r.early && "Về sớm " + r.early + " phút"]
            .filter(Boolean)
            .join(" · "),
      );
    }
    const { start, end } = shiftWindow(
      r.shift,
      weekDay(today) === 6 && (r.shift.saturday ?? "short") === "short",
    );
    const minute = mins(now),
      via = opts.channel === "chat" ? "VINAKIN CHAT · Mô phỏng · " : "";
    if (opts.remind && enabled("missing") && r.scheduled > r.leave) {
      if (!r.arrive && minute >= start - opts.before && minute < end)
        reminders.push(via + "Nhớ chấm Vào · " + r.shift.start);
      if (r.arrive && !r.depart && minute >= end + opts.after)
        reminders.push(via + "Nhớ chấm Ra · " + r.shift.name);
    }
    if (
      opts.notifyShift &&
      enabled("activity") &&
      ["manual", "registration", "exchange", "roster"].includes(r.source)
    )
      reminders.push("Ca hôm nay · " + r.shift.name + " · " + r.shift.start);
  }
  const smart = smartAlerts(db, actor, at),
    changes = staff.filter((p) => waitingChange(db, p.id) && canManageDevice(db, actor, p, today));
  return {
    smart,
    changes,
    reminders,
    missed,
    gaps,
    waiting,
    evidence,
    months,
    journal,
    count:
      smart.length +
      changes.length +
      reminders.length +
      missed.length +
      gaps.length +
      waiting.length +
      evidence.length +
      months.length +
      journal.length,
  };
}

import { type Book, type Command, type Employee, isLeave } from "../types";
import { grants } from "./access";
import { roleOf, visible } from "./calendar";
import { supervises } from "./punch-proof";
import { dateAt, employed, period, range, scheduleOn, vietnam } from "./schedule";
type Round = NonNullable<Book["leaveRounds"]>[number];
type Change = Extract<Command, { action: "newPlan" | "pickPlan" | "managePlan" }>;
function need(v: unknown, t: string): asserts v {
  if (!v) throw Error(t);
}
export function invitedPlan(r: Round, p: Employee) {
  return (
    p.active &&
    (p.unit ?? p.org) === r.unit &&
    (!r.title || p.title === r.title) &&
    p.joined <= r.year + "-12-31" &&
    (!p.left || p.left > r.year + "-01-01")
  );
}
export function mayReviewPlan(db: Book, actor: string, p: Employee) {
  return (
    grants(db, actor, "Đơn từ", "Duyệt") &&
    supervises(actor, p) &&
    visible(db, actor).some((x) => x.id === p.id)
  );
}
export const plannedCount = (b: Book, r: Round, d: string, skip: string) =>
  new Set(
    b.leaveRounds
      ?.filter((x) => x.unit === r.unit)
      .flatMap((x) => x.rows.filter((v) => v.employee !== skip && v.days.includes(d)).map((v) => v.employee)),
  ).size;
export function changePlan(db: Book, c: Change, actor: string, at: string) {
  const now = vietnam(at),
    today = now.slice(0, 10),
    role = roleOf(actor);
  const r = db.leaveRounds?.find((x) => x.id === c.id);
  const people = visible(db, actor);
  if (c.action === "newPlan") {
    need(
      !r && ["manager", "hr", "director"].includes(role) && grants(db, actor, "Đơn từ", "Thêm"),
      "Không thể mở đợt này.",
    );
    need(
      Number.isInteger(c.capacity) &&
        c.capacity > 0 &&
        c.year >= +today.slice(0, 4) &&
        c.year <= +today.slice(0, 4) + 1 &&
        c.deadline > now &&
        c.deadline.slice(0, 4) <= String(c.year) &&
        /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(c.deadline) &&
        Number.isFinite(Date.parse(c.deadline + "+07:00")),
      "Kiểm tra năm, hạn và số người nghỉ tối đa.",
    );
    const plan: Round = {
      id: c.id,
      unit: c.unit,
      title: c.title.trim(),
      capacity: c.capacity,
      year: c.year,
      deadline: c.deadline,
      at,
      by: actor,
      rows: [],
      state: "open",
    };
    need(
      people.some((p) => invitedPlan(plan, p) && (role === "hr" || mayReviewPlan(db, actor, p))),
      "Không có nhân viên phù hợp.",
    );
    need(
      !db.leaveRounds?.some(
        (x) =>
          x.year === c.year &&
          x.unit === c.unit &&
          x.state === "open" &&
          x.deadline > now &&
          (!plan.title || !x.title || plan.title === x.title),
      ),
      "Đã có đợt đang mở cho nhóm này.",
    );
    (db.leaveRounds ??= []).push(plan);
    return;
  }
  need(r && r.state !== "approved", "Đợt không còn nhận thay đổi.");
  if (c.action === "managePlan" && c.op === "close") {
    need(
      (r.by === actor || role === "hr") && grants(db, actor, "Đơn từ", "Sửa") && r.state === "open",
      "Chỉ người lập hoặc Nhân sự đóng đợt.",
    );
    r.state = "closed";
    return;
  }
  const p = people.find((x) => x.id === c.employee);
  need(p && invitedPlan(r, p), "Người này không thuộc đợt.");
  const owner = p.id === actor,
    manager = mayReviewPlan(db, actor, p),
    prior = r.rows.find((x) => x.employee === p.id);
  need(
    !prior?.approvedBy &&
      (manager || (owner && r.state === "open" && now < r.deadline && grants(db, actor, "Đơn từ", "Sửa"))),
    "Đã duyệt, quá hạn hoặc không có quyền.",
  );
  const days = c.action === "pickPlan" ? [...new Set(c.days)].sort() : prior?.days;
  need(days && days.length, "Chọn ít nhất một ngày nghỉ.");
  for (const day of days) {
    need(
      day >= today &&
        day.startsWith(r.year + "-") &&
        range(day, day)[0] === day &&
        !db.periods[period(day)] &&
        employed(p, day) &&
        scheduleOn(db, p, day).scheduled,
      "Chọn ngày làm việc chưa qua thuộc năm và kỳ mở.",
    );
    need(
      !db.leaveRounds?.some(
        (x) => x !== r && x.rows.some((v) => v.employee === p.id && v.days.includes(day)),
      ),
      "Ngày này đã có kế hoạch.",
    );
    need(plannedCount(db, r, day, p.id) < r.capacity, "Đã đủ số người nghỉ trong ngày " + day);
  }
  if (c.action === "pickPlan") {
    r.rows = r.rows.filter((x) => x.employee !== p.id);
    r.rows.push({ employee: p.id, days, at });
    return;
  }
  need(
    manager && prior && (r.state === "closed" || now >= r.deadline),
    "Đóng đợt rồi chuyển quản lý trực tiếp duyệt.",
  );
  prior.approvedBy = actor;
  prior.at = at;
  r.state = r.rows.every((x) => x.approvedBy) ? "approved" : "closed";
}
export function plannedDays(db: Book, p: Employee, from: string, to: string) {
  const planned = new Set(
    (db.leaveRounds ?? [])
      .flatMap((r) => r.rows.filter((x) => x.approvedBy && x.employee === p.id).flatMap((x) => x.days))
      .filter((d) => d >= from && d <= to),
  );
  const actual = new Set(
    db.forms
      .filter(
        (f) =>
          f.employee === p.id && isLeave(f.kind) && f.status === "Đã duyệt" && f.from <= to && f.to >= from,
      )
      .flatMap((f) =>
        f.leavePlan
          ? f.leavePlan.filter((x) => x.days > 0).map((x) => x.day)
          : range(f.from, f.to).filter((d) => scheduleOn(db, p, d).scheduled),
      )
      .filter((d) => d >= from && d <= to),
  );
  return [...new Set([...planned, ...actual])]
    .sort()
    .map((day) => ({ day, planned: planned.has(day), actual: actual.has(day) }));
}
export function reminderDue(db: Book, p: Employee, d: string, today: string) {
  if (
    d < today ||
    db.forms.some(
      (f) =>
        f.employee === p.id &&
        isLeave(f.kind) &&
        ["Đã duyệt", "Chờ duyệt"].includes(f.status) &&
        f.from <= d &&
        d <= f.to,
    )
  )
    return false;
  let required = 2;
  for (let i = 1; i <= 366; i++) {
    const prev = dateAt(d, -i);
    if (prev < today) return true;
    required -= scheduleOn(db, p, prev).scheduled;
    if (required <= 0) return prev === today;
  }
  return false;
}

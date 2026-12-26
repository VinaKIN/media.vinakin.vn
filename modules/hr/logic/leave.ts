import { isLeave, type Book, type Employee, type Form } from "../types";
import { initialLeave } from "../leave-options";
import { dateAt, leavePortion, range, rulesOn, scheduleOn, shiftWindow, vietnam } from "./schedule";

const defaults = initialLeave();
export function leaveType(db: Book, p: Employee, d: string, kind: string) {
  const rule = rulesOn(db, p, d).leave;
  const t = (rule ?? defaults).types.find((t) => t.code === kind);
  if (!t) return;
  const legacy =
    !rule &&
    db.leaveTypes
      ?.filter((x) => x.kind === kind && x.from <= d)
      .sort((a, b) => b.from.localeCompare(a.from) || b.version - a.version)[0];
  return legacy ? { ...t, pay: legacy.paid * 100, unlimited: true, proof: "no" as const } : t;
}
export function leaveReview(db: Book, p: Employee, f: Form, d = f.from) {
  const t = leaveType(db, p, d, f.kind);
  if (!t) return "";
  const missing = [];
  if (t.pay === null) missing.push("tỷ lệ hưởng");
  if (
    !t.unlimited &&
    !t.max &&
    !t.yearMax &&
    !["NGHI_PHEP", "BU"].includes(t.code) &&
    // Old approved unpaid leave already has a final classification.
    (t.code !== "NGHI_KHONG_LUONG" || !!f.leavePlan || f.status !== "Đã duyệt")
  )
    missing.push("hạn mức");
  if (t.proof === "unset") missing.push("quy định chứng từ");
  if (t.proof === "yes" && !f.proof?.trim() && !f.attachments?.length) missing.push("chứng từ");
  return missing.length ? "Chờ Nhân sự bổ sung " + missing.join(", ") + " trước khi tính công." : "";
}
export function leavePlan(db: Book, p: Employee, f: Pick<Form, "from" | "to" | "half">) {
  return range(f.from, f.to).map((day) => {
    const plan = scheduleOn(db, p, day),
      days = leavePortion(plan, f.half);
    const { start, end, lunch, resume } = shiftWindow(plan.shift, plan.short);
    const full = end - start - (resume - lunch);
    const am = plan.shift.breakEnabled === false ? Math.floor(full / 2) : lunch - start;
    const minutes = !days
      ? 0
      : plan.short || f.half === "Cả ngày"
        ? full
        : f.half === "Sáng"
          ? am
          : full - am;
    return { day, days, minutes };
  });
}
export function durationFor(db: Book, p: Employee, f: Pick<Form, "from" | "to" | "half">, today: string) {
  const convert = rulesOn(db, p, today).requests.convert;
  return leavePlan(db, p, f).map((row) =>
    convert === "eight" ? { ...row, days: row.minutes / 480, scheduledDays: row.days } : row,
  );
}
export function validateRequest(db: Book, p: Employee, f: Form, today: string) {
  f.leavePlan = durationFor(db, p, f, today);
  const original = f.days;
  f.days = f.leavePlan.reduce((sum, x) => sum + x.days, 0);
  if (f.dayOverride !== undefined) {
    if (!rulesOn(db, p, today).requests.rules.find((r) => r.kind === f.kind)?.adjust || f.kind === "BU")
      throw Error("Chưa cho phép sửa số ngày của loại đơn này.");
    if (
      !f.overrideReason?.trim() ||
      !Number.isFinite(f.dayOverride) ||
      f.dayOverride <= 0 ||
      f.dayOverride > Math.max(original, f.days)
    )
      throw Error("Cần lý do và số ngày dương trong phạm vi lịch nghỉ.");
    const ratio = f.dayOverride / f.days;
    f.leavePlan = f.leavePlan.map((row) => ({
      ...row,
      scheduledDays: row.scheduledDays ?? row.days,
      days: row.days * ratio,
    }));
    f.days = f.dayOverride;
  }
  const byYear = new Map<string, number>();
  for (const row of f.leavePlan) {
    if (!row.days) continue;
    const y = row.day.slice(0, 4);
    byYear.set(y, (byYear.get(y) ?? 0) + row.days);
  }
  for (const { day, days } of f.leavePlan) {
    if (!days) continue;
    const t = leaveType(db, p, day, f.kind);
    if (!t?.active) throw Error("Loại nghỉ đang ngừng sử dụng.");
    if (t.title && p.title !== t.title) throw Error("Loại nghỉ không áp dụng cho chức danh này.");
    if (t.min && f.days < t.min) throw Error("Cần nghỉ tối thiểu " + t.min + " ngày.");
    if (t.max && Math.max(original, f.days) > t.max)
      throw Error(t.name + " tối đa " + t.max + " ngày mỗi lần.");
    if (t.proof === "yes" && !f.proof?.trim() && !f.attachments?.length)
      throw Error("Cần bổ sung chứng từ cho " + t.name + ".");
    if (f.annualDebit !== undefined && f.annualDebit !== t.deduct)
      throw Error("Hãy tách đơn theo ngày thay đổi quỹ phép.");
    f.annualDebit = t.deduct;
    if (
      t.deduct &&
      rulesOn(db, p, day).leave?.officialOnly &&
      (!p.official || p.official > day || p.official > today)
    )
      throw Error("Chỉ được sử dụng phép khi đã chính thức.");
    if (t.yearMax) {
      const year = day.slice(0, 4);
      let total = byYear.get(year) ?? 0;
      for (const a of db.forms)
        if (a.employee === p.id && a.kind === f.kind && ["Đã duyệt", "Chờ duyệt"].includes(a.status)) {
          total +=
            a.from.startsWith(year) && a.to.startsWith(year)
              ? a.days
              : (a.leavePlan ?? leavePlan(db, p, a)).reduce(
                  (s, x) => s + (x.day.startsWith(year) ? x.days : 0),
                  0,
                );
        }
      if (total > t.yearMax) throw Error(t.name + " tối đa " + t.yearMax + " ngày trong năm " + year + ".");
    }
  }
}
export function noticeFor(db: Book, p: Employee, f: Pick<Form, "kind" | "from" | "at">) {
  if (!isLeave(f.kind) || !f.from) return;
  const n = leaveType(db, p, f.from, f.kind)?.notice;
  if (!n) return;
  let due = f.from,
    left = n;
  for (let i = 0; left > 0 && i < 732; i++) {
    due = dateAt(due, -1);
    const plan = scheduleOn(db, p, due);
    if (plan.dayType === "weekday") left -= plan.short ? 0.5 : 1;
  }
  if (left > 0) return;
  return { days: n, due, late: vietnam(f.at).slice(0, 10) > due };
}
export function todayOff(db: Book, viewer: Employee, d: string) {
  if (!rulesOn(db, viewer, d).leave?.showToday) return [];
  return db.employees
    .filter(
      (p) =>
        p.active &&
        rulesOn(db, p, d).leave?.showToday &&
        db.forms.some(
          (f) =>
            f.employee === p.id &&
            isLeave(f.kind) &&
            f.status === "Đã duyệt" &&
            f.from <= d &&
            d <= f.to &&
            leavePortion(scheduleOn(db, p, d), f.half) > 0,
        ),
    )
    .map((p) => ({ name: p.name, day: d }));
}
export function holidayWarning(db: Book, staff: Employee[], d: string) {
  const y = +d.slice(0, 4);
  return staff.some((p) => {
    const r = rulesOn(db, p, d);
    const list = r.leave?.holidays.filter((h) => h.year === y && (!h.title || p.title === h.title));
    return list
      ? !list.length || list.some((h) => !h.confirmed)
      : !r.policy.holidays.some((x) => x.startsWith(String(y)));
  })
    ? "Lịch nghỉ lễ năm " + y + " chưa được Nhân sự xác nhận đầy đủ. Công và giờ làm thêm có thể thay đổi."
    : "";
}

import { type Book, type Command, type Employee, type Roster, RosterSchema, isLeave } from "../types";
import { accessFor, grants, usable } from "./access";
import {
  dateAt,
  period,
  roleOf,
  visible,
  vietnam,
  range,
  scheduleOn,
  rosterShift,
  employed,
} from "./calendar";
import { scheduleIssues } from "./regulations";
import { supervises } from "./punch-proof";

type Action = Extract<Command, { action: "roster" | "stopRoster" | "calendar" }>;
type Preview = {
  count: number;
  people: Set<string>;
  warnings: Set<string>;
  skips: Map<string, number>;
  days: Map<string, number>;
};
export function mayPlan(db: Book, actor: string, today: string) {
  return (
    usable(db, actor, today) &&
    roleOf(actor) === "hr" &&
    accessFor(db, actor).scope === "company" &&
    grants(db, actor, "Phân ca", "Sửa")
  );
}
const key = (p: Employee, d: string) => p.id + "/" + d;
export function protectedDay(db: Book, p: Employee, d: string) {
  if (!employed(p, d)) return "Ngoài ngày làm việc";
  if (db.periods[period(d)]) return "Kỳ đang xác nhận hoặc đã chốt";
  if (db.punches.some((v) => v.employee === p.id && v.day === d)) return "Đã có mốc";
  if (db.scheduleLocks?.some((x) => x.employee === p.id && x.day === d)) return "Lịch đã khóa";
  const form = db.forms.find(
    (f) =>
      (p.id === f.employee || (f.peer === p.id && f.exchange)) &&
      ["Chờ duyệt", "Đã duyệt"].includes(f.status) &&
      f.from <= d &&
      d <= f.to &&
      (isLeave(f.kind) || f.kind === "DANG_KY" || f.kind === "DOI_CA"),
  );
  if (form) return "Có đơn nghỉ hoặc đơn ca";
  return "";
}
export function planPreview(db: Book, c: Action, actor: string, at: string) {
  const copy = {
    ...db,
    rosters: db.rosters?.map((r) => ({ ...r })),
    scheduleEvents: [],
    assign: { ...db.assign },
    scheduleLocks: db.scheduleLocks?.slice(),
  };
  return applySchedule(copy, c, actor, at);
}
export function applySchedule(db: Book, c: Action, actor: string, at: string) {
  const today = vietnam(at).slice(0, 10);
  const hr = mayPlan(db, actor, today);
  if (
    !hr &&
    !(
      c.action === "calendar" &&
      ["copy", "remove"].includes(c.op) &&
      roleOf(actor) === "manager" &&
      usable(db, actor, today) &&
      grants(db, actor, "Phân ca", "Sửa")
    )
  )
    throw Error("Không đủ quyền lập hoặc thay đổi lịch.");
  const summary: Preview = {
    count: 0,
    people: new Set(),
    warnings: new Set(),
    skips: new Map(),
    days: new Map(),
  };
  const skip = (why: string) => summary.skips.set(why, (summary.skips.get(why) ?? 0) + 1);
  const affected = new Map<Employee, string[]>();
  function add(p: Employee, d: string) {
    summary.count++;
    summary.people.add(p.id);
    summary.days.set(d, (summary.days.get(d) ?? 0) + 1);
    const list = affected.get(p) ?? [];
    list.push(d);
    affected.set(p, list);
  }
  let op: string,
    reason = "",
    from: string,
    to: string;
  if (c.action === "calendar") {
    ({ op, reason, from, to } = c);
    const days = range(from, to);
    if (
      !days.length ||
      from < today ||
      !reason.trim() ||
      !c.people.length ||
      new Set(c.people).size !== c.people.length
    )
      throw Error("Cần người, khoảng lịch từ hôm nay và lý do.");
    const action = op === "lock" ? "Khóa" : op === "unlock" ? "Mở khóa" : op === "copy" ? "Thêm" : "Sửa";
    if (!grants(db, actor, "Phân ca", action)) throw Error("Thiếu quyền thao tác lịch.");
    const people = visible(db, actor);
    const source = { ...db, assign: { ...db.assign } };
    if (op === "copy" && (!c.source || !range(c.source, c.source).length))
      throw Error("Chọn ngày đầu lịch nguồn.");
    for (const id of c.people) {
      const p = people.find((x) => x.id === id);
      if (!p || (!hr && !supervises(actor, p))) throw Error("Ngoài phạm vi phụ trách.");
      for (const [i, d] of days.entries()) {
        const why = protectedDay(db, p, d),
          k = key(p, d);
        if (op === "unlock") {
          if (why !== "Lịch đã khóa") {
            skip(why || "Chưa khóa");
            continue;
          }
          db.scheduleLocks = db.scheduleLocks?.filter((x) => x.employee !== id || x.day !== d);
        } else {
          if (why) {
            skip(why);
            continue;
          }
          const plan = scheduleOn(db, p, d);
          if (op === "lock") {
            (db.scheduleLocks ??= []).push({
              employee: id,
              day: d,
              shift: plan.shift.id,
              source: plan.source,
            });
          } else if (op === "remove") {
            if (!db.assign[k]) {
              skip("Không có gán tay");
              continue;
            }
            delete db.assign[k];
          } else if (op === "copy") {
            const sourceDay = dateAt(c.source!, i);
            const src = scheduleOn(source, p, sourceDay);
            if (plan.source !== "default" || !src.scheduled) {
              skip("Đã phân hoặc nguồn nghỉ");
              continue;
            }
            db.assign[k] = src.shift.id;
          } else throw Error("Thao tác không hợp lệ.");
        }
        add(p, d);
      }
    }
  } else if (c.action === "roster") {
    if (!grants(db, actor, "Phân ca", "Thêm")) throw Error("Không có quyền tạo bảng.");
    const row: Roster = RosterSchema.parse({ ...c.row, version: 1, skipped: [], stop: undefined });
    op = "roster";
    reason = row.name;
    from = row.from;
    to = row.to;
    const dates = range(from, to === "9999-12-31" ? dateAt(from, 365) : to);
    if (!dates.length || from < today || !row.weekdays.length || !(row.employees.length || row.units.length))
      throw Error("Kiểm tra thời hạn, thứ trong tuần và đối tượng áp dụng.");
    if (db.rosters?.some((r) => r.id === row.id)) throw Error("Trùng mã bảng.");
    if (row.cycle === "rotate" && !row.rotation?.length) throw Error("Chọn thứ tự xoay ca.");
    if (
      [row.shift, ...(row.rotation ?? [])].some(
        (id) => !db.shifts.some((s) => s.id === id && s.active !== false),
      )
    )
      throw Error("Ca không còn hiệu lực.");
    if (
      row.units.some((id) => !db.units?.some((u) => u.id === id)) ||
      row.employees.some((id) => !db.employees.some((e) => e.id === id && e.active))
    )
      throw Error("Kiểm tra đơn vị và nhân viên.");
    const before = { ...db, rosters: [...(db.rosters ?? [])], assign: { ...db.assign } };
    const rows = (db.rosters ??= []);
    if (row.overwrite) rows.unshift(row);
    else rows.push(row);
    for (const p of db.employees.filter((x) => x.active))
      for (const d of dates) {
        const id = rosterShift(row, p, d);
        if (!id) continue;
        const old = scheduleOn(before, p, d);
        const why =
          protectedDay(before, p, d) ||
          (row.skipRest && old.dayType === "rest"
            ? "Nghỉ tuần"
            : row.skipHoliday && old.dayType === "holiday"
              ? "Nghỉ lễ"
              : !row.overwrite && old.source !== "default"
                ? "Đã phân ca"
                : "");
        if (why) {
          if (why !== "Ngoài ngày làm việc") row.skipped!.push(key(p, d));
          skip(why);
          continue;
        }
        if (old.source === "manual" && row.overwrite) delete db.assign[key(p, d)];
        const next = scheduleOn(db, p, d);
        if (next.source === "roster" && next.shift.id === id) add(p, d);
        else skip("Giữ lịch cũ");
      }
    if (to === "9999-12-31") summary.warnings.add("Lịch lặp không có hạn cuối. Xem trước 366 ngày đầu.");
  } else {
    const r = db.rosters?.find((x) => x.id === c.id);
    if (!r || r.stop || !c.reason.trim() || c.from < today || c.from < r.from || c.from > r.to)
      throw Error("Chọn bảng còn hạn, ngày dừng và lý do.");
    from = c.from;
    to = r.to;
    op = "stop";
    reason = c.reason;
    const days = range(from, to === "9999-12-31" ? dateAt(from, 365) : to);
    if (!days.length) throw Error("Kiểm tra ngày dừng.");
    for (const p of db.employees.filter((x) => x.active))
      for (const d of days) {
        const id = rosterShift(r, p, d);
        if (!id) continue;
        const plan = scheduleOn(db, p, d);
        if (plan.source !== "roster" || plan.shift.id !== id) continue;
        const why = protectedDay(db, p, d);
        if (why) throw Error(p.name + " · " + why + ". Chọn ngày dừng sau ngày đã ghi nhận.");
        add(p, d);
      }
    r.stop = from;
  }
  if (!summary.count && c.action !== "stopRoster")
    throw Error("Không có ngày hợp lệ. " + [...summary.skips.keys()].join(" · "));
  for (const [p, days] of affected) for (const w of scheduleIssues(db, p, days)) summary.warnings.add(w);
  (db.scheduleEvents ??= []).push({
    version: 1,
    op,
    by: actor,
    at,
    from,
    to,
    reason: reason.trim(),
    people: [...summary.people],
    count: summary.count,
  });
  return summary;
}

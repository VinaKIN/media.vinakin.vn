import { type Book, type Command, type ArchiveKind } from "../types";
import { dateAt, period, range, vietnam } from "./calendar";
import { scheduleIssues } from "./regulations";
type Entry = NonNullable<Book["archive"]>[number];
export const binKinds: Record<ArchiveKind, string> = {
  roster: "Bảng phân ca",
  shift: "Ca chưa dùng",
  schedule: "Lịch báo cáo",
};
export function daysLeft(at: string, today: string) {
  return Math.max(0, 30 - Math.floor((Date.parse(today) - Date.parse(vietnam(at).slice(0, 10))) / 86400000));
}
export function canArchiveShift(db: Book, id: string) {
  return (
    !db.rounds?.some((r) => r.shifts.includes(id)) &&
    !db.shiftRevisions?.some((r) => r.shift.id === id) &&
    !db.employees.some((p) => p.shift === id) &&
    !Object.values(db.assign).includes(id) &&
    !db.forms.some((f) => f.shift === id) &&
    !db.rosters?.some((r) => r.shift === id || r.rotation?.includes(id)) &&
    !db.scheduleLocks?.some((r) => r.shift === id) &&
    !db.archive?.some(
      (e) =>
        e.record.kind === "roster" && (e.record.item.shift === id || e.record.item.rotation?.includes(id)),
    ) &&
    !Object.values(db.periods).some((m) => Object.values(m.days ?? {}).some((f) => f.shift.id === id))
  );
}
function validateRoster(db: Book, row: NonNullable<Book["rosters"]>[number], today: string) {
  const days = range(row.from, row.to === "9999-12-31" ? dateAt(row.from, 365) : row.to);
  if (!days.length || row.from < today || days.some((d) => db.periods[period(d)]))
    throw Error("Bảng phân ca đã qua ngày hoặc kỳ đang xác nhận, đã khóa.");
  const people = db.employees.filter(
    (p) => row.employees.includes(p.id) || row.units.includes(p.unit ?? p.org),
  );
  if (
    !db.shifts.some((s) => s.id === row.shift) ||
    people.some((p) =>
      days.some(
        (d) =>
          db.scheduleLocks?.some((x) => x.employee === p.id && x.day === d) ||
          db.punches.some((v) => v.employee === p.id && v.day === d) ||
          db.forms.some(
            (f) =>
              p.id === f.employee && ["Chờ duyệt", "Đã duyệt"].includes(f.status) && f.from <= d && d <= f.to,
          ),
      ),
    )
  )
    throw Error("Bảng liên quan mốc, đơn, lịch khóa hoặc thiếu mã ca.");
  return () => {
    for (const p of people) scheduleIssues(db, p, days);
  };
}
export function changeBin(
  db: Book,
  c: Extract<Command, { action: "archive" | "recover" }>,
  actor: string,
  at: string,
  today: string,
) {
  const collection = (db.archive ??= []);
  if (c.action === "archive") {
    const common = { key: "BIN-" + db.rev, at, by: actor };
    const take = <T extends { id: string }>(
      list: T[],
      kind: ArchiveKind,
      save: (item: T) => Entry["record"],
    ) => {
      const position = list.findIndex((x) => x.id === c.id);
      if (position < 0 || kind !== c.kind) throw Error("Không có bản ghi phù hợp.");
      const record = save(list[position]);
      if (record.kind === "shift" && !canArchiveShift(db, record.item.id)) throw Error("Ca đã được sử dụng.");
      const recheck = record.kind === "roster" ? validateRoster(db, record.item, today) : undefined;
      list.splice(position, 1);
      recheck?.();
      collection.unshift({ ...common, position, record });
    };
    if (c.kind === "shift") take(db.shifts, "shift", (item) => ({ kind: "shift", item }));
    else if (c.kind === "schedule") take(db.schedules, "schedule", (item) => ({ kind: "schedule", item }));
    else take(db.rosters ?? [], "roster", (item) => ({ kind: "roster", item }));
    return;
  }
  const found = collection.find((e) => e.key === c.id);
  if (!found || !daysLeft(found.at, today)) throw Error("Không tìm thấy hoặc đã quá 30 ngày khôi phục.");
  const { record, position } = found;
  const put = <T extends { id: string }>(list: T[], item: T) => {
    const id = c.alternate?.trim() || item.id;
    if (list.some((r) => r.id === id)) throw Error("Trùng mã. Giữ bản đang dùng và nhập mã khôi phục khác.");
    list.splice(Math.min(position, list.length), 0, { ...item, id });
  };
  if (record.kind === "shift") put(db.shifts, record.item);
  else if (record.kind === "schedule") put(db.schedules, record.item);
  else {
    const recheck = validateRoster(db, record.item, today);
    put((db.rosters ??= []), record.item);
    recheck();
  }
  db.archive = collection.filter((e) => e.key !== found.key);
}

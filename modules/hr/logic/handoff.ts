import { organs, type Book, type Command, type Summary } from "../types";
import { sheetLabels } from "../template-options";
import { accessFor, grants, usable } from "./access";
import { roleOf, vietnam } from "./calendar";
import { checkMapping } from "./operations";

export const normalizeCode = (code: string) => code.replace(/\s/g, "").toUpperCase();
export const sheetLine = (e: Summary) =>
  [e.id, e.name, organs[e.org], e.scheduled, e.credit, e.leave, e.late, e.absent, e.minutes, ...e.ot].map(
    String,
  );
export const lastLink = (db: Book, id: string) => db.staffLinks?.findLast((x) => x.employee === id);
export const activeLot = (db: Book, month: string) =>
  db.handoffs?.find((x) => x.month === month && !x.revoked);
type Lot = NonNullable<Book["handoffs"]>[number];
export const handoffStatus = (lot: Lot) =>
  lot.revoked ? "Đã thu hồi" : lot.receipt ? "Kế toán đã đối chiếu" : "Đã xuất cho Kế toán";
export const mayLink = (db: Book, id: string, today: string) =>
  usable(db, id, today) &&
  roleOf(id) === "hr" &&
  accessFor(db, id).scope === "company" &&
  grants(db, id, "Hồ sơ", "Sửa");
export const maySend = (db: Book, id: string, today: string) =>
  usable(db, id, today) &&
  roleOf(id) === "hr" &&
  accessFor(db, id).scope === "company" &&
  grants(db, id, "Bảng công", "Xuất");
export const mayReceive = (db: Book, id: string, today: string) =>
  usable(db, id, today) && roleOf(id) === "accountant" && grants(db, id, "Bảng công", "Xem");

function locked(db: Book, month: string) {
  const p = db.periods[month];
  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
    !p?.locked ||
    !p.rows.length ||
    (p.month && p.month !== month) ||
    (p.status && p.status !== "locked") ||
    new Set(p.rows.map((x) => x.id)).size !== p.rows.length ||
    p.rows.some((r) => !p.confirmed.includes(r.id))
  )
    throw Error("Chỉ bàn giao kỳ đã xác nhận đủ và khóa.");
  return p;
}
function prepare(db: Book, month: string, actor: string, at: string): Lot {
  const p = locked(db, month);
  const codes = p.rows.map((r) => {
    const linked = lastLink(db, r.id);
    if (!linked?.code) throw Error("Chưa xác minh mã nhân viên " + r.id + ".");
    return { employee: r.id, code: linked.code };
  });
  if (new Set(codes.map((x) => normalizeCode(x.code))).size !== codes.length)
    throw Error("Trùng mã hồ sơ trong kỳ.");
  return {
    version: 1,
    id: "CC-" + month + "-" + (db.rev + 1),
    month,
    by: actor,
    at,
    locked: p.locked,
    columns: checkMapping(db.payColumns ?? sheetLabels),
    codes,
  };
}
function lines(db: Book, lot: Lot) {
  const p = locked(db, lot.month);
  if (p.locked !== lot.locked || p.rows.length !== lot.codes.length)
    throw Error("Bản chốt không khớp với lô.");
  const index = new Map(lot.codes.map((x) => [x.employee, x.code]));
  const safe = (v: string) => (/^\s*[=+@-]/.test(v) ? "'" + v : v);
  return [
    ["Mã lô", "Mã kỳ", ...lot.columns],
    ...p.rows.map((row) => {
      const code = index.get(row.id);
      if (!code) throw Error("Thiếu mã hồ sơ đã xác minh tại thời điểm xuất.");
      return [lot.id, lot.month, code, ...sheetLine(row).slice(1)].map(safe);
    }),
  ];
}
export function handoffFile(db: Book, month: string, actor: string, today: string) {
  const lot = activeLot(db, month);
  if (!lot || !maySend(db, actor, today)) throw Error("Không có quyền xuất lô này.");
  return lines(db, lot);
}
export function compareHandoff(
  db: Book,
  actor: string,
  today: string,
  month: string,
  id: string,
  rows: string[][],
) {
  const lot = activeLot(db, month);
  if (!mayReceive(db, actor, today) || !lot || lot.id !== id || lot.receipt)
    throw Error("Không có lô chờ Kế toán đối chiếu.");
  const expected = lines(db, lot);
  if (rows.length !== expected.length) throw Error("Số dòng không khớp bản chốt.");
  const row = expected.findIndex(
    (x, i) => x.length !== rows[i]?.length || x.some((s, j) => s !== rows[i][j]),
  );
  if (row !== -1)
    throw Error("Dòng " + (row + 1) + " khác tệp đã xuất. Kiểm tra mã lô, mã kỳ, mã nhân viên và số liệu.");
  return lot;
}

export function applyHandoff(
  db: Book,
  c: Extract<Command, { action: "staffLink" | "handoff" | "receipt" | "revokeHandoff" }>,
  actor: string,
  at: string,
) {
  const today = vietnam(at).slice(0, 10);
  if (c.action === "staffLink") {
    if (
      !mayLink(db, actor, today) ||
      !c.entries.length ||
      new Set(c.entries.map((x) => x.employee)).size !== c.entries.length
    )
      throw Error("Kiểm tra quyền và danh sách nhân viên.");
    for (const e of c.entries) {
      const code = normalizeCode(e.code),
        p = db.employees.find((x) => x.id === e.employee);
      if (!p || !e.checked || !/^([A-Z0-9][A-Z0-9_-]{1,39})$/.test(code))
        throw Error("Cần đối chiếu mã hồ sơ gốc và xác nhận từng dòng.");
      const prior = lastLink(db, p.id);
      if (prior && prior.code !== code && !c.note.trim()) throw Error("Cần lý do đổi mã đã ghép.");
      if (prior?.code === code) continue;
      (db.staffLinks ??= []).push({ version: 1, employee: p.id, code, by: actor, at, note: c.note.trim() });
    }
    const codes = db.employees.map((x) => lastLink(db, x.id)?.code).filter(Boolean);
    if (new Set(codes).size !== codes.length)
      throw Error("Trùng mã hồ sơ gốc. Mỗi người chỉ ghép với một mã.");
    return;
  }
  if (c.action === "receipt") {
    const lot = compareHandoff(db, actor, today, c.month, c.id, c.rows);
    lot.receipt = { by: actor, at };
    return;
  }
  if (!maySend(db, actor, today)) throw Error("Chỉ Nhân sự có quyền xuất toàn công ty được bàn giao.");
  const active = activeLot(db, c.month);
  if (c.action === "handoff") {
    if (active) throw Error("Đã có lô hiệu lực cho kỳ này.");
    const lot = prepare(db, c.month, actor, at);
    lines(db, lot);
    (db.handoffs ??= []).push(lot);
  } else {
    if (!active || active.id !== c.id || active.receipt || !c.reason.trim())
      throw Error("Cần lý do và lô chưa xác nhận nhận tệp.");
    active.revoked = { at, by: actor, reason: c.reason.trim() };
  }
}

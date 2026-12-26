import { BookSchema, type Book, type Employee, type Command } from "../types";
import { grants, usable, accessFor } from "./access";
import { supervises } from "./punch-proof";
import { visible, roleOf } from "./calendar";
import { sheetLabels } from "../template-options";
export function deviceId(db: Book, p: Employee) {
  if (p.device !== "Đã đăng ký") return "";
  return (
    db.deviceHistory?.findLast(
      (x) => x.employee === p.id && (x.action === "replace" || x.action === "approve"),
    )?.next || "VK-APP-" + p.code
  );
}
export function waitingChange(db: Book, employee: string) {
  const last = db.deviceHistory?.findLast((x) => x.employee === employee);
  return last?.action === "request" ? last : undefined;
}
export function canManageDevice(db: Book, id: string, p: Employee, today: string) {
  return (
    usable(db, id, today) &&
    grants(db, id, "Thiết bị", "Duyệt") &&
    supervises(id, p) &&
    visible(db, id).some((x) => x.id === p.id)
  );
}
export function replaceDevice(
  db: Book,
  c: Extract<Command, { action: "changeDevice" }>,
  actor: string,
  at: string,
  today: string,
) {
  const p = db.employees.find((x) => x.id === c.employee && x.active);
  if (
    !p ||
    !usable(db, p.id, today) ||
    !usable(db, actor, today) ||
    p.device !== "Đã đăng ký" ||
    !c.note.trim()
  )
    throw Error("Cần máy đang đăng ký và lý do.");
  const previous = deviceId(db, p),
    pending = waitingChange(db, p.id);
  if (c.op === "request") {
    if (pending || actor !== p.id || !grants(db, actor, "Thiết bị", "Thêm"))
      throw Error("Chỉ gửi một yêu cầu đổi máy cho chính mình.");
  } else if (!pending || pending.previous !== previous || !canManageDevice(db, actor, p, today))
    throw Error("Yêu cầu không còn hiệu lực hoặc bạn không phụ trách nhân viên này.");
  const next = pending?.next ?? "VK-APP-" + p.code + "-" + (db.rev + 1);
  (db.deviceHistory ??= []).push({
    employee: p.id,
    by: actor,
    at,
    previous,
    next,
    action: c.op,
    note: c.note.trim(),
  });
}
export function mayBackup(db: Book, actor: string, today: string) {
  return (
    usable(db, actor, today) &&
    roleOf(actor) === "hr" &&
    grants(db, actor, "Quy định", "Thiết lập") &&
    accessFor(db, actor).scope === "company"
  );
}
export function loadTrial(db: Book, actor: string, today: string, input: string) {
  if (!mayBackup(db, actor, today)) throw Error("Chỉ Nhân sự được nạp bản thử.");
  const candidate = JSON.parse(input);
  if (candidate?.type !== "vinakin-hr-sample" || candidate?.version !== 1 || candidate?.data?.version !== 2)
    throw Error("Sai phiên bản sao lưu.");
  const sample = BookSchema.parse(candidate.data);
  if (
    !sample.ledger ||
    !sample.leaveYear ||
    !sample.employees.length ||
    sample.employees.some((p) => !sample.shifts.some((s) => s.id === p.shift)) ||
    new Set(sample.employees.map((e) => e.id)).size !== sample.employees.length
  )
    throw Error("Hồ sơ hoặc sổ phép không hợp lệ.");
  return sample;
}
export function checkMapping(keys: string[]) {
  const normalized = keys.map((k) => k.trim().toLocaleLowerCase("vi"));
  if (
    normalized.length !== sheetLabels.length ||
    new Set(normalized).size !== sheetLabels.length ||
    normalized.some((k) => !k || ["mã lô", "mã kỳ"].includes(k) || k.length > 90 || /^[=+@-]/.test(k))
  )
    throw Error("Tên cột phải đầy đủ, khác nhau và không bắt đầu bằng ký tự công thức.");
  return keys.map((k) => k.trim());
}

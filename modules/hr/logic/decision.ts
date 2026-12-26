import { isLeave, type Book, type Form } from "../types";
import { canSign, lateApproval, vietnam } from "./calendar";
import { noticeFor, leaveReview } from "./leave";
import { period, range } from "./schedule";

export function decisionFlags(db: Book, f: Form, at: string) {
  const p = db.employees.find((e) => e.id === f.employee);
  if (!p || !p.active) return ["Kiểm tra hồ sơ"];
  const flags = [...(f.warnings ?? []), ...(f.otWarnings ?? [])];
  if (f.from < vietnam(at).slice(0, 10)) flags.push("Đã qua ngày bắt đầu");
  if (lateApproval(f, at)) flags.push("Quá hạn duyệt");
  if (f.filedBy) flags.push("Lập hộ");
  if (f.exchange) flags.push("Đổi ca hai người");
  if (f.recall?.state === "pending") flags.push("Đề nghị thu hồi");
  if (f.dayOverride !== undefined) flags.push("Số ngày điều chỉnh");
  if (range(f.from, f.to).some((d) => db.periods[period(d)])) flags.push("Kỳ đã gửi xác nhận hoặc chốt");
  if (f.kind === "CAP_NHAT_CONG") flags.push("Cần đối chiếu mốc");
  if (isLeave(f.kind)) {
    const review = leaveReview(db, p, f);
    if (review) flags.push(review);
    if (noticeFor(db, p, f)?.late) flags.push("Nộp muộn");
    if (db.punches.some((v) => v.employee === p.id && v.day >= f.from && v.day <= f.to))
      flags.push("Có mốc trong ngày nghỉ");
    if (db.jobs?.some((x) => x.employee === p.id && x.day >= f.from && x.day <= f.to))
      flags.push("Cần kiểm tra bàn giao");
    if (
      db.forms.some(
        (x) =>
          x.id !== f.id &&
          x.employee !== p.id &&
          isLeave(x.kind) &&
          x.status === "Đã duyệt" &&
          x.from <= f.to &&
          x.to >= f.from &&
          db.employees.some((e) => e.id === x.employee && (e.unit ?? e.org) === (p.unit ?? p.org)),
      )
    )
      flags.push("Có người cùng đơn vị nghỉ");
  }
  return [...new Set(flags)];
}
export function bulkEligible(db: Book, f: Form, actor: string, at: string) {
  return canSign(f, actor, at, db.cover) && !decisionFlags(db, f, at).length;
}

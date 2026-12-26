import type { Book, Employee, Punch } from "../types";
import { endMonth, monthAt, period, visible, names, roleOf } from "./calendar";
import { grants, usable } from "./access";

export function supervises(actor: string, owner: Employee) {
  if (owner.id === actor || owner.id === names.director) return false;
  const reviewer = owner.manager || (owner.id === names.manager ? names.director : names.manager);
  return actor === reviewer && ["manager", "director"].includes(roleOf(actor));
}
export function canVerifyPunch(db: Book, actor: string, v: Punch, today: string) {
  const p = visible(db, actor).find((p) => p.id === v.employee);
  return !!p && usable(db, actor, today) && grants(db, actor, "Mốc công", "Duyệt") && supervises(actor, p);
}
export function maySeeProof(db: Book, actor: string, v: Punch, today: string) {
  if (!usable(db, actor, today) || !grants(db, actor, "Mốc công", "Xem")) return false;
  if (actor === v.employee) return true;
  return (
    canVerifyPunch(db, actor, v, today) ||
    (roleOf(actor) === "hr" && visible(db, actor).some((p) => p.id === v.employee))
  );
}
export function proofUntil(v: Punch) {
  const m = monthAt(period(v.day), 12);
  return m + "-" + (v.day.slice(-2) > endMonth(m).slice(-2) ? endMonth(m).slice(-2) : v.day.slice(-2));
}
export function receiptFor(db: Book, actor: string, id: string, today: string) {
  const v = db.punches.find((v) => v.id === id);
  if (!v || !maySeeProof(db, actor, v, today)) throw Error("Không có quyền xem phiếu chấm công.");
  if (
    roleOf(actor) === "hr" &&
    actor !== v.employee &&
    !db.log.some(
      (l) =>
        l.action === "viewProof" &&
        l.actor_id === actor &&
        l.entity_id === id &&
        l.created_at &&
        new Date(Date.parse(l.created_at) + 7 * 3600000).toISOString().slice(0, 10) === today,
    )
  )
    throw Error("Cần ghi nhật ký đối soát trước khi mở phiếu.");
  return v;
}

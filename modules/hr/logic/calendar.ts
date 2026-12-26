import type { Book, Employee, Form, Role } from "../types";
import { accessScope, usable, grants } from "./access";
import { vietnam } from "./schedule";

export * from "./schedule";
export * from "./workday";
export { available, leaveBalance } from "./ledger";

export const names = {
  employee: "VNK01",
  manager: "VNK02",
  hr: "VNK03",
  accountant: "VNK04",
  director: "VNK05",
};
export const roleOf = (id: string): Role =>
  (Object.keys(names) as Role[]).find((k) => names[k] === id) ?? "employee";
export const direct = (p: Employee, viewer: string) =>
  p.id !== viewer &&
  ((roleOf(viewer) === "manager" && p.id !== names.director && (!p.manager || p.manager === viewer)) ||
    (roleOf(viewer) === "director" && p.id !== names.director));
export function visible(db: Book, viewer: string) {
  const r = roleOf(viewer),
    own = db.employees.find((e) => e.id === viewer && e.active);
  if (!own || !usable(db, viewer)) return [];
  const scope = accessScope(db, viewer, r);
  return db.employees.filter(
    (e) =>
      e.active &&
      (e.id === viewer ||
        (grants(db, viewer, "Hồ sơ", "Xem") &&
          scope !== "self" &&
          (scope === "company" ||
            (scope === "unit" && (e.unit ?? e.org) === (own.unit ?? own.org)) ||
            (scope === "team" &&
              (e.manager === viewer ||
                (r === "manager" && direct(e, viewer)) ||
                db.teams?.some((t) => t.members.includes(viewer) && t.members.includes(e.id))))))),
  );
}
export const lateApproval = (f: Form, at: string) =>
  f.status === "Chờ duyệt" &&
  (!f.exchange || !!f.exchange.acceptedAt) &&
  Date.parse(at) - Date.parse(f.stageAt) >= (f.flow?.[f.step]?.hours ?? 24) * 3600000;
export function waitingFor(f: Form, at: string, cover?: Book["cover"]) {
  const current = f.steps[f.step];
  if (f.exchange && !f.exchange.acceptedAt) return;
  if (f.status !== "Chờ duyệt" || (f.kind === "DANG_KY" && Date.parse(f.stageAt) > Date.parse(at))) return;
  const d = vietnam(at).slice(0, 10);
  if (f.flow?.[f.step]?.blocked) return "hr";
  if (f.exchange?.managers.includes(f.flow?.[f.step]?.person ?? "")) return current;
  if (
    cover &&
    (!cover.kinds?.length || cover.kinds.includes(f.kind)) &&
    current === "manager" &&
    cover.from <= d &&
    d <= cover.to &&
    !f.steps.includes("director") &&
    f.employee !== names.director
  )
    return "director";
  if (
    lateApproval(f, at) &&
    f.flow?.[f.step]?.escalate !== false &&
    current !== "director" &&
    f.employee !== names.director &&
    !f.steps.includes("director")
  )
    return "director";
  return current;
}
export function canSign(f: Form, who: string, at: string, cover?: Book["cover"]) {
  if (who === f.peer || who === f.employee || who === f.filedBy || f.flow?.[f.step]?.blocked) return false;
  const role = waitingFor(f, at, cover);
  if (!role || role === "employee" || roleOf(who) !== role) return false;
  const step = f.flow?.[f.step];
  return step && role === step.role ? step.person === who : role === roleOf(who);
}

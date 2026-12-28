import {
  type Changes,
  type DB,
  type Role,
  type Row,
  live,
} from "../../../lib/crm/sales-model";
import { execute, nextCode, scope } from "../../../lib/crm/sales-store";
import { meOf } from "../../../lib/group/chat-people";
import { noContact } from "../../../lib/crm/web-view";

const marker = "Tiếp nhận từ Marketing";
export function pendingLead(r: Row) {
  return (
    r.kind === "lead" &&
    r.active &&
    r.status === "Mới" &&
    !r.web?.responded &&
    !r.erase &&
    !noContact(r)
  );
}
// A new assignment requires its own receipt even when a former owner returns.
export function assignmentVersion(r: Row, changes: Changes) {
  const n = changes.log.filter(
    (e) =>
      e.id === r.id &&
      (e.action === "assign" ||
        e.action === "handoff" ||
        e.action === "transfer" ||
        e.action === "reassign"),
  ).length;
  return [r.date, r.rep, n].join("/");
}
export function received(db: DB, r: Row, version: string) {
  return Object.values(db).some(
    (item) =>
      item.kind === "note" &&
      item.active &&
      !item.deleted &&
      item.target === r.id &&
      item.creator === "sale" &&
      item.rep === r.rep &&
      item.docType === marker &&
      item.docVersion === version,
  );
}
export function receiveLead(
  base: DB,
  delta: Changes,
  role: Role,
  id: string,
  version: string,
  now: string,
) {
  const all = { ...base, ...delta.rows };
  const db = scope(live(all), role),
    r = db[id];
  if (
    role !== "sale" ||
    !r ||
    !pendingLead(r) ||
    meOf(role).name !== r.rep ||
    assignmentVersion(r, delta) !== version
  )
    throw Error(
      "Chưa thể nhận. Hãy kiểm tra người phụ trách và trạng thái hồ sơ.",
    );
  if (received(db, r, version)) return delta;
  return execute(
    base,
    delta,
    role,
    {
      id: nextCode(all, "note"),
      action: "save",
      data: {
        kind: "note",
        target: r.id,
        docType: marker,
        docVersion: version,
        note: r.rep + " đã nhận phụ trách. Chưa ghi nhận phản hồi khách.",
      },
    },
    now,
  );
}

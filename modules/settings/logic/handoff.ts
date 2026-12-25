// Everything one person still holds, and the commands that give it to another.
import {
  type DB,
  type Row,
  isOpenTask,
  list,
} from "../../../lib/crm/sales-model";
import { type Command } from "../../../lib/crm/sales-store";
import { debt, sum } from "../../../lib/crm/sales-calc";

const closedLead = ["Đã chuyển", "Không phù hợp"];
export function workOf(db: DB, rep: string) {
  const mine = (r: Row) => r.rep === rep && !r.mergedInto,
    clients = list(db, "customer").filter(mine),
    own = new Set(clients.map((c) => c.id)),
    orders = list(db, "order").filter((o) => own.has(o.customer ?? ""));
  return {
    clients,
    leads: list(db, "lead").filter(
      (r) => mine(r) && r.active && !closedLead.includes(r.status),
    ),
    deals: list(db, "deal").filter((r) => mine(r) && r.status === "Đang mở"),
    tasks: list(db, "activity").filter((r) => mine(r) && isOpenTask(r)),
    quotes: list(db, "quote").filter(
      (r) => mine(r) && ["Nháp", "Trả lại"].includes(r.status),
    ),
    drafts: orders.filter((o) => ["Nháp", "Trả lại"].includes(o.status)),
    debt: sum(orders, debt),
  };
}
export function handoffAll(
  db: DB,
  from: string,
  to: string,
  reason: string,
): Command[] {
  const w = workOf(db, from),
    moved = new Set(w.clients.map((c) => c.id));
  return [
    // A customer takes along its contacts, deals, tasks and open papers.
    ...w.clients.map((c): Command => ({
      id: c.id,
      action: "handoff",
      rep: to,
      reason,
      include: ["deals", "activities", "quotes"],
    })),
    ...w.leads.map((r): Command => ({
      id: r.id,
      action: "assign",
      rep: to,
      reason,
    })),
    // Deals and tasks done for a colleague's customer.
    ...w.deals
      .filter((d) => !moved.has(d.customer ?? ""))
      .map((d): Command => ({
        id: d.id,
        action: "handoff",
        rep: to,
        reason,
        include: ["activities", "quotes"],
      })),
    ...w.tasks
      .filter(
        (a) =>
          !moved.has(a.customer ?? "") &&
          !a.target &&
          !w.deals.some((d) => d.id === a.deal),
      )
      .map((a): Command => ({
        id: a.id,
        action: "save",
        data: { kind: "activity", rep: to },
      })),
  ];
}

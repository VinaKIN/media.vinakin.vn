import {
  isOpenTask,
  list,
  type DB,
  type Line,
  type Role,
  type Row,
} from "./sales-model";
import {
  components,
  confirmed,
  debt,
  dues,
  quantity,
  resolveCustomer,
  sum,
  total,
} from "./sales-calc";

import { reps } from "./presentation";

export function historicalOrder(row: Row, role: Role) {
  return (
    role === "sale" &&
    row.kind === "order" &&
    row.rep !== reps[0] &&
    (confirmed(row) || row.status === "Đã hủy")
  );
}

// Use the ordered components captured on the document, including old drafts.
export function stoppedSku(db: DB, lines: Line[] = []) {
  for (const line of lines) {
    if (!db[line.sku]?.active) return line.sku;
    const part = line.parts.find((p) => !db[p.sku]?.active);
    if (part) return part.sku;
  }
}

// Accounting has no role of its own here yet; the director stands in (Q62).
export const accountant: Role = "director";
export const waitingClaims = (r: Row) =>
  (r.claims ?? []).filter((x) => x.state === "Chờ Kế toán");
export const claimed = (r: Row) => sum(waitingClaims(r), (x) => x.amount);

export function activeOrder(db: DB, quote: Row) {
  return list(db, "order").find(
    (o) =>
      o.status !== "Đã hủy" &&
      o.quote &&
      (o.quote === quote.id ||
        (!!quote.series && db[o.quote]?.series === quote.series)),
  );
}

export function openOrder(row: Row) {
  return row.kind === "order" && !["Đã hủy", "Đã giao"].includes(row.status);
}

export function pendingProductOrders(db: DB, id: string) {
  return list(db, "order").filter(
    (o) =>
      openOrder(o) &&
      o.lines?.some(
        (l) =>
          l.delivered < quantity(l) &&
          (l.sku === id || components(l).some((p) => p.sku === id)),
      ),
  );
}

export function customerWork(db: DB, id: string) {
  const rows = Object.values(db).filter(
    (x) => x.customer && resolveCustomer(db, x.customer) === id,
  );
  const orders = rows.filter((x) => x.kind === "order");
  const contacts = rows.filter((x) => x.kind === "contact");
  const deals = rows.filter((x) => x.kind === "deal" && x.status === "Đang mở");
  const tasks = rows.filter((x) => x.kind === "activity" && isOpenTask(x));
  const quotes = rows.filter(
    (x) => x.kind === "quote" && x.status !== "Từ chối" && !activeOrder(db, x),
  );
  const drafts = orders.filter((x) => !confirmed(x) && x.status !== "Đã hủy");
  return {
    contacts,
    deals,
    tasks,
    quotes,
    drafts,
    pending: orders.filter(openOrder),
    debt: sum(orders, debt),
  };
}

export function exposure(db: DB, id: string, amount: number, today: string) {
  const history = list(db, "order").filter(
    (x) => resolveCustomer(db, x.customer!) === id && confirmed(x),
  );
  const current = sum(history, debt),
    projected = current + amount,
    limit = db[id]?.credit;
  const overdue = sum(
    history.flatMap(dues).filter((p) => p.date < today),
    (p) => p.amount,
  );
  return {
    current,
    projected,
    limit,
    overdue,
    required: overdue > 0 || (limit !== undefined && projected > limit),
  };
}
export const creditReviewer = (r: Row) =>
  r.creator === "manager" ? "director" : "manager";
export function creditStatus(db: DB, r: Row, today: string) {
  const snapshot = exposure(db, r.customer!, total(r), today);
  const a = r.creditApproval;
  const approved =
    !!a &&
    a.by === creditReviewer(r) &&
    a.by !== r.creator &&
    a.current >= snapshot.current &&
    a.overdue >= snapshot.overdue &&
    a.limit === snapshot.limit &&
    a.projected - a.current === total(r);
  return { ...snapshot, approved, pending: snapshot.required && !approved };
}

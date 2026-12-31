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
  days,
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

export const accountant = "finance";
export const canSell = (role: Role) => role === "sale" || role === "manager";
export const cancelPending = (r: Row) => r.cancelRequest?.state === "Chờ duyệt";
export const cancelTurn = (r: Row, role: Role) =>
  cancelPending(r) &&
  role === (r.cancelRequest?.by === "manager" ? "director" : "manager");

const proofKey = (s: string) => s.normalize("NFKC").replace(/\s+/g, "").toUpperCase();

// Pending amounts reserve part of one voucher. Settled claims are represented
// by their payment, except in old saves where payments had no reference.
export function receiptTotal(
  db: DB, order: Row, proof: string, amount: number, declared?: number, except?: number,
) {
  const key = proofKey(proof);
  let total = declared, allocated = 0;
  const reject = () => {
    throw Error("Chứng từ trùng hoặc vượt tổng tiền. Kiểm tra mã, khách hàng và số đã phân bổ.");
  };
  if (!key || !Number.isSafeInteger(amount) || amount <= 0) reject();
  for (const other of Object.values(db)) {
    if (other.kind !== "order") continue;
    function reserve(part: { amount: number; proofTotal?: number }) {
      if (other.id === order.id || !order.customer || !other.customer ||
        resolveCustomer(db, other.customer) !== resolveCustomer(db, order.customer)) reject();
      const cap = part.proofTotal ?? part.amount;
      if (total !== undefined && total !== cap) reject();
      total = cap;
      allocated += part.amount;
    }
    const payments = other.payments?.filter(p => p.proof && proofKey(p.proof) === key) ?? [];
    for (const payment of payments) {
      if (payment.void) reject();
      reserve(payment);
    }
    other.claims?.forEach((claim, i) => {
      if ((other.id === order.id && i === except) || claim.state === "Trả lại" ||
          proofKey(claim.proof) !== key) return;
      if (claim.state === "Chờ Kế toán" || !payments.length) reserve(claim);
    });
  }
  total ??= amount;
  if (!Number.isSafeInteger(total) || amount > total - allocated) reject();
  return total;
}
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

export function exposure(
  db: DB,
  id: string,
  amount: number,
  today: string,
  self?: string,
) {
  const history = list(db, "order").filter(
    (x) => resolveCustomer(db, x.customer!) === id && confirmed(x),
  );
  // An order already confirmed is in the history; do not count it twice.
  const current = sum(
      history.filter((x) => x.id !== self),
      debt,
    ),
    projected = current + amount,
    limit = db[id]?.credit;
  const late = history.flatMap(dues).filter((p) => p.date < today),
    overdue = sum(late, (p) => p.amount),
    oldest = Math.max(0, ...late.map((p) => days(p.date, today)));
  // Without thresholds only the director may decide.
  const { over = null, late: patience = null } = db.settings?.creditTier ?? {};
  const beyond =
    over === null ||
    patience === null ||
    oldest > patience ||
    (limit !== undefined && projected * 100 > limit * (100 + over));
  return {
    current,
    projected,
    limit,
    missingLimit: limit === undefined && amount > 0,
    overdue,
    oldest,
    level: (beyond ? "director" : "manager") as "director" | "manager",
    required: overdue > 0 || (limit !== undefined && projected > limit),
  };
}
const creditOf = (db: DB, r: Row, today: string) =>
  exposure(
    db,
    resolveCustomer(db, r.customer!),
    confirmed(r) ? debt(r) : total(r),
    today,
    r.id,
  );
// The writer never decides on their own order, so a manager's goes up a level.
export const creditReviewer = (db: DB, r: Row, today: string) =>
  r.creator === "manager" ? "director" : creditOf(db, r, today).level;
export function creditStatus(db: DB, r: Row, today: string) {
  const snapshot = creditOf(db, r, today);
  const a = r.creditApproval;
  const approved =
    !!a &&
    (a.by === "director" || a.by === creditReviewer(db, r, today)) &&
    a.by !== r.creator &&
    a.current >= snapshot.current &&
    a.overdue >= snapshot.overdue &&
    a.limit === snapshot.limit &&
    (a.orderTotal ?? a.projected - a.current) === total(r) &&
    (!confirmed(r) || debt(r) <= a.projected - a.current);
  return { ...snapshot, approved, pending: snapshot.required && !approved };
}

// Orders already on their way were let out before this step existed.
export const released = (r: Row) =>
  r.release?.state === "Đã duyệt xuất" ||
  (!r.release && ["Đang giao", "Giao một phần", "Đã giao"].includes(r.status));
export const askingRelease = (r: Row) =>
  confirmed(r) && r.status !== "Đã giao" && r.release?.state === "Chờ duyệt xuất";

export function recheckRelease(db: DB, r: Row, day: string) {
  if (!confirmed(r) || r.status === "Đã giao" || !released(r)) return false;
  const credit = creditStatus(db, r, day);
  return credit.missingLimit || credit.pending;
}

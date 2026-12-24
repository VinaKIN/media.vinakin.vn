// Goods on the way. What is held on a lot is worked out from the confirmed
// orders each time, so a cancelled order or a receipt can never leave a stale hold.
import { list, type DB, type Row } from "./sales-model";
import { confirmed, inventory, sum, vi, num } from "./sales-calc";
import { shortages } from "./after-view";
import {
  affectedOrders,
  freeOnLot,
  lotStates,
  reserve,
  type Lot,
} from "../web/inbound";

export const lotTab = "Hàng đang về";
export const openLot = (r: Row) =>
  r.kind === "lot" && !["Hủy", "Đã nhập đủ"].includes(r.status);
export const lateLot = (r: Row, today: string) =>
  openLot(r) && !!r.eta && r.eta < today;
export const lotLeft = (r: Row) =>
  sum(r.cargo ?? [], (c) => Math.max(0, c.qty - c.received));
export const asLot = (r: Row): Lot => ({
  id: r.id,
  warehouse: r.warehouse!,
  eta: r.eta!,
  status: r.status as Lot["status"],
  lines: r.cargo ?? [],
});
// Everything before the first receipt moves one step at a time.
export function nextLotState(r: Row) {
  const i = lotStates.indexOf(r.status as Lot["status"]);
  return i >= 0 && i < 3 ? lotStates[i + 1] : undefined;
}

export function incoming(db: DB, stock = inventory(db)) {
  const rows = list(db, "lot").filter(openLot),
    lots = rows.map(asLot);
  const { holds, short } = reserve(
    lots,
    [],
    list(db, "order")
      .filter(confirmed)
      .flatMap((o) =>
        shortages(db, o, stock).map((s) => ({
          order: o.id,
          sku: s.sku,
          qty: s.qty,
          warehouse: o.warehouse ?? "",
          // Orders keep the sequence in which they were confirmed.
          at: String(o.reservation ?? 0).padStart(12, "0"),
        })),
      ),
  );
  const free = (lot: Lot, sku: string) => freeOnLot(lot, sku, holds);
  function next(sku: string, warehouse = "") {
    return lots
      .filter((l) => !warehouse || l.warehouse === warehouse)
      .map((l) => ({ id: l.id, eta: l.eta, qty: free(l, sku) }))
      .filter((l) => l.qty > 0)
      .sort((a, b) => a.eta.localeCompare(b.eta));
  }
  return {
    lots,
    holds,
    short,
    next,
    free: (id: string, sku: string) => {
      const lot = lots.find((l) => l.id === id);
      return lot ? free(lot, sku) : 0;
    },
    onLot: (id: string) => holds.filter((h) => h.lot === id),
    affected: (id: string) => affectedOrders(holds, id),
    availableBy: (sku: string, day: string, warehouse = "") =>
      stock(sku, warehouse).available +
      sum(
        next(sku, warehouse).filter((l) => l.eta <= day),
        (l) => l.qty,
      ),
  };
}
export type Incoming = ReturnType<typeof incoming>;

// "Có sẵn 3; dự kiến 05/01/2027 thêm 40"
export function supplyText(
  stock: ReturnType<typeof inventory>,
  way: Incoming,
  sku: string,
  warehouse = "",
  today = "",
) {
  const [first] = way.next(sku, warehouse),
    have = "Có sẵn " + num(stock(sku, warehouse).available);
  if (!first) return have;
  return first.eta < today
    ? have + "; lô " + first.id + " trễ hẹn, thêm " + num(first.qty)
    : have + "; dự kiến " + vi(first.eta) + " thêm " + num(first.qty);
}

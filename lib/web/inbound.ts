// Hàng đang về: giữ trước trên lô và nhập kho từng phần. Hàm thuần, không sửa đầu vào.
export const lotStates = [
  "Đã đặt",
  "Đang vận chuyển",
  "Về cảng",
  "Thông quan",
  "Nhập một phần",
  "Đã nhập đủ",
  "Hủy",
] as const;
export type Lot = {
  id: string;
  warehouse: string;
  eta: string;
  status: (typeof lotStates)[number];
  lines: { sku: string; qty: number; received: number }[];
};
export type Hold = { order: string; lot: string; sku: string; qty: number; at: string };
export type Stock = { physical: number; reserved: number };

const open = (lot: Lot) => lot.status !== "Hủy" && lot.status !== "Đã nhập đủ";
const held = (holds: readonly Hold[], lot: string, sku: string) =>
  holds.reduce((n, h) => (h.lot === lot && h.sku === sku ? n + h.qty : n), 0);

export function freeOnLot(lot: Lot, sku: string, holds: readonly Hold[]) {
  if (!open(lot)) return 0;
  const incoming = lot.lines.reduce(
    (n, l) => (l.sku === sku ? n + Math.max(0, l.qty - l.received) : n),
    0,
  );
  return Math.max(0, incoming - held(holds, lot.id, sku));
}

/** "Về trước ngày D" tính cả lô dự kiến đúng ngày D. */
export function availableBy(
  date: string,
  sku: string,
  warehouse: string,
  stock: Stock,
  lots: readonly Lot[],
  holds: readonly Hold[],
) {
  const now = stock.physical - stock.reserved;
  const incoming = lots
    .filter((l) => l.warehouse === warehouse && l.eta <= date)
    .reduce((n, l) => n + freeOnLot(l, sku, holds), 0);
  return { now, incoming, total: now + incoming };
}

/** Giữ theo thứ tự xác nhận đơn, không vượt số còn lại của lô. */
export function reserve(
  lots: readonly Lot[],
  holds: readonly Hold[],
  requests: readonly { order: string; sku: string; warehouse: string; qty: number; at: string }[],
) {
  const out = [...holds];
  const short: { order: string; sku: string; qty: number }[] = [];
  for (const r of [...requests].sort((a, b) => a.at.localeCompare(b.at))) {
    let need = r.qty;
    for (const lot of lots
      .filter((l) => l.warehouse === r.warehouse)
      .sort((a, b) => a.eta.localeCompare(b.eta))) {
      const qty = Math.min(need, freeOnLot(lot, r.sku, out));
      if (qty <= 0) continue;
      out.push({ order: r.order, lot: lot.id, sku: r.sku, qty, at: r.at });
      need -= qty;
    }
    if (need > 0) short.push({ order: r.order, sku: r.sku, qty: need });
  }
  return { holds: out, short };
}

export const releaseOrder = (holds: readonly Hold[], order: string) =>
  holds.filter((h) => h.order !== order);

export function receiveLot(
  lot: Lot,
  sku: string,
  qty: number,
  stock: Stock,
  holds: readonly Hold[],
  overReason = "",
) {
  if (!open(lot) || !(qty > 0)) throw Error("invalid_receipt");
  const line = lot.lines.find((l) => l.sku === sku);
  if (!line) throw Error("invalid_receipt");
  if (qty > line.qty - line.received && !overReason.trim()) throw Error("over_receipt");

  let left = qty;
  let moved = 0;
  const next: Hold[] = [];
  const mine = holds
    .filter((h) => h.lot === lot.id && h.sku === sku)
    .sort((a, b) => a.at.localeCompare(b.at));
  for (const h of mine) {
    const take = Math.min(left, h.qty);
    left -= take;
    moved += take;
    if (h.qty > take) next.push({ ...h, qty: h.qty - take });
  }
  const lines = lot.lines.map((l) => (l === line ? { ...l, received: l.received + qty } : l));
  return {
    lot: {
      ...lot,
      lines,
      status: lines.every((l) => l.received >= l.qty)
        ? ("Đã nhập đủ" as const)
        : ("Nhập một phần" as const),
    },
    stock: { physical: stock.physical + qty, reserved: stock.reserved + moved },
    holds: [...holds.filter((h) => !mine.includes(h)), ...next],
  };
}

/** Đơn bị ảnh hưởng khi đổi ngày về: mọi đơn còn giữ trên lô. */
export const affectedOrders = (holds: readonly Hold[], lot: string) =>
  [...new Set(holds.filter((h) => h.lot === lot).map((h) => h.order))].sort();

// The after-sales reports. Approved returns are read from the orders, the same
// entries the sales figures use.
import { list, type DB, type Row } from "./sales-model";
import { cash, days, num, sum } from "./sales-calc";
import { overdue } from "./after-view";

type Line = { key: string; docs: Row[]; cells: string[] };
const within = (d: string | undefined, from: string, to: string) =>
  !!d && d >= from && d <= to;
const labelOf = (db: DB, r: Row, by: string) =>
  by === "Nhân viên"
    ? r.rep || "Chưa giao"
    : (db[r.customer ?? ""]?.name ?? "Chưa rõ") +
      (r.customer ? " · " + r.customer : "");

export function returnReport(
  db: DB,
  orders: Row[],
  from: string,
  to: string,
  by: string,
) {
  const groups = new Map<
    string,
    { docs: Set<Row>; waiting: number; approved: number; qty: number }
  >();
  const add = (
    key: string,
    doc: Row,
    x: { waiting?: number; approved?: number; qty?: number },
  ) => {
    const g = groups.get(key) ?? {
      docs: new Set<Row>(),
      waiting: 0,
      approved: 0,
      qty: 0,
    };
    g.docs.add(doc);
    g.waiting += x.waiting ?? 0;
    g.approved += x.approved ?? 0;
    g.qty += x.qty ?? 0;
    groups.set(key, g);
  };
  for (const o of orders)
    for (const doc of list(db, "return").filter((r) => r.order === o.id)) {
      const done = o.returns?.find((x) => x.id === doc.id);
      const open = ["Nháp", "Chờ duyệt"].includes(doc.status);
      // Approved returns count on the day they lower the sales figure.
      if (!within(done?.date ?? doc.date, from, to) || (!done && !open))
        continue;
      if (by === "Mã hàng")
        for (const i of doc.items ?? [])
          add(o.lines?.[i.index]?.sku ?? "Chưa rõ", doc, {
            [done ? "approved" : "waiting"]: i.value,
            qty: done ? i.qty : 0,
          });
      else
        add(
          by === "Lý do"
            ? doc.reason || "Chưa ghi lý do"
            : labelOf(db, by === "Nhân viên" ? o : doc, by),
          doc,
          {
            [done ? "approved" : "waiting"]: doc.amount ?? 0,
            qty: done ? sum(doc.items ?? [], (i) => i.qty) : 0,
          },
        );
    }
  return {
    head: ["Số phiếu", "Chưa duyệt", "Đã duyệt gồm VAT", "Số lượng đã duyệt"],
    rows: [...groups].map(([key, g]): Line => ({
      key,
      docs: [...g.docs],
      cells: [
        String(g.docs.size),
        cash(g.waiting),
        cash(g.approved),
        num(g.qty),
      ],
    })),
  };
}

export function serviceReport(
  db: DB,
  own: (r: Row) => boolean,
  from: string,
  to: string,
  today: string,
  by: string,
) {
  const groups = new Map<string, Row[]>();
  for (const r of [...list(db, "warranty"), ...list(db, "care")]) {
    if (!own(r) || !within(r.date, from, to)) continue;
    const key =
      by === "Loại phiếu"
        ? r.kind === "warranty"
          ? "Bảo hành"
          : r.group || "Chăm sóc"
        : labelOf(db, r, by);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return {
    head: [
      "Số phiếu",
      "Đang xử lý",
      "Quá hạn",
      "Hoàn thành",
      "Xử lý trung bình (ngày)",
      "Đánh giá trung bình",
    ],
    rows: [...groups].map(([key, docs]): Line => {
      const done = docs.filter((r) => r.status === "Hoàn thành"),
        timed = done.filter((r) => r.handled),
        scored = done.filter((r) => r.score);
      return {
        key,
        docs,
        cells: [
          String(docs.length),
          String(docs.length - done.length),
          String(docs.filter((r) => overdue(r, today)).length),
          String(done.length),
          timed.length
            ? num(sum(timed, (r) => days(r.date, r.handled!)) / timed.length)
            : "Chưa có",
          scored.length
            ? num(sum(scored, (r) => r.score!) / scored.length) + " / 5"
            : "Chưa có",
        ],
      };
    }),
  };
}

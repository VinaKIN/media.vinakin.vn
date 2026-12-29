// From a lead's first source to recorded sales. An order counts once, for the
// earliest lead it can be traced to.
import { list, type DB, type Row } from "./sales-model";
import {
  cash,
  confirmed,
  localDay,
  num,
  resolveCustomer,
  saleValue,
  sum,
} from "./sales-calc";
import { workingMinutes } from "../web/rules";
import { duration, formNames, hoursOf } from "./web-view";

export const leadReportBy = ["Nguồn", "Biểu mẫu", "Chiến dịch"];
const born = (r: Row) => (r.web ? localDay(r.web.received) : r.date);
const labelOf = (r: Row, by: string) =>
  by === "Biểu mẫu"
    ? r.web
      ? formNames[r.web.form]
      : "Nhập tay"
    : by === "Chiến dịch"
      ? (r.web?.campaign ?? "Không có chiến dịch")
      : r.source || "Chưa rõ";
export function median(values: number[]) {
  const v = [...values].sort((a, b) => a - b),
    mid = v.length >> 1;
  if (!v.length) return undefined;
  return v.length % 2 ? v[mid] : Math.round((v[mid - 1] + v[mid]) / 2);
}
export function firstOrders(db: DB, includeCancelled = false) {
  const leads = list(db, "lead").sort(
      (a, b) =>
        (a.web?.received ?? a.date).localeCompare(b.web?.received ?? b.date) ||
        a.id.localeCompare(b.id),
    ),
    orders = list(db, "order").filter(
      (o) => confirmed(o) || (includeCancelled && o.status === "Đã hủy"),
    ),
    given = new Map<string, Row[]>(),
    taken = new Set<string>();
  // Oldest lead first, over all time, so the period shown cannot move an order.
  for (const r of leads) {
    if (!r.deal && !r.customer) continue;
    // Later merged into another file, the person is still the same.
    const client = resolveCustomer(db, r.customer ?? "");
    // Only a customer opened from this very lead; one known before is not its find.
    const isNew =
      !!r.handled &&
      db[r.customer ?? ""]?.date === r.handled &&
      !orders.some(
        (o) =>
          confirmed(o) &&
          resolveCustomer(db, o.customer ?? "") === client &&
          o.date < born(r),
      );
    const mine = orders.filter(
      (o) =>
        !taken.has(o.id) &&
        ((!!r.deal && o.deal === r.deal) ||
          (isNew &&
            o.date >= r.handled! &&
            resolveCustomer(db, o.customer ?? "") === client)),
    );
    for (const o of mine) taken.add(o.id);
    given.set(r.id, mine);
  }
  return { leads, given };
}
export function leadReport(
  db: DB,
  own: (r: Row) => boolean,
  from: string,
  to: string,
  by = leadReportBy[0],
) {
  const { leads, given } = firstOrders(db);
  const groups = new Map<string, Row[]>();
  for (const r of leads) {
    const day = born(r);
    if (!own(r) || day < from || day > to) continue;
    const key = labelOf(r, by);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const hours = hoursOf(db);
  return {
    head: [
      "Khách",
      "Đủ điều kiện",
      "Cơ hội",
      "Đơn",
      "Doanh số đã ghi",
      "Phản hồi trung vị",
    ],
    rows: [...groups]
      .map(([key, docs]) => {
        const bought = docs.flatMap((r) => given.get(r.id) ?? []),
          answer = median(
            docs.flatMap((r) =>
              r.web?.responded
                ? [
                    workingMinutes(
                      new Date(r.web.received),
                      new Date(r.web.responded),
                      hours,
                    ),
                  ]
                : [],
            ),
          ),
          sales = sum(bought, (o) => saleValue(o));
        return {
          key,
          docs: [...docs, ...bought],
          leads: docs.length,
          orders: bought.length,
          sales,
          cells: [
            num(docs.length),
            num(
              docs.filter((r) =>
                ["Đủ điều kiện", "Đã chuyển"].includes(r.status),
              ).length,
            ),
            num(docs.filter((r) => r.deal).length),
            num(bought.length),
            cash(sales),
            answer === undefined ? "—" : duration(answer),
          ],
        };
      })
      .sort((a, b) => b.leads - a.leads || a.key.localeCompare(b.key, "vi")),
  };
}

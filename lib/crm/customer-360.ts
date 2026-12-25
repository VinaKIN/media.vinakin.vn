// Read-only figures behind the customer list and the customer page.
// Everything is derived from the records the current role can already see.
import { list, type DB, type Kind, type Row } from "./sales-model";
import {
  buyingCycle,
  confirmed,
  days,
  debt,
  deliveries,
  dues,
  netTotal,
  paid,
  plus,
  quantity,
  resolveCustomer,
  saleLines,
  saleValue,
  sum,
  warrantyEnd,
} from "./sales-calc";
import { approvedReturns } from "./sales-after";
import { parseCustomer, searchKey } from "./customer-demo";

export const lackData = "Chưa đủ dữ liệu";
export type Risk = "Thấp" | "Trung bình" | "Cao" | typeof lackData;

// A plain rule, shown next to its result: past one buying cycle is medium, past
// two is high, and nobody is flagged within 30 days of the last purchase.
export function lapseRisk(every: number | undefined, idle: number): Risk {
  if (!every) return lackData;
  if (idle < 30 || idle <= every) return "Thấp";
  return idle > 2 * every ? "Cao" : "Trung bình";
}

// Where today stands against the expected purchase date.
export function dueState(next: string | undefined, today: string) {
  if (!next) return lackData;
  if (next < today) return "Quá kỳ";
  return next <= plus(today, 14) ? "Sắp đến kỳ" : "Chưa đến kỳ";
}

export function customerFigures(row: Row, orders: Row[], today: string) {
  const sold = orders.filter(confirmed),
    dates = [...new Set(sold.map((o) => o.date))].sort(),
    cycle = buyingCycle(dates),
    last = dates.at(-1),
    idle = last ? days(last, today) : 0,
    balance = sum(sold, debt);
  const sales = sum(sold, saleValue);
  return {
    sold,
    dates,
    count: sold.length,
    // Two orders on the same day are one purchase.
    visits: dates.length,
    first: dates[0] as string | undefined,
    last,
    idle,
    every: cycle?.every,
    next: cycle?.next,
    risk: lapseRisk(cycle?.every, idle),
    due: dueState(cycle?.next, today),
    sales,
    ordered: sum(sold, netTotal),
    collected: sum(sold, (o) => paid(o)),
    debt: balance,
    late: sum(
      sold.flatMap(dues).filter((d) => d.date < today),
      (d) => d.amount,
    ),
    overLimit: !!row.credit && balance > row.credit,
    overDays:
      !!row.days &&
      sold.some((o) => debt(o) > 0 && days(o.date, today) > row.days!),
  };
}
export type Figures = ReturnType<typeof customerFigures>;

// One pass over the orders for the whole list. The database object is replaced
// on every change, so it is a safe cache key.
const books = new WeakMap<
  DB,
  { today: string; orders: Map<string, Row[]>; done: Map<string, Figures> }
>();
export function figuresOf(db: DB, row: Row, today: string): Figures {
  let book = books.get(db);
  if (!book || book.today !== today) {
    const orders = new Map<string, Row[]>();
    for (const o of list(db, "order")) {
      const id = resolveCustomer(db, o.customer ?? "");
      orders.set(id, [...(orders.get(id) ?? []), o]);
    }
    book = { today, orders, done: new Map() };
    books.set(db, book);
  }
  const known = book.done.get(row.id);
  if (known) return known;
  const made = customerFigures(row, book.orders.get(row.id) ?? [], today);
  book.done.set(row.id, made);
  return made;
}

// Records of one customer, those of merged duplicates included, newest first.
export function recordsOf(db: DB, row: Row, kind: Kind) {
  return list(db, kind)
    .filter((x) => resolveCustomer(db, x.customer ?? "") === row.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

// Goods bought in a range. Quantity follows the order date and is net of
// approved returns; money follows the recognition date, like every report.
export function goodsOf(db: DB, orders: Row[], from = "", to = "9999") {
  const goods = new Map<string, { sku: string; qty: number; value: number }>();
  const at = (sku: string) => {
    const item = goods.get(sku) ?? { sku, qty: 0, value: 0 };
    goods.set(sku, item);
    return item;
  };
  for (const o of orders.filter(confirmed)) {
    if (o.date >= from && o.date <= to) {
      const back = approvedReturns(db, o.id);
      o.lines?.forEach((l, index) => {
        at(l.sku).qty +=
          quantity(l) -
          sum(
            back.filter((x) => x.index === index),
            (x) => x.qty,
          );
      });
    }
    for (const e of saleLines(o, from, to))
      at(o.lines![e.index].sku).value += e.amount;
  }
  return [...goods.values()]
    .filter((g) => g.qty > 0 || g.value)
    .sort((a, b) => b.value - a.value || a.sku.localeCompare(b.sku));
}

// Recognised sales of the twelve months ending with the current one.
export function yearSales(orders: Row[], today: string) {
  const year = Number(today.slice(0, 4)),
    month = Number(today.slice(5, 7));
  return Array.from({ length: 12 }, (_, i) => {
    const key = new Date(Date.UTC(year, month - 12 + i, 1))
      .toISOString()
      .slice(0, 7);
    return {
      key,
      label: "Tháng " + Number(key.slice(5)) + "/" + key.slice(0, 4),
      value: sum(orders, (o) => saleValue(o, key + "-01", key + "-31")),
      count: orders.filter((o) => o.date.startsWith(key)).length,
    };
  });
}

// Goods already delivered whose warranty has not ended, soonest first.
export function coveredGoods(db: DB, orders: Row[], today: string) {
  return orders
    .filter(confirmed)
    .flatMap((o) =>
      deliveries(o).flatMap((d) => {
        const item = db[o.lines![d.index].sku],
          months = d.months ?? item?.warranty ?? 0;
        if (!item || item.nature === "Dịch vụ" || !months) return [];
        return [
          {
            order: o.id,
            sku: item.id,
            name: item.name,
            unit: item.unit ?? "",
            qty: d.qty,
            from: d.date,
            until: warrantyEnd(d.date, months),
          },
        ];
      }),
    )
    .filter((x) => x.until >= today)
    .sort((a, b) => a.until.localeCompare(b.until));
}

export type Check = { key: string; text: string; twin?: string };
const digits = (value = "") => value.replace(/\D/g, "");

// What a person should complete or verify on this record. Nothing is changed
// automatically and only visible records are compared.
export function customerChecks(db: DB, row: Row): Check[] {
  const out: Check[] = [];
  const add = (key: string, text: string, twin?: string) =>
    out.push({ key, text, twin });
  const missing = (key: keyof Row, label: string) => {
    if (!row[key]) add(key, "Thiếu " + label);
  };
  if (!row.phone) add("phone", "Thiếu số điện thoại");
  else if (!parseCustomer({ name: row.name, phone: row.phone }).success)
    add("phone", "Số điện thoại chưa đúng dạng: " + row.phone);
  if (row.legal !== "Cá nhân") {
    if (!row.taxId) add("taxId", "Thiếu mã số thuế");
    else if (!/^\d{10}(-?\d{3})?$/.test(row.taxId))
      add("taxId", "Mã số thuế cần 10 hoặc 13 chữ số: " + row.taxId);
  }
  missing("email", "email");
  missing("industry", "ngành nghề");
  missing("address", "địa chỉ hóa đơn");
  missing("shipping", "địa chỉ giao hàng");
  missing("credit", "hạn mức nợ");
  if (!row.rep) add("rep", "Chưa giao người phụ trách");
  if (!recordsOf(db, row, "contact").some((c) => c.main && c.active))
    add("contact", "Chưa có người liên hệ chính");
  for (const other of list(db, "customer")) {
    if (other.id === row.id || other.mergedInto || !other.active) continue;
    const same = [
      searchKey(other.name) === searchKey(row.name) && "tên",
      digits(row.phone).length >= 8 &&
        digits(other.phone) === digits(row.phone) &&
        "điện thoại",
      row.email &&
        other.email?.toLowerCase() === row.email.toLowerCase() &&
        "email",
      row.taxId && digits(other.taxId) === digits(row.taxId) && "mã số thuế",
    ].filter(Boolean);
    if (same.length)
      add(
        "twin-" + other.id,
        "Có thể trùng " +
          other.name +
          " (" +
          other.id +
          "): cùng " +
          same.join(", "),
        other.id,
      );
  }
  return out;
}

// Position of each purchase on a line that ends at the later of today and the
// expected purchase, in percent.
export function purchaseLine(f: Figures, today: string) {
  if (!f.first) return undefined;
  const end = f.next && f.next > today ? f.next : today,
    start = f.first < end ? f.first : plus(end, -1),
    span = days(start, end);
  const at = (day: string) => (100 * days(start, day)) / span;
  return {
    marks: f.dates.map((day) => ({ day, at: at(day) })),
    today: at(today),
    next: f.next ? at(f.next) : undefined,
  };
}

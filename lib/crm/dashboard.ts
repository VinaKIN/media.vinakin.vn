// One source for every dashboard figure: a chart and its popup read the same
// entries, so their totals cannot drift apart.
import type { ModuleSlug } from "../../config/business-menu.config";
import { list, salesBrands, steps, type DB, type Row } from "./sales-model";
import {
  confirmed,
  dealLane,
  debt,
  days,
  dues,
  monthKey,
  paid,
  plus,
  saleEntries,
  saleLines,
  sum,
  total,
  totals,
  vi,
} from "./sales-calc";

export type Entry = {
  id: string;
  amount: number;
  // The amount broken down by the day it belongs to, for the trend tab.
  points: [string, number][];
  // The amount broken down by order line, when it was counted from lines.
  goods?: [number, number][];
};
export type Slice = {
  key: string;
  label: string;
  entries: Entry[];
  prior?: number | null;
  range?: { start: string; end: string };
};
export type Panel = {
  name: string;
  how: string;
  unit: "money" | "count";
  everything?: boolean;
  // Where the full list lives, when it is not a report.
  page?: ModuleSlug;
  report: Record<string, string>;
  slices: Slice[];
};
export const sliceValue = (panel: Panel, slice: Slice) =>
  panel.unit === "count"
    ? slice.entries.length
    : sum(slice.entries, (e) => e.amount);

export type Board = {
  db: DB;
  orders: Row[];
  deals: Row[];
  reps: string[];
  approvals: Row[];
  tasks: Row[];
  from: string;
  to: string;
  today: string;
  period: string;
  stock?: (id: string) => { available: number };
  // One brand only; empty means every brand.
  brand?: string;
};

const entry = (id: string, points: [string, number][]): Entry => ({
  id,
  points,
  amount: sum(points, (p) => p[1]),
});
type Sold = ReturnType<typeof saleLines>[number];
const fromLines = (id: string, lines: Sold[]): Entry => ({
  ...entry(
    id,
    lines.map((l) => [l.date, l.amount]),
  ),
  goods: lines.map((l) => [l.index, l.amount]),
});
const inside = (date: string, from: string, to: string) =>
  date >= from && date <= to;
const receipts = (orders: Row[], from: string, to: string) =>
  orders.filter(confirmed).flatMap((o) => {
    if (!paid(o, from, to)) return [];
    const points = [
      ...(o.payments ?? [])
        .filter((p) => !p.void)
        .map((p) => [p.date, p.amount] as [string, number]),
      ...(o.refunds ?? []).map((p) => [p.date, -p.amount] as [string, number]),
    ].filter((p) => inside(p[0], from, to));
    return [{ id: o.id, points, amount: paid(o, from, to) }];
  });
const placedIn = (orders: Row[], from: string, to: string) =>
  orders.filter((o) => confirmed(o) && inside(o.date, from, to));

// A brand's part of an amount that belongs to a whole record. The cut points are
// cumulative, so the five brands always add back to the original to the đồng.
export function brandPart(db: DB, r: Row, brand: string) {
  const lines = totals(r.lines ?? [], r.discount).breakdown;
  const all = sum(lines, (l) => l.amount) || 1;
  const upTo = (count: number) => {
    const names = salesBrands.slice(0, count);
    return (
      lines.reduce(
        (n, l, i) =>
          names.includes(db[r.lines![i].sku]?.brand ?? "") ? n + l.amount : n,
        0,
      ) / all
    );
  };
  const n = salesBrands.indexOf(brand);
  const low = upTo(n),
    high = upTo(n + 1);
  return (amount: number) =>
    Math.round(amount * high) - Math.round(amount * low);
}

// What the entries of a slice are made of, by product category. Amounts add up
// to the slice; a record counted by number is counted once in each category.
export function byCategory(
  db: DB,
  entries: Entry[],
  money: boolean,
  brand = "",
): [string, number][] {
  const sums = new Map<string, number>();
  const add = (sku: string | undefined, n: number) => {
    const name = db[db[sku ?? ""]?.parent ?? ""]?.name || "Khác";
    sums.set(name, (sums.get(name) ?? 0) + n);
    return name;
  };
  for (const e of entries) {
    const r = db[e.id];
    if (!r) continue;
    const lines = r.lines ?? [],
      wanted = (sku: string) => !brand || db[sku]?.brand === brand;
    if (!money) {
      const codes =
        r.kind === "product"
          ? [r.id]
          : lines.filter((l) => wanted(l.sku)).map((l) => l.sku);
      const seen = new Set<string>();
      for (const sku of codes) {
        const name = db[db[sku]?.parent ?? ""]?.name || "Khác";
        if (!seen.has(name)) seen.add(add(sku, 1));
      }
    } else if (e.goods) {
      for (const [index, amount] of e.goods) add(lines[index]?.sku, amount);
    } else {
      // Shared out by line value; the cut points are cumulative, so nothing is
      // lost to rounding.
      const parts = totals(lines, r.discount)
        .breakdown.map((l, i) => ({ sku: lines[i].sku, amount: l.amount }))
        .filter((l) => wanted(l.sku));
      const all = sum(parts, (l) => l.amount);
      if (!all) {
        add(undefined, e.amount);
        continue;
      }
      let run = 0,
        given = 0;
      for (const l of parts) {
        run += l.amount;
        const upTo = Math.round((e.amount * run) / all);
        add(l.sku, upTo - given);
        given = upTo;
      }
    }
  }
  return [...sums];
}

// What changed in one slice between two readings of the data: records edited
// or added to by someone, and records that no longer belong to it.
export function compareSlice(
  before: { db: DB; entries: Entry[] },
  after: { db: DB; entries: Entry[] },
) {
  const had = new Map(before.entries.map((e) => [e.id, e.amount])),
    now = new Set(after.entries.map((e) => e.id)),
    touched = new Set<string>();
  for (const r of Object.values(after.db)) {
    const old = before.db[r.id];
    if (old === r || (old && JSON.stringify(old) === JSON.stringify(r)))
      continue;
    // A new note or call also changes the record it was written for.
    for (const id of [r.id, r.target, r.deal, r.quote, r.order, r.contact])
      if (id) touched.add(id);
    if (!r.deal && !r.quote && !r.order && r.customer) touched.add(r.customer);
  }
  return {
    changed: after.entries
      .filter((e) => had.get(e.id) !== e.amount || touched.has(e.id))
      .map((e) => e.id),
    left: before.entries.filter((e) => !now.has(e.id)),
  };
}

// The matching elapsed part of the period before, or null before the data starts.
export function priorRange(from: string, to: string, period: string) {
  const length = days(from, to) + 1,
    months =
      period === "Năm" ? 12 : period === "Quý" ? 3 : period === "Tháng" ? 1 : 0;
  const prev = new Date(from);
  if (months) prev.setUTCMonth(prev.getUTCMonth() - months);
  else prev.setUTCDate(prev.getUTCDate() - (period === "Tuần" ? 7 : length));
  const start = prev.toISOString().slice(0, 10);
  if (start < "2026-01-01") return null;
  return {
    from: start,
    to: plus(start, Math.min(length - 1, days(start, from) - 1)),
  };
}

export const ageBuckets: [string, string][] = [
  ["chua-han", "Chưa đến hạn"],
  ["1-30", "1–30 ngày"],
  ["31-60", "31–60 ngày"],
  ["61-90", "61–90 ngày"],
  ["tren-90", "Trên 90 ngày"],
];
const lanes = ["Khảo sát", "Tư vấn", "Báo giá", "Chốt & triển khai"];
export const shareNames = ["Đủ", "Một phần", "Chưa"];
const delivery = (o: Row) => {
  const lines = o.lines ?? [];
  return lines.every((l) => (l.delivered ?? 0) >= l.qty)
    ? 0
    : lines.some((l) => (l.delivered ?? 0) > 0)
      ? 1
      : 2;
};
export const statusRows: [string, string, string[], (o: Row) => number][] = [
  ["giao", "Giao hàng", shareNames, delivery],
  ["thu", "Thu tiền", shareNames, (o) => (!debt(o) ? 0 : paid(o) ? 1 : 2)],
  [
    "ghi",
    "Ghi doanh số",
    ["Đã ghi", "Chưa ghi"],
    (o) => (o.recognition === "Đã ghi" ? 0 : 1),
  ],
];

export function panels(b: Board): Record<string, Panel> {
  const { db, orders, from, to, today } = b;
  const prior = priorRange(from, to, b.period);
  const brand = b.brand ?? "";
  const ofBrand = (r: Row, index: number) =>
    !brand || db[r.lines![index].sku]?.brand === brand;
  // Sales follow the order lines; money and pipeline are shared out by value.
  const part = (list: Entry[]): Entry[] =>
    !brand
      ? list
      : list.flatMap((e) => {
          const cut = brandPart(db, db[e.id], brand);
          const points = e.points
            .map(([date, amount]) => [date, cut(amount)] as [string, number])
            .filter((point) => point[1]);
          return points.length ? [entry(e.id, points)] : [];
        });
  const sales = (list: Row[], start: string, end: string): Entry[] =>
    list.filter(confirmed).flatMap((o) => {
      const lines = saleLines(o, start, end).filter((e) => ofBrand(o, e.index));
      if (brand) return lines.length ? [fromLines(o.id, lines)] : [];
      const points = saleEntries(o)
        .filter((e) => inside(e.date, start, end))
        .map((e) => [e.date, e.amount] as [string, number]);
      return points.length
        ? [{ ...entry(o.id, points), goods: fromLines(o.id, lines).goods }]
        : [];
    });
  const whole = (o: Row) => entry(o.id, [[o.date, total(o)]]);
  const placed = placedIn(orders, from, to),
    booked = sales(orders, from, to),
    sold = orders.filter(confirmed);
  const one = (entries: Entry[], value: number | null): Slice[] => [
    { key: "all", label: "Toàn bộ", entries, prior: value },
  ];
  const debts = (list: Row[]) =>
    part(
      list.flatMap((o) =>
        debt(o) ? [{ id: o.id, amount: debt(o), points: duePoints(o) }] : [],
      ),
    );
  const duePoints = (o: Row) =>
    dues(o)
      .filter((d) => d.amount)
      .map((d) => [d.date, d.amount] as [string, number]);
  const dueSlice = (
    key: string,
    label: string,
    test: (date: string) => boolean,
  ): Slice => ({
    key,
    label,
    entries: part(
      sold.flatMap((o) => {
        const points = duePoints(o).filter((p) => test(p[0]));
        return points.length ? [entry(o.id, points)] : [];
      }),
    ),
  });

  // Query the whole interval so an order and a later return share one row.
  const calendar = (step: 1 | 3): Slice[] =>
    Array.from({ length: 12 / step }, (_, i) => {
      const first = (n: number) => monthKey(n * step) + "-01";
      const start = first(i);
      const last =
        (i + 1) * step === 12 ? monthKey(11) + "-31" : plus(first(i + 1), -1);
      const end = start <= today && today < last ? today : last;
      const unit = step === 1 ? "Tháng" : "Quý";
      const prev =
        end < last
          ? priorRange(start, end, unit)
          : i
            ? { from: first(i - 1), to: plus(start, -1) }
            : null;
      return {
        key: String(i + 1),
        label: unit + " " + (i + 1),
        range: { start, end },
        entries: start > today ? [] : sales(orders, start, end),
        prior:
          prev && start <= today
            ? sum(sales(orders, prev.from, prev.to), (e) => e.amount)
            : null,
      };
    });

  const length = to < from ? 0 : days(from, to) + 1,
    step = Math.max(1, Math.ceil(length / 6));
  const running = Array.from(
    { length: Math.ceil(length / step) },
    (_, i): Slice => {
      const offset = Math.min(length, (i + 1) * step) - 1,
        end = plus(from, offset);
      const before = prior
        ? sum(
            sales(
              orders,
              prior.from,
              plus(prior.from, Math.min(offset, days(prior.from, prior.to))),
            ),
            (e) => e.amount,
          )
        : null;
      return {
        key: end,
        label: "Đến " + vi(end),
        entries: sales(orders, from, end),
        prior: before,
      };
    },
  );

  const open = b.deals.filter((d) => d.status === "Đang mở");

  // Five biggest groups of sold lines, then everything else together.
  const topFive = (group: (item: Row | undefined, sku: string) => string) => {
    const groups = new Map<string, Map<string, Sold[]>>();
    for (const o of sold)
      for (const e of saleLines(o, from, to)) {
        if (!ofBrand(o, e.index)) continue;
        const sku = o.lines![e.index].sku,
          name = group(db[sku], sku);
        const byOrder = groups.get(name) ?? new Map<string, Sold[]>();
        byOrder.set(o.id, [...(byOrder.get(o.id) ?? []), e]);
        groups.set(name, byOrder);
      }
    const ranked = [...groups]
      .map(([name, byOrder]): Slice => ({
        key: name,
        label: name,
        entries: [...byOrder].map(([id, lines]) => fromLines(id, lines)),
      }))
      .sort(
        (a, b) =>
          sum(b.entries, (e) => e.amount) - sum(a.entries, (e) => e.amount),
      );
    const top = ranked.slice(0, 5);
    if (ranked.length > 5) {
      const rest = new Map<string, Entry>();
      for (const e of ranked.slice(5).flatMap((s) => s.entries)) {
        const had = rest.get(e.id);
        rest.set(e.id, {
          ...entry(e.id, [...(had?.points ?? []), ...e.points]),
          goods: [...(had?.goods ?? []), ...e.goods!],
        });
      }
      top.push({
        key: "Còn lại",
        label: "Còn lại",
        entries: [...rest.values()],
      });
    }
    return top;
  };

  const monday = plus(today, -((new Date(today).getUTCDay() + 6) % 7));
  const weeks = [0, 1, 2, 3].map((i) => {
    const start = plus(monday, 7 * i),
      end = plus(start, 6);
    return dueSlice(
      "t" + (i + 1),
      vi(start).slice(0, 5) + "–" + vi(end).slice(0, 5),
      (d) => d >= today && d >= start && d <= end,
    );
  });

  const brands: Slice[] = salesBrands.map((name) => {
    const byOrder = new Map<string, Sold[]>();
    for (const o of sold)
      for (const e of saleLines(o, from, to))
        if (db[o.lines![e.index].sku]?.brand === name)
          byOrder.set(o.id, [...(byOrder.get(o.id) ?? []), e]);
    return {
      key: name,
      label: name,
      entries: [...byOrder].map(([id, lines]) => fromLines(id, lines)),
    };
  });

  return {
    "doanh-so": {
      name: "Doanh số",
      how: "Giá trị gồm VAT đã ghi doanh số trong kỳ, trừ hàng trả đã duyệt.",
      unit: "money",
      report: { tab: "Doanh số" },
      slices: one(
        booked,
        prior
          ? sum(sales(orders, prior.from, prior.to), (e) => e.amount)
          : null,
      ),
    },
    "don-hang": {
      name: "Đơn đã chốt",
      how: "Số đơn đã xác nhận có ngày đặt trong kỳ.",
      unit: "count",
      report: { tab: "Doanh số" },
      slices: one(
        part(placed.map(whole)),
        prior
          ? part(placedIn(orders, prior.from, prior.to).map(whole)).length
          : null,
      ),
    },
    "da-thu": {
      name: "Đã thu tiền",
      how: "Tiền thu theo ngày thu trong kỳ, trừ tiền hoàn.",
      unit: "money",
      report: { tab: "Doanh số" },
      slices: one(
        part(receipts(orders, from, to)),
        prior
          ? sum(part(receipts(orders, prior.from, prior.to)), (e) => e.amount)
          : null,
      ),
    },
    "con-phai-thu": {
      name: "Công nợ khách",
      how: "Nợ còn lại của các đơn đặt trong kỳ.",
      unit: "money",
      report: { tab: "Công nợ" },
      slices: one(debts(placed), null),
    },
    thang: {
      name: "Tiến độ chỉ tiêu",
      how: "Doanh số gồm VAT ghi nhận trong tháng.",
      unit: "money",
      report: { tab: "Doanh số", period: "Năm" },
      slices: calendar(1),
    },
    quy: {
      name: "Doanh số theo quý",
      how: "Doanh số gồm VAT ghi nhận trong quý, trừ hàng trả đã duyệt.",
      unit: "money",
      report: { tab: "Doanh số", period: "Năm" },
      slices: calendar(3),
    },
    "luy-ke": {
      name: "So doanh số với kỳ trước",
      how: "Cộng dồn doanh số từ đầu kỳ đến ngày đang xem.",
      unit: "money",
      report: { tab: "Doanh số" },
      slices: running,
    },
    "tuoi-no": {
      name: "Công nợ theo số ngày quá hạn",
      how: "Toàn bộ nợ trong phạm vi, xếp theo số ngày quá hạn đến hôm nay.",
      unit: "money",
      everything: true,
      report: { tab: "Công nợ", period: "Năm" },
      slices: ageBuckets.map(([key, label], i) =>
        dueSlice(key, label, (date) => {
          const n = days(date, today);
          return (
            (n <= 0 ? 0 : n <= 30 ? 1 : n <= 60 ? 2 : n <= 90 ? 3 : 4) === i
          );
        }),
      ),
    },
    "co-hoi": {
      name: "Cơ hội đang theo đuổi",
      how: "Giá trị các cơ hội đang mở ở từng giai đoạn.",
      unit: "money",
      everything: true,
      report: { tab: "Cơ hội" },
      slices: lanes.map((label, i) => ({
        key: String(i),
        label,
        entries: part(
          open
            .filter((d) => dealLane(d.step!) === i)
            .map((d) => entry(d.id, [[d.date, total(d)]])),
        ),
      })),
    },
    buoc: {
      name: "Cơ hội theo bước",
      how: "Giá trị các cơ hội đang mở ở từng bước trong 10 bước.",
      unit: "money",
      everything: true,
      report: { tab: "Cơ hội" },
      slices: steps.map((label, i) => ({
        key: String(i + 1),
        label: i + 1 + ". " + label,
        entries: part(
          open
            .filter((d) => (d.step ?? 1) === i + 1)
            .map((d) => entry(d.id, [[d.date, total(d)]])),
        ),
      })),
    },
    "nhan-vien": {
      name: "Xếp hạng kinh doanh",
      how: "Doanh số gồm VAT ghi nhận trong kỳ theo người phụ trách đơn.",
      unit: "money",
      report: { tab: "Nhân viên" },
      slices: b.reps.map((rep) => ({
        key: rep,
        label: rep,
        entries: booked.filter((e) => db[e.id].rep === rep),
        prior: prior
          ? sum(
              sales(
                sold.filter((o) => o.rep === rep),
                prior.from,
                prior.to,
              ),
              (e) => e.amount,
            )
          : null,
      })),
    },
    loai: {
      name: "Doanh số theo dòng sản phẩm",
      how: "Phần doanh số của các dòng hàng thuộc loại này trong mỗi đơn.",
      unit: "money",
      report: { tab: "Doanh số", by: "Loại" },
      slices: topFive((item) => db[item?.parent ?? ""]?.name || "Khác"),
    },
    ma: {
      name: "Mã bán chạy",
      how: "Phần doanh số của các dòng hàng có mã này trong mỗi đơn.",
      unit: "money",
      report: { tab: "Doanh số", by: "Mã hàng" },
      slices: topFive((_, sku) => sku),
    },
    hang: {
      name: "Doanh số theo thương hiệu",
      how: "Phần doanh số của các dòng hàng thuộc thương hiệu này.",
      unit: "money",
      report: { tab: "Doanh số" },
      slices: brands,
    },
    "du-kien-thu": {
      name: "Kế hoạch thu tiền",
      how: "Các đợt thu còn lại theo hạn; khoản đã quá hạn tính riêng.",
      unit: "money",
      everything: true,
      report: { tab: "Công nợ", period: "Năm" },
      slices: [dueSlice("qua-han", "Quá hạn", (d) => d < today), ...weeks],
    },
    "trang-thai": {
      name: "Tiến độ đơn hàng",
      how: "Đơn đặt trong kỳ, chia theo tiến độ từng việc.",
      unit: "count",
      report: { tab: "Doanh số" },
      slices: statusRows.flatMap(([id, title, names, test]) =>
        names.map((name, i) => ({
          key: id + "-" + i,
          label: title + ": " + name,
          entries: part(placed.filter((o) => test(o) === i).map(whole)),
        })),
      ),
    },
    "cho-duyet": {
      name: "Đề nghị chờ duyệt",
      how: "Phiếu đang chờ đúng vai trò của bạn.",
      unit: "count",
      everything: true,
      report: { tab: "Doanh số" },
      slices: one(b.approvals.map(whole), null),
    },
    "viec-xu-ly": {
      name: "Công việc cần xử lý",
      how: "Việc chưa xong có hạn đến hết hôm nay, gồm việc quá hạn.",
      unit: "count",
      everything: true,
      page: "crm-activities",
      report: {},
      slices: one(b.tasks.map(whole), null),
    },
    "sap-het": {
      name: "Hàng sắp hết",
      how: "Mã hàng có tồn khả dụng của mọi kho thấp hơn mức tối thiểu.",
      unit: "count",
      everything: true,
      page: "crm-products",
      report: {},
      slices: one(
        list(db, "product")
          .filter(
            (p) =>
              p.nature === "Hàng hóa" &&
              (!brand || p.brand === brand) &&
              !!b.stock &&
              b.stock(p.id).available < (p.minStock ?? 0),
          )
          // Stock is a state of today, so it has no days of its own.
          .map((p) => ({ id: p.id, amount: 0, points: [] })),
        null,
      ),
    },
  };
}

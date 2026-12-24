// Figures of the "Việc cần làm" and "Khách hàng 360" boards, in the same shape
// as the sales board, so every number opens the records it was made from.
import {
  isOpenTask,
  list,
  tasks as taskKinds,
  type DB,
  type Row,
} from "./sales-model";
import {
  confirmed,
  days,
  debt,
  dues,
  monthKey,
  plus,
  resolveCustomer,
  saleEntries,
  sum,
  total,
} from "./sales-calc";
import { isDay } from "./calendar";
import {
  priorRange,
  type Board,
  type Entry,
  type Panel,
  type Slice,
} from "./dashboard";

export const workKinds = [...taskKinds, "Báo giá"];
export const kindPanels: Record<string, string> = {
  "Nhiệm vụ": "nhiem-vu",
  "Lịch hẹn": "lich-hen",
  "Cuộc gọi": "cuoc-goi",
  "Đi tuyến": "di-tuyen",
  "Báo giá": "viec-bao-gia",
};
const asEntry = (r: Row, date = r.date, amount = 0): Entry => ({
  id: r.id,
  amount,
  points: [[date, amount]],
});
const whole = (entries: Entry[], prior: number | null = null): Slice[] => [
  { key: "all", label: "Toàn bộ", entries, prior },
];
const active = (r: Row) => r.active && !r.mergedInto;

// The latest finished activity, quote or order of every customer.
export function lastTouches(db: DB, today: string) {
  const result = new Map<string, string>();
  const see = (id: string | undefined, date: string) => {
    if (!id || date > today) return;
    const key = resolveCustomer(db, id);
    if (date > (result.get(key) ?? "")) result.set(key, date);
  };
  for (const r of Object.values(db)) {
    if (r.kind === "activity" && r.status === "Hoàn thành")
      see(r.customer, r.handled ?? r.date);
    if (r.kind === "quote") see(r.customer, r.date);
    if (r.kind === "order" && confirmed(r)) see(r.customer, r.date);
  }
  return result;
}
const real = (day: string): boolean => isDay(day);
// Days until the next birthday written as dd/mm, or null when unreadable.
export function untilBirthday(text: string | undefined, today: string) {
  const match = /^(\d{1,2})\/(\d{1,2})$/.exec(text ?? "");
  if (!match) return null;
  const part =
    "-" + match[2].padStart(2, "0") + "-" + match[1].padStart(2, "0");
  for (const year of [0, 1]) {
    let date = Number(today.slice(0, 4)) + year + part;
    // 29/02 is kept on the 28th in a common year.
    if (part === "-02-29" && !real(date)) date = date.slice(0, 8) + "28";
    if (!real(date)) return null;
    if (date >= today) return days(today, date);
  }
  return null;
}

export function workPanels(
  b: Board,
  own: (r: Row) => boolean,
): Record<string, Panel> {
  const { db, today } = b;
  const all = list(db, "activity").filter(own),
    open = all.filter(isOpenTask);
  const count = (
    name: string,
    how: string,
    entries: Entry[],
    page: Panel["page"],
    report: Panel["report"] = {},
  ): Panel => ({
    name,
    how,
    unit: "count",
    everything: true,
    page,
    report,
    slices: whole(entries),
  });
  const result: Record<string, Panel> = {};
  for (const kind of workKinds)
    result[kindPanels[kind]] = count(
      kind === "Báo giá" ? "Theo dõi báo giá" : kind,
      "Việc chưa xong có hạn đến hết hôm nay, gồm việc quá hạn.",
      open
        .filter((r) => r.group === kind && r.date <= today)
        .map((r) => asEntry(r)),
      "crm-activities",
    );
  result["viec-mo"] = count(
    "Việc chưa xong",
    "Mọi việc chưa hoàn thành trong phạm vi, gồm việc sắp tới.",
    open.map((r) => asEntry(r)),
    "crm-activities",
  );
  const soon = plus(today, 7);
  result["don-thu"] = count(
    "Đơn tới hạn thu",
    "Đơn có đợt thu đến hạn trong 7 ngày tới hoặc đã quá hạn.",
    b.orders.filter(confirmed).flatMap((o) => {
      const points = dues(o)
        .filter((d) => d.amount && d.date <= soon)
        .map((d) => [d.date, d.amount] as [string, number]);
      return points.length
        ? [{ id: o.id, points, amount: sum(points, (x) => x[1]) }]
        : [];
    }),
    "crm-orders",
  );
  result["sinh-nhat"] = count(
    "Khách sinh nhật",
    "Người liên hệ có sinh nhật trong 7 ngày tới, tính cả hôm nay.",
    list(db, "contact")
      .filter((r) => own(r) && r.active)
      .filter((r) => (untilBirthday(r.birthday, today) ?? 99) <= 7)
      .map((r) => asEntry(r)),
    "crm-contacts",
  );
  const touched = lastTouches(db, today);
  result["chua-cham"] = count(
    "Khách 7 ngày chưa tương tác",
    "Khách đang theo dõi không có hoạt động đã xong, báo giá hoặc đơn hàng trong 7 ngày qua.",
    list(db, "customer")
      .filter((r) => own(r) && active(r))
      .filter((r) => days(touched.get(r.id) ?? r.date, today) >= 7)
      .map((r) => asEntry(r, touched.get(r.id) ?? r.date)),
    "crm-customers",
  );
  result["co-hoi-mo"] = count(
    "Cơ hội đang mở",
    "Mọi cơ hội chưa thắng, chưa thua trong phạm vi.",
    b.deals
      .filter((d) => d.status === "Đang mở")
      .map((d) => asEntry(d, d.date, total(d))),
    "crm-deals",
  );
  result["cham-soc"] = count(
    "Phiếu chăm sóc, bảo hành",
    "Phiếu bảo hành và chăm sóc chưa hoàn thành.",
    [...list(db, "care"), ...list(db, "warranty")]
      .filter((r) => own(r) && r.status !== "Hoàn thành")
      .map((r) => asEntry(r)),
    "crm-orders",
    { tab: "Bảo hành & chăm sóc" },
  );

  const week = Array.from({ length: 7 }, (_, i) => plus(today, i));
  const planned = (day: string, kind?: string): Slice => ({
    key: kind ? day + "~" + kind : day,
    label:
      day.split("-").reverse().slice(0, 2).join("/") +
      (kind ? " · " + kind : ""),
    entries: open
      .filter((r) => r.date === day && (!kind || r.group === kind))
      .map((r) => asEntry(r)),
  });
  result["bay-ngay"] = {
    name: "Việc 7 ngày tới",
    how: "Việc chưa xong có hạn đúng ngày đó, kể từ hôm nay.",
    unit: "count",
    everything: true,
    page: "crm-activities",
    report: { tab: "Lịch tuần" },
    slices: [
      ...week.map((d) => planned(d)),
      ...week.flatMap((d) => workKinds.map((k) => planned(d, k))),
    ],
  };
  result["dung-han"] = {
    name: "Hoàn thành đúng hạn",
    how: "Việc có hạn trong kỳ đã xong không muộn hơn hạn. Việc không ghi ngày xong tính là đúng hạn.",
    unit: "count",
    page: "crm-activities",
    report: { tab: "Theo nhân viên" },
    slices: b.reps.map((rep) => ({
      key: rep,
      label: rep,
      entries: dueWork(all, b, rep)
        .filter(
          (r) => r.status === "Hoàn thành" && (r.handled ?? r.date) <= r.date,
        )
        .map((r) => asEntry(r)),
    })),
  };
  return result;
}
// Work that should have been finished in the period, whether it was or not.
export const dueWork = (
  rows: Row[],
  b: Pick<Board, "from" | "to" | "today">,
  rep: string,
) =>
  rows.filter(
    (r) =>
      r.rep === rep &&
      r.date >= b.from &&
      r.date <= b.to &&
      r.status !== "Đã hủy" &&
      // Open work due today still has the rest of the day.
      (r.date < b.today || r.status === "Hoàn thành"),
  );

export const quietBuckets: [string, string][] = [
  ["0-30", "Trong 30 ngày"],
  ["31-60", "31–60 ngày"],
  ["61-90", "61–90 ngày"],
  ["tren-90", "Trên 90 ngày"],
  ["chua-mua", "Chưa mua"],
];
export function customerPanels(
  b: Board,
  own: (r: Row) => boolean,
): Record<string, Panel> {
  const { db, from, to, today } = b,
    prior = priorRange(from, to, b.period);
  const mine = list(db, "customer").filter((r) => own(r) && active(r)),
    known = new Set(mine.map((r) => r.id));
  const byCustomer = new Map<string, Row[]>();
  for (const o of b.orders.filter(confirmed)) {
    const id = resolveCustomer(db, o.customer ?? "");
    if (known.has(id)) byCustomer.set(id, [...(byCustomer.get(id) ?? []), o]);
  }
  const buyers = (start: string, end: string) =>
    mine.flatMap((c) => {
      const orders = (byCustomer.get(c.id) ?? []).filter(
        (o) => o.date >= start && o.date <= end,
      );
      return orders.length
        ? [
            {
              id: c.id,
              amount: sum(orders, total),
              points: orders.map((o) => [o.date, total(o)] as [string, number]),
            },
          ]
        : [];
    });
  const added = (start: string, end: string) =>
    mine.filter((c) => c.date >= start && c.date <= end).map((c) => asEntry(c));
  const count = (
    name: string,
    how: string,
    slices: Slice[],
    everything = false,
  ): Panel => ({
    name,
    how,
    unit: "count",
    everything,
    page: "crm-customers",
    report: {},
    slices,
  });
  const split = (value: (c: Row) => string | undefined, keep = 8): Slice[] => {
    const groups = new Map<string, Entry[]>();
    for (const c of mine) {
      const k = value(c) || "Chưa rõ";
      groups.set(k, [...(groups.get(k) ?? []), asEntry(c)]);
    }
    const ranked = [...groups].sort(
        (x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0], "vi"),
      ),
      rest = ranked.slice(keep).flatMap((x) => x[1]);
    return [
      ...ranked
        .slice(0, keep)
        .map(([key, entries]) => ({ key, label: key, entries })),
      ...(rest.length
        ? [{ key: "Còn lại", label: "Còn lại", entries: rest }]
        : []),
    ];
  };
  const last = (c: Row) =>
    (byCustomer.get(c.id) ?? [])
      .map((o) => o.date)
      .filter((d) => d <= today)
      .sort()
      .at(-1);
  const top = mine
    .map((c) => ({
      c,
      entries: (byCustomer.get(c.id) ?? []).flatMap((o) => {
        const points = saleEntries(o)
          .filter((e) => e.date >= from && e.date <= to)
          .map((e) => [e.date, e.amount] as [string, number]);
        return points.length
          ? [{ id: o.id, points, amount: sum(points, (x) => x[1]) }]
          : [];
      }),
    }))
    .filter((x) => x.entries.length)
    .sort(
      (x, y) =>
        sum(y.entries, (e) => e.amount) - sum(x.entries, (e) => e.amount),
    )
    .slice(0, 10);
  return {
    "khach-cua": count(
      "Khách phụ trách",
      "Khách đang theo dõi trong phạm vi, không tính khách đã gộp.",
      whole(mine.map((c) => asEntry(c))),
      true,
    ),
    "khach-gd": count(
      "Khách có giao dịch",
      "Khách có ít nhất một đơn đã xác nhận tính đến cuối kỳ.",
      whole(buyers("", to)),
    ),
    "khach-moi": count(
      "Khách tạo mới",
      "Khách được thêm vào danh bạ trong kỳ.",
      whole(added(from, to), prior ? added(prior.from, prior.to).length : null),
    ),
    "khach-mua": count(
      "Khách mua trong kỳ",
      "Khách có đơn đã xác nhận đặt trong kỳ.",
      whole(
        buyers(from, to),
        prior ? buyers(prior.from, prior.to).length : null,
      ),
    ),
    "khach-thang": count(
      "Khách mua theo tháng",
      "Số khách có đơn đã xác nhận đặt trong tháng.",
      Array.from({ length: 12 }, (_, i) => ({
        key: String(i + 1),
        label: "Tháng " + (i + 1),
        entries: buyers(monthKey(i) + "-01", monthKey(i) + "-31"),
      })),
    ),
    "khach-top": {
      name: "Khách mua nhiều nhất",
      how: "Doanh số gồm VAT ghi nhận trong kỳ của từng khách, trừ hàng trả.",
      unit: "money",
      report: { tab: "Doanh số", by: "Khách hàng" },
      slices: top.map(({ c, entries }) => ({
        key: c.id,
        label: c.name,
        entries,
      })),
    },
    "khach-nhom": count(
      "Khách theo nhóm",
      "Khách đang theo dõi, chia theo nhóm khách.",
      split((c) => c.group),
      true,
    ),
    "khach-nguon": count(
      "Khách theo nguồn",
      "Khách đang theo dõi, chia theo nguồn.",
      split((c) => c.source),
      true,
    ),
    "khach-tinh": count(
      "Khách theo tỉnh, thành",
      "Khách đang theo dõi, chia theo tỉnh, thành.",
      split((c) => c.city, 6),
      true,
    ),
    "khach-lau": count(
      "Số ngày từ lần mua cuối",
      "Khách đang theo dõi, xếp theo số ngày từ đơn gần nhất đến hôm nay.",
      quietBuckets.map(([key, label], i) => ({
        key,
        label,
        entries: mine
          .filter((c) => {
            const date = last(c);
            if (!date) return i === 4;
            const n = days(date, today);
            return (n <= 30 ? 0 : n <= 60 ? 1 : n <= 90 ? 2 : 3) === i;
          })
          .map((c) => asEntry(c, last(c) ?? c.date)),
      })),
      true,
    ),
  };
}

// The number a watched record is followed by; null when it has none.
export function recordFigure(
  db: DB,
  stock: (id: string) => { available: number },
  r: Row,
): { name: string; value: number; unit: "money" | "count" } | null {
  if (r.kind === "order")
    return { name: "Còn phải thu", value: debt(r), unit: "money" };
  if (r.kind === "deal" || r.kind === "quote")
    return { name: "Giá trị gồm VAT", value: total(r), unit: "money" };
  if (r.kind === "customer")
    return {
      name: "Công nợ",
      value: sum(
        list(db, "order").filter(
          (o) => resolveCustomer(db, o.customer ?? "") === r.id,
        ),
        debt,
      ),
      unit: "money",
    };
  if (r.kind === "product" && r.nature === "Hàng hóa")
    return { name: "Khả dụng", value: stock(r.id).available, unit: "count" };
  return null;
}

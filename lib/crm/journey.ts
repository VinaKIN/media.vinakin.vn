// Read-only projections. The caller must pass the same scoped database as the record screens.
import { isOpenTask, list, steps, type DB, type Row } from "./sales-model";
import {
  confirmed,
  days,
  dues,
  needsActivity,
  plus,
  total,
} from "./sales-calc";
import { customerChecks, figuresOf, recordsOf } from "./customer-360";
import { dealFigures } from "./record-figures";
import { answerState, isTwin, noContact } from "./web-view";

export const marketingLabels = [
  "Tiếp nhận Lead",
  "Kiểm tra trùng",
  "Xác định nhu cầu",
  "Phân loại khách",
  "Bàn giao Kinh doanh",
  "Theo dõi chuyển đổi",
  "Đo hiệu quả",
];
const buyerLabels = [
  "Gửi yêu cầu",
  "Trao đổi",
  "Nhận báo giá",
  "Đồng ý",
  "Nhận hàng",
  "Sau bán",
];
const dealerLabels = [
  "Nhu cầu",
  "Kiểm tồn",
  "Báo giá",
  "Đơn hàng",
  "Giao hàng",
  "Thu tiền",
];
const homeLabels = [
  "Tiếp nhận",
  "Gọi xác nhận",
  "Xin đồng ý",
  "Chuyển đại lý",
  "Đại lý phản hồi",
  "Kết quả",
];
export const dealLabels = steps.map((s) =>
  s === "Chốt sale" ? "Chốt Sale" : s,
);

export function customerDeals(db: DB, c: Row) {
  if (db[c.id]?.kind !== "customer") return [];
  return recordsOf(db, c, "deal").sort(
    (a, b) => Number(b.status === "Đang mở") - Number(a.status === "Đang mở"),
  );
}

function relatedLeads(db: DB, c: Row, d?: Row) {
  return recordsOf(db, c, "lead").filter(
    (l) => l.active && (d ? l.deal === d.id : !l.deal),
  );
}

export function customerPath(db: DB, c: Row, d?: Row) {
  if (c.group === "Đại lý") return dealerLabels;
  if (
    c.group === "Chủ nhà" ||
    c.party === "homeowner" ||
    (c.group === "Chủ đầu tư" && c.legal === "Cá nhân") ||
    relatedLeads(db, c, d).some(
      (l) => l.web?.party === "homeowner" || l.job === "Chủ nhà",
    )
  )
    return homeLabels;
  return dealLabels;
}

export function marketingStep(db: DB, lead: Row) {
  const deal = db[lead.deal ?? ""];
  if (lead.status === "Không phù hợp" || noContact(lead)) return 6;
  if (lead.status === "Đã chuyển")
    return deal?.kind === "deal" && ["Thắng", "Thua"].includes(deal.status)
      ? 6
      : 5;
  if (isTwin(db, lead)) return 1;
  if (lead.status === "Đủ điều kiện") return 4;
  if (lead.status === "Đang liên hệ") return lead.note?.trim() ? 3 : 2;
  return 0;
}

export function buckets(
  db: DB,
  today: string,
  now: string,
  marketing: boolean,
) {
  const labels = marketing
    ? marketingLabels
    : [...dealLabels, "Thành công", "Thất bại"];
  const groups = labels.map((label) => ({
    label,
    rows: [] as Row[],
    amount: 0,
    valued: 0,
    late: new Set<string>(),
  }));
  const seen = new Set<string>();
  for (const r of list(db, marketing ? "lead" : "deal")) {
    if (!r.active || (r.kind === "deal" && !r.rep && !r.customer)) continue;
    const i = marketing
      ? marketingStep(db, r)
      : r.status === "Thắng"
        ? 10
        : r.status === "Thua"
          ? 11
          : (r.step ?? 1) - 1;
    const bucket = groups[i];
    if (!bucket) continue;
    bucket.rows.push(r);
    const d = marketing ? db[r.deal ?? ""] : r;
    if (d?.kind === "deal" && (!marketing || !seen.has(d.id))) {
      bucket.amount += total(d);
      bucket.valued++;
      seen.add(d.id);
    }
    const f = d?.kind === "deal" ? dealFigures(db, d, today) : undefined;
    if (
      (marketing && i < 5 && answerState(db, r, now) === "Quá hạn phản hồi") ||
      (f && (f.late || f.slow))
    )
      bucket.late.add(r.id);
  }
  return groups;
}

type Progress = { labels: string[]; at: number };
export type JourneyProfile = {
  sale: Progress;
  buyer: Progress;
  marketing: Progress;
  link: Row | undefined;
  orders: Row[];
  sent: Row[];
  quotes: Row[];
  orderHistory: Row[];
  activities: Row[];
};

export function profile(db: DB, customer: Row, selected?: Row): JourneyProfile {
  const c = db[customer.id];
  const d =
    selected && c && customerDeals(db, c).find((v) => v.id === selected.id);
  // A stale deal must never fall back to unrelated orders of the same buyer.
  if (c?.kind !== "customer" || (selected && !d)) {
    return {
      sale: { labels: dealLabels, at: -1 },
      buyer: { labels: buyerLabels, at: -1 },
      marketing: { labels: marketingLabels, at: -1 },
      link: undefined,
      orders: [],
      sent: [],
      quotes: [],
      orderHistory: [],
      activities: [],
    };
  }
  const link = relatedLeads(db, c, d)[0];
  const route = customerPath(db, c, d);
  const linked = (r: Row) => (d ? r.deal === d.id : !r.deal);
  const orderHistory = recordsOf(db, c, "order").filter(linked);
  const orders = orderHistory.filter(confirmed);
  const quotes = recordsOf(db, c, "quote").filter(linked);
  const sent = quotes.filter((q) => !!q.sent);
  const delivered = orders.filter((o) => o.status === "Đã giao");
  const activities = recordsOf(db, c, "activity").filter(linked);
  const done = activities.filter((a) => a.status === "Hoàn thành");
  const care = delivered.some((o) =>
    ["care", "warranty"].some((k) =>
      list(db, k === "care" ? "care" : "warranty").some(
        (w) => w.order === o.id,
      ),
    ),
  );
  const agreed = sent.some(
    (q) =>
      q.status === "Đồng ý" &&
      !sent.some(
        (other) =>
          !!q.series &&
          other.series === q.series &&
          (other.version ?? 1) > (q.version ?? 1),
      ),
  );
  const step = d?.step ?? 1;
  const buyer = delivered.length
    ? care
      ? 5
      : 4
    : orders.length || agreed
      ? 3
      : sent.length
        ? 2
        : done.length || link?.web?.responded || step > 1
          ? 1
          : 0;
  let at = d ? step - 1 : -1;
  if (route === dealerLabels) {
    at =
      delivered.length > 0 && delivered.length === orders.length
        ? 5
        : orders.length
          ? 4
          : orderHistory.some((o) => o.status !== "Đã hủy") || agreed
            ? 3
            : quotes.length || step >= 5
              ? 2
              : step >= 2
                ? 1
                : d
                  ? 0
                  : -1;
  }
  if (route === homeLabels) {
    // Never infer permission to transfer contact data from a generic website opt-in.
    const called = done.some((a) => a.group === "Cuộc gọi");
    at = called ? 2 : d || link ? 1 : 0;
  }
  return {
    sale: { labels: route, at },
    buyer: { labels: buyerLabels, at: buyer },
    marketing: {
      labels: marketingLabels,
      at: link ? marketingStep(db, link) : -1,
    },
    link,
    orders,
    sent,
    quotes,
    orderHistory,
    activities,
  };
}

// Resolve again in the visible data. A stale link must never bring another deal's tasks.
export function focusOf(db: DB, customer: Row, selected: Row, today: string) {
  const deal = customerDeals(db, customer).find((d) => d.id === selected.id);
  if (!deal) return;
  const f = dealFigures(db, deal, today);
  const deadline =
    f.open && f.limit ? plus(deal.entered ?? deal.date, f.limit) : undefined;
  const tasks = recordsOf(db, customer, "activity")
    .filter((a) => a.deal === deal.id && isOpenTask(a))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.time ?? "").localeCompare(b.time ?? "") ||
        a.id.localeCompare(b.id),
    );
  return {
    deadline,
    overdueDays: deadline ? Math.max(0, days(deadline, today)) : 0,
    meeting: f.open ? deal.next : undefined,
    late: tasks.filter((a) => a.date < today),
    next: tasks.find((a) => a.date >= today),
  };
}

export type AlertItem = {
  row: Row;
  title: string;
  label: string;
  due?: string;
  late: boolean;
  create?: boolean;
};
export function attention(db: DB, c: Row, today: string, d?: Row) {
  const items: AlertItem[] = [];
  if (
    db[c.id]?.kind !== "customer" ||
    (d && !customerDeals(db, c).some((x) => x.id === d.id))
  )
    return items;
  function add(
    row: Row,
    title: string,
    label: string,
    due?: string,
    create = false,
  ) {
    items.push({ row, title, label, due, create, late: !!due && due < today });
  }
  const tasks = recordsOf(db, c, "activity").filter(
    (a) => !d || a.deal === d.id,
  );
  for (const a of tasks)
    if (isOpenTask(a) && a.date < today)
      add(a, "Công việc quá hạn", "Xem việc", a.date);
  const quotes = recordsOf(db, c, "quote").filter((q) => !d || q.deal === d.id);
  for (const q of quotes)
    if (q.status === "Đã gửi" && q.sent)
      add(q, "Báo giá chờ phản hồi", "Xem báo giá", q.until);
  for (const deal of d ? [d] : customerDeals(db, c)) {
    const f = dealFigures(db, deal, today);
    if (f.slow && f.limit)
      add(
        deal,
        "Cơ hội quá hạn bước",
        "Xem cơ hội",
        plus(deal.entered ?? deal.date, f.limit),
      );
    if (f.late) add(deal, "Quá hẹn với khách", "Xem cơ hội", deal.next);
    if (needsActivity(db, deal, today))
      add(deal, "Chưa có lịch chăm sóc", "Tạo việc", deal.next, true);
  }
  const orders = figuresOf(db, c, today).sold.filter(
    (o) => !d || o.deal === d.id,
  );
  for (const o of orders) {
    if (o.deadline && o.deadline < today && o.status !== "Đã giao")
      add(o, "Đơn hàng chậm giao", "Xem đơn", o.deadline);
    const first = dues(o)
      .filter((x) => x.amount > 0 && x.date < today)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    if (first) add(o, "Công nợ quá hạn", "Xem công nợ", first.date);
  }
  if (c.active && !c.mergedInto) {
    if (customerChecks(db, c).length)
      add(c, "Hồ sơ thiếu thông tin hoặc cần kiểm tra", "Kiểm tra");
    const f = figuresOf(db, c, today);
    if (f.next && f.next <= today)
      add(c, "Khách đến kỳ mua lại", "Lên lịch", f.next, true);
    if (
      !orders.length &&
      !quotes.some((q) => q.sent) &&
      !tasks.some((a) => a.status === "Hoàn thành") &&
      !relatedLeads(db, c, d).some((l) => l.web?.responded) &&
      !(d ? [d] : customerDeals(db, c)).some((x) => (x.step ?? 1) > 1)
    )
      add(d ?? c, "Chưa ghi nhận liên hệ", "Tạo việc", d?.next, true);
  }
  return items.sort(
    (a, b) =>
      Number(b.late) - Number(a.late) ||
      (a.due ?? "9999").localeCompare(b.due ?? "9999"),
  );
}

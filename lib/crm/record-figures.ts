// Read-only figures behind the contact, deal, quote and order pages.
// Orders and debt belong to a company, so a contact only owns interactions.
import { isOpenTask, list, type DB, type Row } from "./sales-model";
import {
  days,
  debt,
  dues,
  netTotal,
  paid,
  quantity,
  resolveCustomer,
  sum,
  total,
  totals,
} from "./sales-calc";

const moment = (a: Row) => a.date + (a.time ?? "");
const finished = (a: Row) => a.status === "Hoàn thành";

export function contactFigures(db: DB, row: Row, today: string) {
  const company = resolveCustomer(db, row.customer ?? "");
  const all = list(db, "activity")
    .filter(
      (a) =>
        a.contact === row.id ||
        (!!company && resolveCustomer(db, a.customer ?? "") === company),
    )
    .sort((a, b) => moment(b).localeCompare(moment(a)));
  const own = all.filter((a) => a.contact === row.id && a.status !== "Đã hủy"),
    // A result dated ahead of today is not a past conversation.
    last = own.find((a) => finished(a) && a.date <= today),
    next = own.filter(isOpenTask).at(-1);
  return {
    own,
    others: all.filter((a) => a.contact !== row.id),
    calls: own.filter((a) => a.group === "Cuộc gọi").length,
    meets: own.filter((a) => a.group === "Lịch hẹn").length,
    last,
    idle: last && days(last.date, today),
    next,
    late: !!next && next.date < today,
  };
}

export function dealFigures(db: DB, row: Row, today: string) {
  const step = row.step ?? 1,
    value = total(row),
    open = row.status === "Đang mở",
    odds = db.settings?.odds?.[step - 1] ?? 0,
    limit = db.settings?.deadlines?.[step - 1],
    waited = Math.max(0, days(row.entered ?? row.date, today));
  return {
    step,
    value,
    open,
    odds,
    forecast: open ? Math.round((value * odds) / 100) : 0,
    limit,
    waited,
    slow: open && !!limit && waited > limit,
    late: open && !!row.next && row.next < today,
  };
}

export function quoteFigures(db: DB, row: Row, today: string) {
  const versions = list(db, "quote")
      .filter((q) => q.series === row.series)
      .sort((a, b) => (a.version ?? 1) - (b.version ?? 1)),
    before = versions
      .filter((q) => (q.version ?? 1) < (row.version ?? 1))
      .at(-1);
  const money = totals(row.lines ?? [], row.discount);
  return {
    value: money.amount,
    rate: money.rate,
    cut: money.extra,
    left: row.until ? days(today, row.until) : undefined,
    versions: versions.length,
    change: before && money.amount - total(before),
    before,
  };
}

export function orderFigures(row: Row, today: string) {
  const value = netTotal(row),
    lines = row.lines ?? [],
    parts = totals(lines, row.discount),
    // By value: quantities of different units cannot be added together.
    sent = sum(parts.breakdown, (x) => x.amount)
      ? sum(
          parts.breakdown.map((x, i) => ({ x, l: lines[i] })),
          ({ x, l }) =>
            (x.amount * Math.min(l.delivered, quantity(l))) / quantity(l),
        ) / sum(parts.breakdown, (x) => x.amount)
      : 0;
  const plan = dues(row);
  return {
    value,
    paid: paid(row),
    debt: debt(row),
    late: sum(
      plan.filter((d) => d.date < today),
      (d) => d.amount,
    ),
    plan,
    paidShare: value > 0 ? Math.min(1, Math.max(0, paid(row) / value)) : 0,
    sentShare: sent,
  };
}

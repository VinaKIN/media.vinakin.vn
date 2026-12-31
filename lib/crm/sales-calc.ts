import {
  type DB,
  type Row,
  type Line,
  type Item,
  type Role,
  lineSchema,
  isOpenTask,
  list,
  rankScopes,
  warehouses,
} from "./sales-model";
import { reps } from "./presentation";
const dayMs = 86400000;
export const localDay = (instant: string) =>
  new Date(Date.parse(instant) + 7 * 3600000).toISOString().slice(0, 10);
export const plus = (day: string, n: number) =>
  new Date(Date.parse(day) + n * dayMs).toISOString().slice(0, 10);
export const days = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / dayMs);
export const vi = (d?: string) =>
  d ? d.slice(0, 10).split("-").reverse().join("/") : "—";
export const num = (n: number) =>
  n.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
export const cash = (n: number) => num(n) + " đ";
export const short = (n: number) =>
  Math.abs(n) >= 1e9
    ? num(n / 1e9) + " tỷ"
    : Math.abs(n) >= 1e6
      ? num(n / 1e6) + " triệu"
      : cash(n);
export const sum = <T>(rows: T[], f: (r: T) => number) =>
  rows.reduce((s, r) => s + f(r), 0);
export function ensure(value: unknown, msg: string): asserts value {
  if (!value) throw Error(msg);
}
export function area(width: number, height: number, qty: number, minimum = 0) {
  const single = Math.round((width * height) / 10000);
  return {
    actual: single * qty,
    billed: Math.max(single, minimum) * qty,
    minimum: single < minimum,
  };
}
export function quantity(l: Line) {
  return l.width
    ? area(l.width, l.height, l.qty, l.minimum).billed / 100
    : l.bar
      ? // Bars sold by the metre: length of one bar times the number of bars.
        Math.round((l.bar * l.qty) / 10) / 100
      : l.qty;
}
export const dealLane = (step: number) =>
  Math.min(3, Math.floor((step - 1) / 2));
export const trialPoints = (value: number) => Math.floor(value / 100000);
export const trialDiscount = (value: number, base: number) =>
  Math.round(value * (base >= 5e8 ? 0.02 : base >= 1e8 ? 0.01 : 0));
export const adjustedPrice = (price: number, pct: number) =>
  Math.round((price * (100 + pct)) / 100);
export const mul = (a: number, b: number) => Math.round(a * b);
export function totals(lines: Line[], discount = 0) {
  const gross = lines.map((l) => mul(quantity(l), l.price));
  const nets = gross.map(
    (n, i) => n - Math.round((n * lines[i].discount) / 100),
  );
  const subtotal = sum(nets, (n) => n),
    cut = Math.round((subtotal * discount) / 100);
  ensure(
    Number.isSafeInteger(subtotal) && subtotal >= 0,
    "Số tiền vượt giới hạn.",
  );
  const portions = nets.map((n, i) => {
    const v = BigInt(n) * BigInt(cut),
      d = BigInt(subtotal || 1);
    return { i, value: Number(v / d), rest: Number(v % d) };
  });
  const missing = cut - sum(portions, (p) => p.value);
  [...portions]
    .sort((a, b) => b.rest - a.rest || a.i - b.i)
    .slice(0, missing)
    .forEach((p) => p.value++);
  const breakdown = lines.map((l, i) => {
    const net = nets[i] - portions[i].value,
      tax = Math.round((net * l.vat) / 100);
    return { net, tax, amount: net + tax, cut: portions[i].value };
  });
  const net = subtotal - cut,
    tax = sum(breakdown, (x) => x.tax),
    standard = sum(lines, (l) => mul(quantity(l), l.base)),
    catalog = sum(lines, (l) => mul(quantity(l), l.list));
  ensure(Number.isSafeInteger(net + tax), "Số tiền vượt giới hạn.");
  return {
    catalog,
    standard,
    net,
    tax,
    amount: net + tax,
    policy: catalog - standard,
    extra: standard - net,
    rate: standard ? ((standard - net) * 100) / standard : 0,
    breakdown,
  };
}
export const total = (r: Row) =>
  r.lines?.length ? totals(r.lines, r.discount).amount : (r.amount ?? 0);
export const confirmed = (r: Row) =>
  r.kind === "order" &&
  ["Đã xác nhận", "Đang giao", "Giao một phần", "Đã giao"].includes(r.status);
const within = (date: string, from: string, to: string) =>
  date >= from && date <= to;
export const returned = (r: Row) => sum(r.returns ?? [], (x) => x.amount);
export const netTotal = (r: Row) => total(r) - returned(r);
// Money actually collected: receipts minus refunds, each on its own date.
export const paid = (r: Row, from = "", to = "9999") =>
  sum(r.payments ?? [], (p) =>
    !p.void && within(p.date, from, to) ? p.amount : 0,
  ) - sum(r.refunds ?? [], (p) => (within(p.date, from, to) ? p.amount : 0));
export const debt = (r: Row) =>
  confirmed(r) ? Math.max(0, netTotal(r) - paid(r)) : 0;
export const overpaid = (r: Row) =>
  confirmed(r) ? Math.max(0, paid(r) - netTotal(r)) : 0;
// Recognised sales never rewrite an earlier month: a return approved after
// recognition is a negative entry on its approval date.
export function saleEntries(r: Row) {
  if (!r.recorded) return [];
  const later = r.returns?.filter((x) => x.booked) ?? [];
  const before = sum(r.returns ?? [], (x) => (x.booked ? 0 : x.amount));
  return [
    { date: r.recorded, amount: total(r) - before },
    ...later.map((x) => ({ date: x.date, amount: -x.amount })),
  ];
}
export const saleValue = (r: Row, from = "", to = "9999") =>
  sum(saleEntries(r), (e) => (within(e.date, from, to) ? e.amount : 0));
// The same entries split by order line, for product and category figures.
export function saleLines(r: Row, from = "", to = "9999") {
  if (!r.recorded) return [];
  const early = (r.returns ?? [])
    .filter((x) => !x.booked)
    .flatMap((x) => x.items);
  const sold = totals(r.lines ?? [], r.discount).breakdown.map((l, index) => ({
    date: r.recorded!,
    index,
    amount:
      l.amount -
      sum(
        early.filter((x) => x.index === index),
        (x) => x.value,
      ),
  }));
  const back = (r.returns ?? [])
    .filter((x) => x.booked)
    .flatMap((x) =>
      x.items.map((i) => ({
        date: x.date,
        index: i.index,
        amount: -i.value,
      })),
    );
  return [...sold, ...back].filter((e) => within(e.date, from, to));
}
export const productSales = (r: Row, codes: string[], from = "", to = "9999") =>
  sum(saleLines(r, from, to), (e) =>
    codes.includes(r.lines![e.index].sku) ? e.amount : 0,
  );
// Older schedules allocated the gross order. New promises split only the
// previously unscheduled balance. Replaying the cut-offs also handles a void.
function instalments(r: Row) {
  const offsets = new Map(r.scheduleOffsets?.map(p => [p.index, p]));
  const schedule = (r.schedule ?? []).map((p, i) => ({ ...p, ...offsets.get(i) }));
  const legacy = schedule.filter(p => p.paidBefore === undefined);
  const rest = { date: r.due ?? r.date, amount: total(r) - sum(legacy, p => p.amount) };
  const plan = [...legacy.map(p => ({ date: p.date, amount: p.amount })), rest];
  const received = paid(r), back = returned(r);
  let applied = 0, credited = 0;
  function settle(paidTo: number, returnedTo: number) {
    plan.sort((a, b) => a.date.localeCompare(b.date));
    // Returns reduce the latest unpaid instalments first.
    for (let i = plan.length - 1; i >= 0 && credited < returnedTo; i--) {
      const cut = Math.min(plan[i].amount, returnedTo - credited);
      plan[i].amount -= cut;
      credited += cut;
    }
    for (const p of plan) {
      if (applied >= paidTo) break;
      const used = Math.min(p.amount, paidTo - applied);
      p.amount -= used;
      applied += used;
    }
  }
  for (const p of schedule) {
    if (p.paidBefore === undefined) continue;
    settle(Math.min(received, p.paidBefore), Math.min(back, p.returnedBefore ?? 0));
    const amount = Math.min(p.amount, rest.amount);
    rest.amount -= amount;
    plan.splice(plan.indexOf(rest), 0, { date: p.date, amount });
  }
  settle(received, back);
  return { available: rest.amount, due: plan.filter(p => p.amount > 0) };
}
export const availableToPlan = (r: Row) =>
  confirmed(r) ? instalments(r).available : 0;
export function dues(r: Row) {
  return confirmed(r) ? instalments(r).due : [];
}
export function ages(orders: Row[], today: string) {
  const buckets = [0, 0, 0, 0, 0];
  for (const p of orders.flatMap(dues)) {
    const n = days(p.date, today);
    buckets[n <= 0 ? 0 : n <= 30 ? 1 : n <= 60 ? 2 : n <= 90 ? 3 : 4] +=
      p.amount;
  }
  return buckets;
}
export function stats(orders: Row[], from: string, to: string, today: string) {
  const all = orders.filter(confirmed),
    placed = all.filter((o) => o.date >= from && o.date <= to),
    booked = all.filter((o) =>
      saleEntries(o).some((e) => within(e.date, from, to)),
    );
  const outstanding = sum(placed, debt);
  return {
    sales: sum(booked, (o) => saleValue(o, from, to)),
    count: placed.length,
    ordered: sum(placed, total),
    paid: sum(all, (o) => paid(o, from, to)),
    debt: outstanding,
    late: outstanding - ages(placed, today)[0],
    placed,
    booked,
  };
}
export function pipeline(deals: Row[], config: Row) {
  const active = deals.filter((r) => r.status === "Đang mở"),
    won = deals.filter((r) => r.status === "Thắng").length,
    closed = won + deals.filter((r) => r.status === "Thua").length;
  return {
    active,
    potential: sum(active, total),
    forecast: sum(active, (r) =>
      Math.round((total(r) * (config.odds?.[(r.step ?? 1) - 1] ?? 0)) / 100),
    ),
    win: closed ? num((100 * won) / closed) + "%" : "Chưa đủ dữ liệu",
  };
}
// A quote stands this many days (Q38).
export const quoteDays = 15;
export function approvals(rate: number, limits: NonNullable<Row["limits"]>) {
  const queue: Exclude<Role, "dealer">[] = [];
  // Amounts are whole đồng, so a cut of exactly the limit may read a hair above it.
  rate = Math.round(rate * 100) / 100;
  if (rate > (limits.manager ?? 0)) queue.push("manager");
  if (limits.director !== null && rate > limits.director)
    queue.push("director");
  return queue;
}
export function descendants(db: DB, root: string) {
  const ids = new Set([root]);
  for (let i = 0; i < 3; i++)
    for (const c of list(db, "category"))
      if (c.parent && ids.has(c.parent)) ids.add(c.id);
  return ids;
}
export const tariff = (p: Row, day: string) =>
  p.prices
    ?.filter((v) => v.from <= day)
    .sort((a, b) => b.from.localeCompare(a.from))[0];
export function price(p: Row, group: string, day: string) {
  const t = tariff(p, day);
  ensure(t, "Chưa có giá có hiệu lực cho " + p.id);
  const custom =
    group === "Đại lý"
      ? t.dealer
      : group === "Nhà thầu"
        ? t.builder
        : ["Chủ đầu tư", "Dự án"].includes(group)
          ? t.project
          : undefined;
  return {
    unit: custom ?? t.price,
    why: custom === undefined ? "Niêm yết" : "Giá " + group,
  };
}
export function makeLine(
  p: Row,
  qty: number,
  day: string,
  width = 0,
  height = 0,
) {
  const base = price(p, "", day).unit;
  return lineSchema.parse({
    sku: p.id,
    qty,
    price: base,
    list: base,
    base,
    vat: p.tax ?? 8,
    width,
    height,
    minimum: p.minimum ?? 0,
    parts: p.parts ?? [],
    ...(p.bar && { bar: p.bar }),
  });
}
// The rank a dealer holds today, from the closed periods alone.
export function dealerRank(db: DB, id: string, today: string, brand = "") {
  let held = 0;
  for (const c of list(db, "closing").sort((a, b) =>
    (a.until ?? "").localeCompare(b.until ?? ""),
  )) {
    const x = c.ranks?.find((r) => r.customer === id && r.brand === brand);
    if (x) held = x.from && x.from > today ? x.before : x.rank;
  }
  return held;
}
export function reprice(db: DB, lines: Line[], customer: string, day: string) {
  const group = db[customer]?.group ?? "";
  const units = lines.map((l) => price(db[l.sku], group, day));
  const rules = list(db, "policy")
    .filter(
      (r) =>
        r.active &&
        (!r.group || r.group === group) &&
        // Prices by rank stay off until the director turns them on.
        (!r.rank || !!db.settings?.tiers?.apply) &&
        (!r.from || r.from <= day) &&
        (!r.until || day <= r.until),
    )
    .sort(
      (a, b) =>
        (b.priority ?? 0) - (a.priority ?? 0) ||
        (b.discount ?? 0) - (a.discount ?? 0),
    );
  const valid = rules
    .map((r) => {
      const categories = r.parent ? descendants(db, r.parent) : null;
      const applicable = lines.filter(
        (l) =>
          (!r.rank ||
            dealerRank(
              db,
              customer,
              day,
              db.settings.tiers!.scope === rankScopes[0]
                ? ""
                : (db[l.sku].brand ?? ""),
            ) >= r.rank) &&
          (!r.sku || r.sku === l.sku) &&
          (!categories || categories.has(db[l.sku].parent ?? "")),
      );
      return { r, applicable };
    })
    .filter(
      ({ r, applicable: a }) =>
        sum(a, quantity) >= (r.minQty ?? 0) &&
        sum(a, (l) => mul(quantity(l), units[lines.indexOf(l)].unit)) >=
          (r.threshold ?? 0),
    );
  return lines.map((l, i) => {
    const item = db[l.sku],
      u = units[i],
      r = valid.find((x) => x.applicable.includes(l))?.r;
    const base = Math.round((u.unit * (100 - (r?.discount ?? 0))) / 100);
    return {
      ...l,
      list: u.unit,
      base,
      price: l.price === l.base ? base : l.price,
      // A gift keeps its standard price on file, so approval still sees it.
      ...(l.gift && { discount: 100 }),
      policy: r?.id ?? "",
      why: u.why + (r ? " · " + r.name + " −" + r.discount + "%" : ""),
      minimum: item.minimum ?? 0,
      parts: item.parts ?? [],
    };
  });
}
// Lines saved before the code was kept only name the policy in their note.
export const usesPolicy = (l: Line, r: Row) =>
  l.policy ? l.policy === r.id : l.why.includes(" · " + r.name + " −");
export const policyCut = (l: Line) => mul(quantity(l), l.list - l.base);
export function components(l: Line) {
  return l.parts.length ? l.parts : [{ sku: l.sku, qty: 1 }];
}
export function inventory(db: DB) {
  type Stock = {
    actual: number;
    held: number;
    available: number;
    defective?: number;
    shortage?: number;
    orders: Record<string, number>;
  };
  const bins = new Map<string, Stock>();
  function get(sku: string, wh: string) {
    const key = sku + "|" + wh;
    let s = bins.get(key);
    if (!s) {
      s = { actual: 0, held: 0, available: 0, orders: {} };
      bins.set(key, s);
    }
    return s;
  }
  for (const m of list(db, "movement")) {
    const s = get(m.sku!, m.warehouse!);
    s.actual += m.qty ?? 0;
    if (m.to) get(m.sku!, m.to).actual -= m.qty ?? 0;
  }
  for (const o of list(db, "order")
    .filter(confirmed)
    .sort((a, b) => (a.reservation ?? 0) - (b.reservation ?? 0)))
    for (const l of o.lines ?? [])
      for (const c of components(l)) {
        if (db[c.sku]?.nature !== "Hàng hóa") continue;
        const s = get(c.sku, o.warehouse!),
          n = (quantity(l) - l.delivered) * c.qty;
        s.actual -= l.delivered * c.qty;
        s.held += n;
        if (n > 0) s.orders[o.id] = (s.orders[o.id] ?? 0) + n;
      }
  // Received returns: sellable goods go back to stock, faulty ones are kept apart.
  for (const o of list(db, "order"))
    for (const x of o.restock ?? []) {
      const s = get(x.sku, o.warehouse!);
      if (x.defect) s.defective = (s.defective ?? 0) + x.qty;
      else s.actual += x.qty;
    }
  // Allocate only physical stock, in confirmation order. Outstanding quantities
  // with an ETA consume subsequent receipts before they become available.
  for (const bin of bins.values()) {
    const demand = bin.held;
    bin.held = 0;
    for (const [id, n] of Object.entries(bin.orders)) {
      const reserved = Math.max(0, Math.min(n, bin.actual - bin.held));
      bin.orders[id] = reserved;
      bin.held += reserved;
    }
    bin.shortage = Math.max(0, demand - bin.held);
  }
  function stock(sku: string, wh = ""): Stock {
    if (!wh) {
      const all = warehouses.map((w) => stock(sku, w));
      return {
        actual: sum(all, (s) => s.actual),
        held: sum(all, (s) => s.held),
        available: sum(all, (s) => s.available),
        shortage: sum(all, (s) => s.shortage ?? 0),
        defective: sum(all, (s) => s.defective ?? 0),
        orders: Object.assign({}, ...all.map((s) => s.orders)),
      };
    }
    const p = db[sku];
    if (p?.nature === "Combo" && p.parts?.length) {
      const available = Math.min(
        ...p.parts.map((c) =>
          Math.floor((get(c.sku, wh).actual - get(c.sku, wh).held) / c.qty),
        ),
      );
      return { available, actual: available, held: 0, orders: {} };
    }
    const s = get(sku, wh);
    return { ...s, available: Math.round((s.actual - s.held) * 100) / 100 };
  }
  return stock;
}
export const csv = (rows: string[][]) =>
  "\uFEFF" +
  rows
    .map((r) =>
      r
        .map(
          (v) =>
            '"' +
            (/^[\s\u0000-\u001f]*[=+@-]/.test(v) ? "'" : "") +
            v.replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");

const shares = [18, 15, 14, 13];
export const employeeShare = (index: number) => shares[index] / 60 || 0;
// One target shared out by the usual ratio in whole millions. The last person
// takes the remainder, so the parts always add up to the target.
export function splitGoal(goal: number) {
  let weight = 0,
    given = 0;
  return shares.map((share, i) => {
    weight += share;
    const upTo =
      i === shares.length - 1
        ? goal
        : Math.min(goal, Math.round((goal * weight) / 60 / 1e6) * 1e6);
    const part = upTo - given;
    given = upTo;
    return part;
  });
}
// Twelve monthly targets of the company, or of one person.
export function goalsFor(config: Row, rep?: string): number[] {
  const goals = config.goals ?? Array<number>(12).fill(0);
  if (rep === undefined) return goals;
  return (
    config.repGoals?.[rep] ??
    goals.map((goal) => splitGoal(goal)[reps.indexOf(rep)] ?? 0)
  );
}
export function productValue(r: Row, codes: string[]) {
  const lines = r.lines ?? [];
  const { breakdown } = totals(lines, r.discount);
  return breakdown.reduce(
    (total, line, i) =>
      codes.includes(lines[i].sku) ? total + line.amount : total,
    0,
  );
}
export function retailValue(db: DB, r: Row, day: string) {
  return sum(r.parts ?? [], (p) =>
    mul(p.qty, tariff(db[p.sku], day)?.price ?? 0),
  );
}
function validDay(d: string) {
  return (
    /^20\d\d-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    plus(d, 0) === d
  );
}
export function period(today: string, p: Record<string, string>) {
  const key = p.period || "Tháng",
    year = today.slice(0, 4),
    month = Number(today.slice(5, 7));
  let from = today.slice(0, 8) + "01",
    to = today;
  if (key === "Hôm nay") from = today;
  if (key === "Tuần")
    from = plus(today, -((new Date(today).getUTCDay() + 6) % 7));
  if (key === "Quý")
    from =
      year +
      "-" +
      String(Math.floor((month - 1) / 3) * 3 + 1).padStart(2, "0") +
      "-01";
  if (key === "Năm") from = year + "-01-01";
  if (key === "Tùy chọn") {
    if (validDay(p.start)) from = p.start;
    if (validDay(p.end)) to = p.end;
  }
  return { from, to, key };
}
// Compare month, quarter and year to the matching elapsed part of the prior period.
// A custom range uses the same number of days immediately before its start.
export function cumulative(
  orders: Row[],
  from: string,
  to: string,
  key: string,
) {
  if (to < from) return [];
  const length = days(from, to) + 1,
    months = key === "Năm" ? 12 : key === "Quý" ? 3 : key === "Tháng" ? 1 : 0;
  const prev = new Date(from);
  if (months) prev.setUTCMonth(prev.getUTCMonth() - months);
  else prev.setUTCDate(prev.getUTCDate() - (key === "Tuần" ? 7 : length));
  const start = prev.toISOString().slice(0, 10);
  const rows = orders.filter((r) => confirmed(r) && r.recorded);
  const step = Math.max(1, Math.ceil(length / 6));
  const upto = (a: string, b: string) => sum(rows, (r) => saleValue(r, a, b));
  return Array.from({ length: Math.ceil(length / step) }, (_, i) => {
    const offset = Math.min(length, (i + 1) * step) - 1;
    const end = plus(from, offset),
      prior = plus(start, Math.min(offset, days(start, from) - 1));
    return {
      end,
      prior,
      sales: upto(from, end),
      previous: start < "2026-01-01" ? null : upto(start, prior),
    };
  });
}
export const ratio = (a: number, b: number) =>
  b ? num((100 * a) / b) + "%" : "Chưa đủ dữ liệu";
export const monthKey = (i: number) => "2026-" + String(i + 1).padStart(2, "0");
export function monthlyStats(rows: Row[], goals: number[], today: string) {
  return Array.from({ length: 12 }, (_, i) => {
    const key = monthKey(i);
    return {
      month: key,
      goal: goals[i] ?? 0,
      ...stats(rows, key, key + "-31", today),
    };
  });
}
export const datedGoal = (goals: number[], from: string, to: string) =>
  sum(
    goals.map((goal, i) => ({ goal, key: monthKey(i) })),
    (x) => (x.key >= from.slice(0, 7) && x.key <= to.slice(0, 7) ? x.goal : 0),
  );
export function needsActivity(db: DB, deal: Row, today: string) {
  return (
    deal.kind === "deal" &&
    deal.status === "Đang mở" &&
    !!deal.rep &&
    !list(db, "activity").some(
      (a) =>
        a.customer === deal.customer &&
        a.deal === deal.id &&
        isOpenTask(a) &&
        a.date >= today,
    )
  );
}
export function signals(
  db: DB,
  today: string,
  stock: ReturnType<typeof inventory>,
) {
  const result: {
    id: string;
    record: Row;
    title: string;
    info: string;
    priority: string;
  }[] = [];
  function push(record: Row, title: string, info: string, priority = "Cao") {
    result.push({ id: record.id + "-" + title, record, title, info, priority });
  }
  for (const r of list(db, "order")) {
    const late = sum(
      dues(r).filter((x) => x.date < today),
      (x) => x.amount,
    );
    if (late) push(r, "Công nợ quá hạn", cash(late) + " cần thu", "Khẩn");
  }
  for (const r of list(db, "deal")) {
    if (needsActivity(db, r, today))
      push(r, "Chưa có việc sắp tới", "Đặt lịch chăm sóc tiếp theo");
    const n = days(r.entered ?? r.date, today),
      limit = db.settings.deadlines?.[(r.step ?? 1) - 1] ?? 0;
    if (r.status === "Đang mở" && n > limit)
      push(
        r,
        "Cơ hội đứng lâu",
        n + " ngày tại bước " + r.step + " · hạn " + limit + " ngày",
      );
  }
  for (const r of list(db, "quote")) {
    if (r.status === "Đã gửi" && r.sent && days(r.sent, today) > 5)
      push(
        r,
        "Báo giá chờ phản hồi",
        days(r.sent, today) + " ngày chưa phản hồi",
      );
    const pct = totals(r.lines ?? [], r.discount).rate;
    if (r.status === "Chờ duyệt" && pct > (r.limits?.manager ?? 0))
      push(r, "Kiểm tra chiết khấu", num(pct) + "% ngoài giá chuẩn");
  }
  for (const r of list(db, "product"))
    if (
      r.active &&
      r.nature === "Hàng hóa" &&
      stock(r.id).available < (r.minStock ?? 0)
    )
      push(
        r,
        "Tồn thấp",
        num(stock(r.id).available) + " / " + r.minStock + " " + r.unit,
      );
  // Read the orders once: with thousands of customers, once each is too slow.
  const bought = new Map<string, string>();
  for (const o of list(db, "order"))
    if (o.customer && confirmed(o) && o.date > (bought.get(o.customer) ?? ""))
      bought.set(o.customer, o.date);
  for (const r of list(db, "customer")) {
    const last = bought.get(r.id);
    if (last && days(last, today) >= 60)
      push(
        r,
        "Đến kỳ chăm sóc",
        days(last, today) + " ngày từ lần mua cuối",
        "Vừa",
      );
  }
  return result;
}

// Every delivery has a stable code. Delivered quantities without a shipment
// record (seed and older saves) count as one delivery on the order date.
export function deliveries(r: Row) {
  const logged = (r.shipments ?? []).map((s, i) => ({
    ...s,
    code: s.code ?? "PG-" + r.id + "-" + (i + 1),
  }));
  const implied = (r.lines ?? []).flatMap((l, index) => {
    const qty =
      l.delivered -
      sum(
        logged.filter((s) => s.index === index),
        (s) => s.qty,
      );
    return qty > 0.001
      ? [
          {
            date: r.date,
            index,
            qty,
            code: "PG-" + r.id + "-0",
            months: undefined as number | undefined,
          },
        ]
      : [];
  });
  return [...implied, ...logged];
}
// Cumulative rounding: returning everything gives back exactly the line amount.
export function returnValue(
  order: Row,
  previous: Item[],
  index: number,
  qty: number,
) {
  const amount = totals(order.lines!, order.discount).breakdown[index].amount;
  const before = previous.filter((x) => x.index === index);
  const count = sum(before, (x) => x.qty) + qty;
  return (
    Math.round((amount * count) / quantity(order.lines![index])) -
    sum(before, (x) => x.value)
  );
}
export function warrantyEnd(from: string, months: number) {
  const d = new Date(from),
    day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months, 1);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}
export function buyingCycle(dates: string[]) {
  const unique = [...new Set(dates)].sort();
  if (unique.length < 2) return null;
  const first = unique[0],
    last = unique[unique.length - 1],
    every = Math.round(days(first, last) / (unique.length - 1));
  return { first, last, every, next: plus(last, every) };
}
export function resolveCustomer(db: DB, id: string) {
  const seen = new Set<string>();
  while (db[id]?.mergedInto && !seen.has(id)) {
    seen.add(id);
    id = db[id].mergedInto!;
  }
  return id;
}

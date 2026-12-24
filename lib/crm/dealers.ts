// Dealers are the customers of the group "Đại lý". Their rank is read from the
// closed periods, never from a running total, so a new level cannot rewrite it.
import {
  list,
  rankScopes,
  salesBrands,
  type DB,
  type Role,
  type Row,
} from "./sales-model";
import {
  confirmed,
  dealerRank,
  plus,
  price,
  quantity,
  resolveCustomer,
  saleLines,
  sum,
} from "./sales-calc";
import {
  close,
  demoPolicy,
  keepPlan,
  momentum,
  noticeFor,
  policyAt,
  revenue,
  standing,
  tiers as rankNames,
  type Entry,
  type Rank,
} from "../web/tier";

export const dealerTab = "Đại lý",
  rankTab = "Hạng đại lý";
export { rankNames };
export const dealerGroup = "Đại lý";
export const defaultTiers: NonNullable<Row["tiers"]> = {
  scope: rankScopes[1],
  grace: 0,
  growth: 20,
  active: 2,
  share: null,
  apply: false,
  history: [{ from: demoPolicy.from, levels: demoPolicy.levels }],
  perks: [
    "Ưu tiên giữ hàng 3 ngày",
    "Ưu tiên giữ hàng 7 ngày, hỗ trợ mẫu trưng bày",
    "Ưu tiên giữ hàng 14 ngày, hỗ trợ mẫu trưng bày và đào tạo tại chỗ",
  ],
};
export const tiersOf = (db: DB) => db.settings?.tiers ?? defaultTiers;
export const isDealer = (r?: Row) =>
  r?.kind === "customer" && r.group === dealerGroup && !r.mergedInto;
export const dealersOf = (db: DB) => list(db, "customer").filter(isDealer);
export const profileOf = (r: Row): NonNullable<Row["dealer"]> =>
  r.dealer ?? {
    code: "ĐL-" + r.id,
    area: r.city ?? "",
    joined: r.date,
    state: "Đang hợp tác",
    accounts: [],
  };
export const levelsAt = (db: DB, day: string) =>
  policyAt(tiersOf(db).history, day).levels;

// Recognised sales less approved returns, one entry per order line. The orders
// are read once; ask the result for as many dealers and brands as needed.
export function bookOf(db: DB) {
  const book = new Map<string, Entry[]>();
  for (const o of list(db, "order")) {
    if (!confirmed(o)) continue;
    const id = resolveCustomer(db, o.customer ?? ""),
      entries = saleLines(o).map((e) => ({
        date: e.date,
        amount: e.amount,
        brand: db[o.lines![e.index].sku]?.brand ?? "",
        keep: !!db[o.lines![e.index].sku]?.keep,
      }));
    if (entries.length) book.set(id, [...(book.get(id) ?? []), ...entries]);
  }
  return (id: string, brand = "") => {
    const all = book.get(id) ?? [];
    return brand ? all.filter((e) => e.brand === brand) : all;
  };
}
export type Book = ReturnType<typeof bookOf>;
// The brands a rank is worked out for: all together, or one by one.
export const brandsOf = (db: DB) =>
  tiersOf(db).scope === rankScopes[0] ? [""] : salesBrands;

export function dealerFigures(
  db: DB,
  r: Row,
  today: string,
  brand = "",
  book = bookOf(db),
) {
  const rules = tiersOf(db),
    levels = levelsAt(db, today),
    all = book(r.id),
    entries = book(r.id, brand),
    approved = dealerRank(db, r.id, today, brand) as Rank,
    s = standing(entries, today, levels, 90, approved),
    pace = momentum(entries, today, rules.growth / 100, rules.active);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(today.slice(0, 7) + "-01");
    d.setUTCMonth(d.getUTCMonth() - 11 + i);
    const month = d.toISOString().slice(0, 7);
    return {
      month,
      amount: sum(
        entries.filter((e) => e.date.startsWith(month)),
        (e) => e.amount,
      ),
    };
  });
  return {
    ...s,
    approved,
    pace,
    months,
    // Falls below the level it stands on within 90 days without a new order.
    falling: s.lowestRank < s.hold,
    // The approved rank itself is at stake, not only a level still to be closed.
    losing: s.lowestRank < approved,
    brands: salesBrands
      .map((name) => ({
        name,
        amount: revenue(
          all.filter((e) => e.brand === name),
          today,
        ),
      }))
      .filter((b) => !brand || b.name === brand),
  };
}
export type DealerFigures = ReturnType<typeof dealerFigures>;
// One dealer as the screens show it: the total, and each brand that is ranked.
export function dealerView(db: DB, r: Row, today: string, book: Book) {
  const total = dealerFigures(db, r, today, "", book),
    parts = brandsOf(db).map((brand) => ({
      brand,
      ...(brand ? dealerFigures(db, r, today, brand, book) : total),
    }));
  return {
    total,
    parts,
    rankText:
      parts
        .filter((p) => p.approved)
        .map((p) => (p.brand ? p.brand + " " : "") + rankNames[p.approved])
        .join(", ") || rankNames[0],
    falling: parts.some((p) => p.falling),
    losing: parts.some((p) => p.losing),
    // The closest rank up and the soonest loss across what is ranked.
    toNext: Math.min(...parts.map((p) => p.toNext || Infinity)),
    toKeep: sum(parts, (p) => p.toKeep),
    deadline: parts
      .flatMap((p) => p.deadline ?? [])
      .sort()
      .at(0),
  };
}
export type DealerView = ReturnType<typeof dealerView>;
export const paceNames = {
  momentum: "Có đà",
  new: "Mới phát sinh",
  none: "—",
} as const;

// The last day of the month before today, or of the month after the last closing.
export function openPeriod(db: DB, today: string) {
  const last = list(db, "closing")
    .map((c) => c.until!)
    .sort()
    .at(-1);
  const previous = plus(today.slice(0, 8) + "01", -1);
  if (last && last >= previous) return undefined;
  if (!last) return previous;
  const next = plus(last, 1);
  const d = new Date(next);
  d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return d.toISOString().slice(0, 10);
}
// What approving a period would write. The screen shows exactly this.
export function closingRanks(db: DB, until: string, today: string) {
  const { grace } = tiersOf(db),
    levels = levelsAt(db, until),
    book = bookOf(db),
    last = list(db, "closing")
      .sort((a, b) => a.until!.localeCompare(b.until!))
      .at(-1);
  return {
    levels,
    ranks: dealersOf(db).flatMap((r) =>
      brandsOf(db).map((brand) => {
        const s = standing(book(r.id, brand), until, levels),
          before = dealerRank(db, r.id, today, brand) as Rank,
          done = close(before, s.rank, today, grace),
          // Still waiting since an earlier period: the grace is not given twice.
          since = last?.ranks?.find(
            (x) => x.customer === r.id && x.brand === brand,
          )?.from;
        return {
          customer: r.id,
          brand,
          revenue: s.revenue,
          before,
          rank: done.pending?.rank ?? done.rank,
          from:
            done.pending && since && since > today && since < done.pending.from
              ? since
              : done.pending?.from,
        };
      }),
    ),
  };
}

// Why one dealer is, or is not, on the list of a monthly notice.
export function monthlyNotice(
  db: DB,
  r: Row,
  today: string,
  f = dealerFigures(db, r, today),
) {
  if (!r.active)
    return { eligible: false as const, reason: "Khách hàng ngừng theo dõi" };
  if (profileOf(r).state !== "Đang hợp tác")
    return { eligible: false as const, reason: "Đang tạm dừng hợp tác" };
  const split = brandsOf(db).filter(Boolean);
  return noticeFor(
    { name: r.name, consents: r.consents ?? [] },
    f,
    f.approved,
    split.length
      ? split
          .map((brand) => {
            const standing = dealerFigures(db, r, today, brand);
            return { brand, standing, approved: standing.approved };
          })
          .filter((b) => b.standing.revenue > 0 || b.approved > 0)
      : undefined,
  );
}
export const noticeId = (month: string, customer: string) =>
  "TB-" + month.replace("-", "") + "-" + customer;

// How much of one product would cover what is missing.
export function keepSuggestion(
  db: DB,
  dealer: Row,
  product: Row,
  missing: number,
  available: number,
  today: string,
  // Ranked brand by brand, only that brand's own sales count.
  brand = "",
) {
  const entries = bookOf(db)(dealer.id, brand);
  const unit = Math.round(
    price(product, dealer.group ?? "", today).unit *
      (1 + (product.tax ?? 0) / 100),
  );
  const sold90 = sum(
    list(db, "order").filter(
      (o) =>
        confirmed(o) &&
        o.date > plus(today, -90) &&
        resolveCustomer(db, o.customer ?? "") === dealer.id,
    ),
    (o) =>
      sum(
        (o.lines ?? []).filter((l) => l.sku === product.id),
        quantity,
      ),
  );
  return {
    unit,
    sold90,
    ...keepPlan({
      missing,
      price: unit,
      available,
      sold90,
      revenue: revenue(entries, today),
      kept: revenue(
        entries.filter((e) => e.keep),
        today,
      ),
      share: tiersOf(db).share,
    }),
  };
}
// A Sale sees the ranks of the dealers it looks after, and nothing of the others.
export const closingFor = (
  r: Row,
  role: Role,
  mine: (id: string) => boolean,
) =>
  role === "sale"
    ? { ...r, ranks: r.ranks?.filter((x) => mine(x.customer)) }
    : r;

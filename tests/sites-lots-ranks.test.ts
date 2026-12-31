import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seedAll } from "../lib/crm/sales-seed-web";
import {
  list,
  type Changes,
  type DB,
  type Role,
  type Row,
} from "../lib/crm/sales-model";
import { execute, scope, type Command } from "../lib/crm/sales-store";
import {
  dealerRank,
  inventory,
  localDay,
  makeLine,
  plus,
  reprice,
} from "../lib/crm/sales-calc";
import { incoming, lateLot, supplyText } from "../lib/crm/lots";
import {
  bookOf,
  closingRanks,
  dealerFigures,
  dealersOf,
  defaultTiers,
  keepSuggestion,
  monthlyNotice,
  noticeId,
  openPeriod,
} from "../lib/crm/dealers";
import { siteFile, siteMatches, siteTwins } from "../lib/crm/web-view";

const base = seedAll(demoNow),
  today = localDay(demoNow),
  M = 1_000_000;
function session(from: DB = base) {
  let delta: Changes = { rows: {}, log: [], revision: 0 };
  return {
    read: (): DB => ({ ...from, ...delta.rows }),
    go: (role: Role, c: Command) => {
      delta = execute(from, delta, role, c, demoNow);
    },
  };
}

test("sites: twenty samples with three pairs, and deals share their site", () => {
  const all = list(base, "site");
  assert.equal(all.length, 20);
  const pairs = new Set(
    all.flatMap((r) =>
      siteTwins(base, r, "director").map((t) => [r.id, t.id].sort().join()),
    ),
  );
  assert.equal(pairs.size, 3);
  for (const d of list(base, "dossier"))
    if (d.site && d.deal && base[d.deal].site)
      assert.equal(d.site, base[d.deal].site);
  const deal = list(base, "deal").find((d) => d.site)!,
    file = siteFile(base, deal.site!);
  assert.ok(file.deals.includes(deal));
  assert.ok(file.quotes.every((q) => file.deals.some((d) => d.id === q.deal)));
});

test("P1: a clash tells a Sale why, never who; only a manager decides", () => {
  const [mine, theirs] = [base["CT-001"], base["CT-002"]];
  assert.notEqual(mine.rep, theirs.rep);
  const seen = siteTwins(base, mine, "sale");
  assert.deepEqual(seen, [{ id: undefined, reasons: ["cùng địa chỉ"] }]);
  assert.ok(!JSON.stringify(seen).includes(theirs.name));
  // Opening the other record by its address finds nothing.
  assert.equal(scope(base, "sale")[theirs.id], undefined);
  assert.equal(scope(base, "dealer")[mine.id], undefined);
  const s = session(),
    decide: Command = {
      id: mine.id,
      action: "settle",
      reason: "Đăng ký trước",
      data: { target: theirs.id },
    };
  assert.throws(() => s.go("sale", decide));
  assert.throws(() => s.go("manager", { ...decide, reason: "" }), /lý do/);
  assert.throws(
    () => s.go("manager", { ...decide, data: { target: "CT-010" } }),
    /trùng/,
  );
  s.go("manager", decide);
  assert.equal(s.read()[theirs.id].status, "Dừng theo dõi");
  assert.equal(s.read()[mine.id].project!.verdict!.keep, true);
  assert.deepEqual(siteTwins(s.read(), s.read()[mine.id], "manager"), []);
  // Editing cannot stretch the term or rewrite the decision.
  s.go("sale", {
    id: mine.id,
    action: "save",
    data: {
      name: "Tên mới",
      project: { ...mine.project!, until: "2030-01-01", verdict: undefined },
    },
  });
  assert.equal(s.read()[mine.id].project!.until, mine.project!.until);
  assert.ok(s.read()[mine.id].project!.verdict);
  assert.throws(() =>
    s.go("sale", { id: mine.id, action: "extend", date: plus(today, 30) }),
  );
  s.go("sale", {
    id: mine.id,
    action: "extend",
    date: plus(today, 30),
    reason: "Đang chốt mẫu",
  });
  assert.equal(s.read()[mine.id].project!.until, plus(today, 30));
});

test("sites: a Sale creates only its own, and dossiers are linked by hand", () => {
  const s = session();
  s.go("sale", {
    id: "CT-900",
    action: "save",
    data: { kind: "site", name: "Nhà thử", city: "Huế", rep: "Minh Khang" },
  });
  assert.equal(s.read()["CT-900"].rep, "Hoàng Anh");
  assert.equal(s.read()["CT-900"].project!.until, plus(today, 90));
  const open = siteMatches(scope(s.read(), "sale"), s.read()["CT-900"]);
  assert.ok(open.length && open.every((x) => !x.row.site));
  s.go("sale", {
    id: open[0].row.id,
    action: "link",
    data: { site: "CT-900" },
  });
  assert.equal(siteFile(s.read(), "CT-900").dossiers.length, 1);
  const foreign = list(base, "site").find((x) => x.rep !== "Hoàng Anh")!;
  assert.throws(() =>
    s.go("sale", {
      id: open[0].row.id,
      action: "link",
      data: { site: foreign.id },
    }),
  );
});

// A product with nothing free, a lot of 200 on the way and one order of 50.
function lotCase(orders: [string, number][] = [["DH-901", 50]]) {
  const sku = "SP-04",
    warehouse = "Hà Nội",
    client = list(base, "customer").find((c) => c.rep === "Hoàng Anh")!;
  const rows: DB = Object.fromEntries(
    Object.entries(base).filter(
      ([, r]) =>
        !["order", "quote", "movement", "lot", "return"].includes(r.kind),
    ),
  );
  orders.forEach(([id, qty], i) => {
    const line = makeLine(base[sku], qty, today);
    rows[id] = {
      kind: "order",
      id,
      name: client.name,
      rep: client.rep,
      status: "Đã xác nhận",
      date: today,
      active: true,
      customer: client.id,
      warehouse,
      lines: [line],
      reservation: i + 1,
    } as Row;
  });
  const lot = (id: string, qty: number, eta: string): Row =>
    ({
      kind: "lot",
      id,
      name: id,
      rep: "",
      status: "Thông quan",
      date: plus(today, -20),
      active: true,
      org: "Nhà cung cấp mẫu",
      warehouse,
      eta,
      cargo: [{ sku, qty, received: 0 }],
    }) as Row;
  rows["LO-901"] = lot("LO-901", 200, plus(today, 5));
  return { rows, sku, warehouse, lot };
}

test("H1: 200 on the way, 50 held, 180 received", () => {
  const { rows, sku, warehouse } = lotCase(),
    s = session(rows),
    stock = () => inventory(s.read())(sku, warehouse),
    start = stock();
  assert.equal(start.available, 0);
  assert.equal(incoming(s.read()).free("LO-901", sku), 150);
  assert.match(
    supplyText(inventory(s.read()), incoming(s.read()), sku, warehouse),
    /^Có sẵn 0; dự kiến 23\/12\/2026 thêm 150$/,
  );
  const take = (qty: number, reason = "") =>
    s.go("manager", {
      id: "LO-901",
      action: "receive",
      index: 0,
      qty,
      reason,
    });
  assert.throws(() => take(201), /lý do/);
  assert.throws(() =>
    s.go("sale", { id: "LO-901", action: "receive", index: 0, qty: 1 }),
  );
  take(180);
  const now = stock();
  assert.deepEqual(
    [now.actual - start.actual, now.held, now.available],
    [180, 50, 130],
  );
  assert.equal(incoming(s.read()).free("LO-901", sku), 20);
  assert.equal(s.read()["LO-901"].status, "Nhập một phần");
  take(20);
  assert.equal(s.read()["LO-901"].status, "Đã nhập đủ");
  assert.throws(() => take(1), /đóng/);
});

test("H2: two orders never hold more than the lot, and a new date reaches both", () => {
  const { rows, sku } = lotCase([
      ["DH-901", 150],
      ["DH-902", 100],
    ]),
    s = session(rows),
    way = () => incoming(s.read());
  assert.deepEqual(
    way().holds.map((h) => [h.order, h.qty]),
    [
      ["DH-901", 150],
      ["DH-902", 50],
    ],
  );
  assert.deepEqual(way().short, [{ order: "DH-902", sku, qty: 50 }]);
  assert.equal(way().free("LO-901", sku), 0);
  const later: Command = {
    id: "LO-901",
    action: "reschedule",
    date: plus(today, 20),
    reason: "Tàu chậm",
  };
  assert.throws(() => s.go("sale", later));
  s.go("manager", later);
  assert.deepEqual(s.read()["LO-901"].etas, [
    {
      at: today,
      from: plus(today, 5),
      to: plus(today, 20),
      reason: "Tàu chậm",
    },
  ]);
  const told = list(s.read(), "activity").filter((a) =>
    a.name.startsWith("Báo khách ngày hàng về mới"),
  );
  assert.deepEqual(told.map((a) => a.order).sort(), ["DH-901", "DH-902"]);
  assert.ok(told.every((a) => a.rep === "Hoàng Anh"));
  // Cancelling the first order gives its part to the second.
  s.go("manager", { id: "DH-901", action: "cancel", reason: "Khách đổi ý" });
  assert.throws(() => s.go("manager", { id: "DH-901", action: "approveCancel" }));
  s.go("director", { id: "DH-901", action: "approveCancel" });
  assert.deepEqual(
    way().holds.map((h) => [h.order, h.qty]),
    [["DH-902", 100]],
  );
});

test("lots: made from an approved purchase, which closes when all is in", () => {
  const s = session();
  assert.equal(list(base, "lot").length, 6);
  assert.equal(list(base, "lot").filter((l) => lateLot(l, today)).length, 1);
  assert.equal(
    list(base, "lot").filter((l) => l.status === "Nhập một phần").length,
    1,
  );
  const need = list(base, "purchase").find((p) => p.status === "Đã duyệt")!;
  s.go("manager", {
    id: "LO-900",
    action: "save",
    data: {
      kind: "lot",
      name: "Lô thử",
      org: "Nhà cung cấp mẫu",
      warehouse: "Hà Nội",
      date: today,
      eta: plus(today, 10),
      target: need.id,
    },
  });
  assert.deepEqual(
    s.read()["LO-900"].cargo!.map((l) => [l.sku, l.qty]),
    need.parts!.map((p) => [p.sku, p.qty]),
  );
  assert.equal(s.read()[need.id].status, "Đã đặt");
  // The purchase follows its lot from here on.
  assert.throws(
    () =>
      s.go("manager", {
        id: need.id,
        action: "advance",
        data: { status: "Đã nhận" },
      }),
    /LO-900/,
  );
  need.parts!.forEach((p, index) =>
    s.go("manager", { id: "LO-900", action: "receive", index, qty: p.qty }),
  );
  assert.equal(s.read()[need.id].status, "Đã nhận");
  // No purchase price anywhere on a lot.
  assert.ok(list(s.read(), "lot").every((l) => l.amount === undefined));
});

// Recorded sales of one dealer, dated by hand.
function dealerCase(sales: [string, number, Partial<Row>?][]) {
  const [dealer] = dealersOf(base),
    rows: DB = Object.fromEntries(
      Object.entries(base).filter(
        ([, r]) => !["order", "closing"].includes(r.kind),
      ),
    );
  sales.forEach(([date, amount, x], i) => {
    const id = "DH-9" + String(i).padStart(2, "0"),
      line = {
        ...makeLine(base["SP-04"], 1, today),
        price: amount,
        base: amount,
        list: amount,
        discount: 0,
        vat: 0,
      };
    rows[id] = {
      kind: "order",
      id,
      name: dealer.name,
      rep: dealer.rep,
      status: "Đã xác nhận",
      date,
      active: true,
      customer: dealer.id,
      warehouse: "Hà Nội",
      lines: [line],
      recorded: date,
      recognition: "Đã ghi",
      ...x,
    } as Row;
  });
  return { rows, dealer };
}

test("R1: the worked example of the brief, from real order rows", () => {
  const { rows, dealer } = dealerCase([
      [plus(today, -300), 2000 * M],
      [plus(today, -100), 1500 * M],
    ]),
    f = dealerFigures(rows, dealer, today);
  assert.equal(f.revenue, 3500 * M);
  assert.equal(f.rank, 2);
  assert.equal(f.toNext, 2500 * M);
  assert.equal(f.remaining, 1500 * M);
  assert.equal(f.expectedRank, 1);
  assert.equal(f.toKeep, 1500 * M);
  assert.ok(f.falling && f.deadline! > today && f.deadline! <= plus(today, 90));
});

test("R2: exactly on the level counts; drafts, cancelled and unrecorded do not", () => {
  const old = plus(today, -30),
    { rows, dealer } = dealerCase([
      [old, 1000 * M],
      [old, 900 * M, { status: "Nháp", recorded: undefined, recognition: "" }],
      [old, 900 * M, { status: "Hủy" }],
      [old, 900 * M, { recorded: undefined, recognition: "" }],
    ]);
  assert.equal(dealerFigures(rows, dealer, today).revenue, 1000 * M);
  assert.equal(dealerFigures(rows, dealer, today).rank, 1);
  const s = session(rows),
    until = openPeriod(rows, today)!,
    close: Command = {
      id: "KC-" + until.slice(0, 7),
      action: "save",
      data: { kind: "closing" },
    };
  assert.equal(until, "2026-11-30");
  // Q37: every rank belongs to one brand.
  const brand = base["SP-04"].brand;
  assert.equal(dealerRank(s.read(), dealer.id, today, brand), 0);
  assert.throws(() => s.go("manager", close));
  s.go("director", close);
  assert.equal(dealerRank(s.read(), dealer.id, today, brand), 1);
  assert.throws(() => s.go("director", close));
  // New levels start later and leave the closed period as it was.
  const levels = (from: string, silver: number): Command => ({
    id: "settings",
    action: "save",
    data: {
      tiers: {
        ...defaultTiers,
        history: [
          ...defaultTiers.history,
          { from, levels: [silver, 4000 * M, 8000 * M] },
        ],
      },
    },
  });
  assert.throws(
    () => s.go("director", levels("2026-11-01", 2000 * M)),
    /kỳ đã chốt/,
  );
  assert.throws(() => s.go("manager", levels(today, 2000 * M)));
  const before = s.read()[close.id];
  s.go("director", levels(today, 2000 * M));
  assert.deepEqual(s.read()[close.id], before);
  assert.equal(dealerRank(s.read(), dealer.id, today, brand), 1);
  assert.equal(dealerFigures(s.read(), dealer, today).rank, 0);
  // A stored level cannot be rewritten afterwards.
  assert.throws(() =>
    s.go("director", {
      id: "settings",
      action: "save",
      data: {
        tiers: {
          ...defaultTiers,
          history: [{ from: "2026-01-01", levels: [1, 2, 3] }],
        },
      },
    }),
  );
});

test("a lower rank waits out the grace period; a Sale reads only its dealers", () => {
  const [dealer] = dealersOf(base),
    october: Row = {
      ...base["KC-2026-10"],
      ranks: base["KC-2026-10"].ranks!.map((x) =>
        x.customer === dealer.id ? { ...x, rank: 3 as const } : x,
      ),
    };
  const from: DB = {
      ...base,
      [october.id]: october,
      settings: { ...base.settings, tiers: { ...defaultTiers, grace: 30 } },
    },
    mine = closingRanks(from, "2026-11-30", today).ranks.find(
      (x) => x.customer === dealer.id,
    )!;
  assert.equal(mine.before, 3);
  assert.equal(mine.from, plus(today, 30));
  const s = session(from);
  s.go("director", {
    id: "KC-2026-11",
    action: "save",
    data: { kind: "closing" },
  });
  // Q37: every rank belongs to one brand.
  assert.equal(dealerRank(s.read(), dealer.id, today, mine.brand), 3);
  assert.equal(
    dealerRank(s.read(), dealer.id, plus(today, 30), mine.brand),
    mine.rank,
  );
  const sale = scope(s.read(), "sale");
  assert.ok(
    sale["KC-2026-11"].ranks!.every(
      (x) => s.read()[x.customer].rep === "Hoàng Anh",
    ),
  );
  // Q37: one line for each brand, so count the dealers.
  assert.ok(
    new Set(sale["KC-2026-11"].ranks!.map((x) => x.customer)).size <
      dealersOf(base).length,
  );
});

test("prices by rank stay off until switched on, and never add up", () => {
  const [dealer] = dealersOf(base),
    line = () => [makeLine(base["SP-04"], 1, today)],
    price = (db: DB) => reprice(db, line(), dealer.id, today)[0].base,
    rule: Row = {
      kind: "policy",
      id: "CS-900",
      name: "Hạng Bạc",
      rep: "",
      status: "",
      date: today,
      active: true,
      rank: 1,
      discount: 30,
      priority: 99,
    };
  const ranked = {
    ...base["KC-2026-10"],
    ranks: base["KC-2026-10"].ranks!.map((x) => ({ ...x, rank: 1 as const })),
  };
  const off: DB = { ...base, [rule.id]: rule, [ranked.id]: ranked },
    on: DB = {
      ...off,
      settings: { ...base.settings, tiers: { ...defaultTiers, apply: true } },
    };
  assert.equal(price(off), price(base));
  assert.ok(price(on) < price(base));
  // Not for a dealer without the rank, even when switched on.
  assert.equal(price({ ...on, [ranked.id]: base["KC-2026-10"] }), price(base));
  // One best policy, not 30% on top of the group's own.
  const listed = reprice(on, line(), dealer.id, today)[0].list;
  assert.equal(price(on), Math.round(listed * 0.7));
});

test("rank-keeping goods: enough for the gap, within stock, with a warning", () => {
  const [dealer] = dealersOf(base),
    product = base["SP-04"];
  const few = keepSuggestion(base, dealer, product, 10 * M, 1000, today);
  assert.equal(few.qty, Math.ceil((10 * M) / few.unit));
  const capped = keepSuggestion(base, dealer, product, 10_000 * M, 5, today);
  assert.deepEqual([capped.qty, capped.limited], [5, "stock"]);
  const s = session();
  assert.throws(() => s.go("sale", { id: "SP-04", action: "keep" }));
  s.go("manager", { id: "SP-04", action: "keep" });
  assert.equal(s.read()["SP-04"].keep, true);
});

test("C1: monthly notices need consent at every step and are never sent", () => {
  const dealers = dealersOf(base),
    out = dealers.filter((d) => !monthlyNotice(base, d, today).eligible),
    [fit] = dealers.filter((d) => monthlyNotice(base, d, today).eligible);
  assert.ok(out.length > 0);
  for (const d of out) {
    const x = monthlyNotice(base, d, today);
    assert.ok(!x.eligible && x.reason.length > 5);
  }
  const s = session(),
    id = noticeId("2026-12", fit.id);
  const draft = (dealer: string): Command => ({
    id: noticeId("2026-12", dealer),
    action: "save",
    data: { kind: "notice", customer: dealer },
  });
  assert.throws(() => s.go("manager", draft(out[0].id)), /đồng ý/);
  assert.throws(() => s.go("sale", draft(fit.id)));
  s.go("manager", draft(fit.id));
  assert.match(s.read()[id].note!, /Hạng hiện tại/);
  assert.throws(() => s.go("manager", { id, action: "issue" }));
  s.go("manager", { id, action: "approve" });
  // Withdrawn between approval and export: the list leaves it out.
  s.go("manager", {
    id: fit.id,
    action: "consent",
    reason: "Đại lý gọi điện",
    data: {
      consents: [
        { purpose: "dealer_notice", granted: false, at: demoNow, notice: "" },
      ],
    },
  });
  assert.throws(() => s.go("manager", { id, action: "issue" }), /đồng ý/);
  assert.equal(s.read()[id].status, "Đã duyệt");
});

test("one reading of the orders gives every dealer the same totals", () => {
  const book = bookOf(base);
  for (const d of dealersOf(base)) {
    const f = dealerFigures(base, d, today, "", book);
    assert.equal(
      f.brands.reduce((n, b) => n + b.amount, 0),
      f.revenue,
    );
    assert.equal(f.revenue, dealerFigures(base, d, today).revenue);
  }
});

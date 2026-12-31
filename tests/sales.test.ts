import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seed, monthly, counts } from "../lib/crm/sales-seed";
import {
  ages,
  stats,
  pipeline,
  totals,
  approvals,
  inventory,
  total,
  paid,
  makeLine,
  reprice,
  area,
  plus,
  csv,
  tariff,
  localDay,
  cumulative,
  period,
  retailValue,
  employeeShare,
  productValue,
  quantity,
} from "../lib/crm/sales-calc";
import {
  empty,
  list,
  salesKey,
  lineSchema,
} from "../lib/crm/sales-model";
import {
  scope,
  execute,
  writeChanges,
  loadChanges,
  type Command,
} from "../lib/crm/sales-store";
import { previous } from "../lib/crm/presentation";
const db = seed(demoNow),
  today = localDay(demoNow),
  orders = list(db, "order"),
  M = 1e6;
test("D1–D5: annual, monthly, director and sales ledgers reconcile", () => {
  assert.deepEqual(db, seed(demoNow));
  const dec = stats(orders, "2026-12-01", today, today);
  assert.deepEqual(
    [dec.sales, dec.count, dec.paid, dec.debt, dec.late],
    [4860 * M, 8, 3720 * M, 1140 * M, 320 * M],
  );
  const year = stats(orders, "2026", today, today);
  assert.deepEqual(
    [
      year.sales,
      year.count,
      db.settings.goals?.reduce((a, b) => a + b),
      stats(orders, "2026-10", today, today).sales,
    ],
    [51140 * M, 150, 53900 * M, 16000 * M],
  );
  monthly.forEach((v, i) => {
    const m = "2026-" + String(i + 1).padStart(2, "0");
    const x = stats(orders, m, m + "-31", today);
    assert.deepEqual([x.count, x.sales], [counts[i], v * M]);
  });
  previous.forEach((v, i) =>
    assert.equal(
      stats(orders, "2026-11", plus("2026-10-31", (i + 1) * 3), today).sales,
      v * M,
    ),
  );
  assert.deepEqual(ages(orders, today), [
    820 * M,
    500 * M,
    240 * M,
    150 * M,
    90 * M,
  ]);
  const f = pipeline(list(db, "deal"), db.settings);
  assert.deepEqual(
    [f.active.length, f.potential, f.forecast, f.win],
    [12, 7920 * M, 2671 * M, "62,5%"],
  );
  const sale = scope(db, "sale"),
    s = stats(list(sale, "order"), "2026-12", today, today),
    p = pipeline(list(sale, "deal"), db.settings);
  assert.deepEqual(
    [s.sales, s.debt, p.active.length, p.potential],
    [1520 * M, 220 * M, 3, 2310 * M],
  );
  assert.deepEqual(
    [
      list(db, "product"),
      list(db, "customer"),
      list(db, "contact"),
      list(db, "deal"),
      list(db, "activity"),
    ].map((a) => a.length),
    [36, 40, 60, 60, 120],
  );
  for (const row of Object.values(db)) {
    for (const ref of [
      row.customer,
      row.deal,
      row.quote,
      row.order,
      row.sku,
      row.parent,
      ...(row.lines ?? []).map((l) => l.sku),
    ])
      if (ref) assert.ok(db[ref], ref);
    if (row.kind === "customer")
      assert.equal(
        list(db, "contact").filter((x) => x.customer === row.id && x.main)
          .length,
        1,
      );
  }
  for (const [i, n] of [42, 360, 56, 180, 240, 32].entries())
    assert.equal(inventory(db)("SP-0" + (i + 1)).available, n);
});
test("T1 T2 amounts, fractional allocation and minimum billable area", () => {
  const rows = [300000, 650000].map((price, i) =>
    lineSchema.parse({
      price,
      base: price,
      list: price,
      sku: "SP-01",
      qty: i + 1,
      vat: 8,
    }),
  );
  const t = totals(rows, 38);
  assert.deepEqual([t.net, t.tax, t.amount], [992000, 79360, 1071360]);
  const a = makeLine(db["SP-20"], 3, today, 1235, 2415);
  assert.equal(area(1235, 2415, 3).billed, 894);
  assert.equal(totals([a]).net, 42912000);
  assert.equal(quantity({ ...a, qty: 1, width: 600, height: 900 }), 1);
  assert.deepEqual(
    totals(
      rows.map((x) => ({ ...x, price: 1, qty: 1 })),
      50,
    ).breakdown.map((r) => r.cut),
    [1, 0],
  );
});
function session() {
  let delta = empty();
  return {
    go: (role: Parameters<typeof execute>[2], cmd: Command) => {
      delta = execute(db, delta, role, cmd, demoNow);
    },
    read: () => ({ ...db, ...delta.rows }),
    value: () => delta,
  };
}
test("T3, T4 and Q1: complete scenario from qualification to revenue recognition", () => {
  const { go, read } = session(),
    id = "CH-253",
    q = "BG-126",
    o = "ĐH-1211",
    customer = "KH-101",
    name = "An Lâm";
  const limits = { manager: 10, director: 20 };
  assert.deepEqual(
    [10, 10.01, 20, 20.01].map((n) => approvals(n, limits)),
    [[], ["manager"], ["manager"], ["manager", "director"]],
  );
  assert.deepEqual(approvals(0.01, { manager: null, director: null }), [
    "manager",
  ]);
  go("director", { id: "settings", action: "save", data: { limits } });
  const lines = ["SP-04", "SP-05"].map((k) => makeLine(db[k], 10, today));
  go("sale", {
    id,
    action: "save",
    data: {
      kind: "deal",
      customer,
      name,
      rep: "Hoàng Anh",
      note: "Cửa",
      verification: "Đủ",
      proposal: "Slim",
      stockCheck: true,
      lines,
    },
  });
  const move = (step: number) => go("sale", { id, action: "move", step });
  assert.throws(() => move(4));
  [2, 3, 4, 5].forEach(move);
  go("sale", {
    id: q,
    action: "save",
    data: {
      kind: "quote",
      customer,
      name,
      deal: id,
      lines,
      discount: 12,
      until: plus(today, 5),
    },
  });
  const result = totals(read()[q].lines!, 12);
  assert.deepEqual(
    [result.net, result.tax, result.amount],
    [26400000, 2112000, 28512000],
  );
  go("sale", { id: q, action: "submit" });
  go("director", {
    id: "settings",
    action: "save",
    data: { limits: { manager: 30, director: 40 } },
  });
  assert.throws(() => go("director", { id: q, action: "approve" }));
  assert.throws(() => go("sale", { id: q, action: "approve" }));
  go("manager", { id: q, action: "approve" });
  go("sale", { id: q, action: "send" });
  move(6);
  go("sale", { id, action: "save", data: { feedback: "Chốt" } });
  move(7);
  go("sale", { id: q, action: "agree" });
  move(8);
  const cmd: Command = {
    id: o,
    action: "save",
    data: {
      kind: "order",
      name,
      customer,
      quote: q,
      warehouse: "Hà Nội",
      address: "Hà Nội",
      receiver: "A",
      due: "2026-12-30",
    },
  };
  go("sale", cmd);
  assert.throws(() => go("sale", { ...cmd, id: "ĐH-1212" }));
  move(9);
  go("sale", { id: o, action: "confirm" });
  assert.equal(read()[id].status, "Thắng");
  const stock = () => inventory(read())("SP-04");
  assert.deepEqual([stock().held, stock().available], [140, 170]);
  // Q60: asked for by sales, agreed by accounting.
  go("sale", { id: o, action: "askRelease" });
  go("finance", { id: o, action: "release" });
  assert.throws(() => go("warehouse", { id: o, action: "ship", qty: 11, index: 0 }));
  go("warehouse", { id: o, action: "ship", qty: 4, index: 0 });
  assert.deepEqual(
    [stock().actual, stock().held, stock().available],
    [306, 136, 170],
  );
  // Q62: the seller reports the money, accounting confirms it.
  const report = { id: o, action: "receive" as const, reason: "CK-01" };
  go("sale", { ...report, qty: 10 * M });
  go("finance", { id: o, action: "clearReceipt", index: 0 });
  assert.throws(() => go("sale", { ...report, qty: 19 * M }));
  const board = () => stats(list(read(), "order"), "2026-12", today, today);
  assert.deepEqual(
    [
      board().paid,
      board().debt,
      board().sales,
      stats(list(read(), "order"), "2026", today, today).debt,
    ],
    [3730 * M, 1158512000, 4860 * M, 1818512000],
  );
  // Q30: booked only after everything is delivered.
  assert.throws(() => go("sale", { id: o, action: "request" }), /giao đủ/);
  go("warehouse", { id: o, action: "ship", qty: 6, index: 0 });
  go("warehouse", { id: o, action: "ship", qty: 10, index: 1 });
  go("sale", { id: o, action: "request" });
  go("manager", { id: o, action: "record" });
  assert.deepEqual(
    [board().sales, board().paid, board().debt],
    [4888512000, 3730 * M, 1158512000],
  );
  assert.equal(total(read()[o]) - paid(read()[o]), 18512000);
  assert.equal(scope(read(), "dealer")[o], undefined);
  assert.throws(() => go("dealer", cmd));
  assert.throws(() => go("sale", { id: "ĐH-1202", action: "receive", qty: 1 }));
});

test("T3–T5: standard price, policy precedence, approval separation and combo release", () => {
  const p = db["SP-04"],
    l = makeLine(p, 100, today),
    quote = (q: typeof l, day = today, client = "KH-103", extra = {}) =>
      reprice({ ...db, ...extra }, [q], client, day)[0];
  assert.equal(quote(l).base, 1960000);
  assert.equal(quote({ ...l, qty: 99 }).base, 2 * M);
  assert.equal(quote(l, plus(today, 20)).base, 2 * M);
  assert.equal(quote(l, today, "KH-101").base, 2 * M);
  assert.equal(
    quote(l, today, "KH-103", { duplicate: { ...db["CS-003"], discount: 10 } })
      .base,
    1800000,
  );
  assert.equal(
    tariff(
      { ...p, prices: [...p.prices!, { from: plus(today, 1), price: 1 }] },
      today,
    )?.price,
    2 * M,
  );
  const { go, read } = session(),
    id = "BG-126";
  go("manager", {
    id,
    action: "save",
    data: {
      kind: "quote",
      customer: "KH-101",
      lines: [{ ...l, price: M }],
      until: today,
    },
  });
  go("manager", { id, action: "submit" });
  assert.throws(() => go("manager", { id, action: "approve" }));
  assert.equal(read()[id].status, "Chờ duyệt");
  const old = total(read()[id]);
  go("director", {
    id: p.id,
    action: "save",
    data: { prices: [{ from: today, price: 1 }] },
  });
  assert.equal(total(read()[id]), old);
  const o = "ĐH-1211";
  go("sale", {
    id: o,
    action: "save",
    data: {
      kind: "order",
      customer: "KH-101",
      lines: [makeLine(db["SP-36"], 2, today)],
      warehouse: "Hà Nội",
      receiver: "A",
      address: "HN",
      due: today,
    },
  });
  go("sale", { id: o, action: "confirm" });
  assert.equal(inventory(read())("SP-05").held, 4);
  go("sale", { id: o, action: "cancel", reason: "Nhầm" });
  assert.equal(inventory(read())("SP-05").held, 4);
  go("manager", { id: o, action: "approveCancel" });
  assert.equal(inventory(read())("SP-05").held, 0);
  assert.equal(stats([read()[o], db["ĐH-1209"]], "2026", today, today).debt, 0);
});
test("T4 shortage requires an ETA and never reserves more than physical stock", () => {
  const { go, read } = session(),
    id = "ĐH-1211",
    warehouse = "Hà Nội";
  const data = {
    kind: "order" as const,
    customer: "KH-101",
    receiver: "A",
    address: "HN",
    warehouse,
    due: today,
    lines: [makeLine(db["SP-04"], 500, today)],
  };
  go("sale", { id, action: "save", data });
  assert.throws(() => go("sale", { id, action: "confirm" }), /Thiếu hàng/);
  go("sale", { id, action: "save", data: { ...data, eta: plus(today, 3) } });
  // Q61, Q121: the order takes KH-101 over its limit, so the director accepts it.
  assert.throws(() => go("sale", { id, action: "confirm" }), /hạn mức/);
  go("director", { id, action: "approveCredit", reason: "Khách trả đúng hạn" });
  go("sale", { id, action: "confirm" });
  // Q60: asked for by sales, agreed by accounting.
  go("sale", { id, action: "askRelease" });
  go("finance", { id, action: "release" });
  const s = inventory(read())("SP-04", warehouse);
  assert.equal(s.held, s.actual);
  assert.equal(s.available, 0);
  assert.equal(s.shortage, 500 - s.orders[id]);
  assert.throws(
    () => go("warehouse", { id, action: "ship", qty: s.orders[id] + 1, index: 0 }),
    /Thiếu tồn/,
  );
});
test("T6 protects corrupted or stale storage, quota and unrelated data", () => {
  const saved = new Map([
    ["vk.group.demo.v1", "group"],
    ["vk.crm.demo.customers.v1", "customers"],
    ["chat", "ok"],
  ]);
  const store = {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => {
      saved.set(k, v);
    },
    removeItem: (k: string) => {
      saved.delete(k);
    },
  };
  const { go, value } = session();
  go("director", {
    action: "save",
    id: "settings",
    data: { limits: { manager: 5, director: 15 } },
  });
  writeChanges(store, null, value());
  const raw = store.getItem(salesKey);
  assert.deepEqual(loadChanges(raw)?.rows.settings.limits, {
    manager: 5,
    director: 15,
  });
  assert.throws(() => writeChanges(store, null, empty()));
  assert.throws(() =>
    writeChanges(
      {
        ...store,
        setItem() {
          throw Error();
        },
      },
      raw,
      empty(),
    ),
  );
  assert.equal(store.getItem(salesKey), raw);
  writeChanges(store, raw, null);
  assert.deepEqual([...saved.values()], ["group", "customers", "ok"]);
  saved.set(salesKey, "{");
  assert.throws(() => writeChanges(store, "{", empty()));
});
test("Q2 age cutoffs and spreadsheet protection", () => {
  const rows = [0, 30, 31, 60, 61, 90, 91].map((n) => ({
    ...db["ĐH-1204"],
    due: plus(today, -n),
  }));
  assert.deepEqual(
    ages(rows, today).map((a) => a / (320 * M)),
    [1, 1, 2, 2, 1],
  );
  const text = csv([["=A", "+A", "@A", " -A"]]);
  assert.equal(text.charCodeAt(0), 65279);
  assert.equal(text.split("'").length, 5);
});

test("Q2 drill-down, cumulative comparisons, goal shares and quote component values", () => {
  for (const role of ["director", "manager", "sale"] as const) {
    const items = list(scope(db, role), "order");
    for (let i = 1; i <= 12; i++) {
      const start = "2026-" + String(i).padStart(2, "0") + "-01",
        end =
          i === 12
            ? today
            : plus("2026-" + String(i + 1).padStart(2, "0") + "-01", -1);
      const data = stats(items, start, end, today);
      const lineSales = data.booked
        .flatMap((row) =>
          [...new Set(row.lines?.map((l) => l.sku))].map((id) =>
            productValue(row, [id]),
          ),
        )
        .reduce((x, y) => x + y, 0);
      assert.equal(data.sales, lineSales);
      assert.equal(
        cumulative(items, start, end, "Tháng").at(-1)?.sales,
        data.sales,
      );
      assert.equal(
        ages(data.placed, today).reduce((x, y) => x + y),
        data.debt,
      );
    }
  }
  assert.equal(
    cumulative(orders, "2026-12-01", today, "Tháng").at(-1)?.previous,
    4050 * M,
  );
  assert.equal(
    period(today, { period: "Tùy chọn", start: "2026-15-77" }).from,
    "2026-12-01",
  );
  assert.equal(retailValue(db, db["SP-36"], today), 24 * M);
  assert.equal(
    [0, 1, 2, 3].reduce((n, i) => n + Math.round(employeeShare(i) * 60), 0),
    60,
  );
});
test("T4 reserve by confirmation order and dispatch once", () => {
  const { go, read } = session();
  const data = {
    kind: "order" as const,
    customer: "KH-101",
    lines: [makeLine(db["SP-04"], 100, today)],
    warehouse: "Hà Nội",
    receiver: "A",
    address: "Hà Nội",
    due: today,
    eta: today,
  };
  const a = "ĐH-1211",
    b = "ĐH-1212";
  for (const id of [a, b]) go("sale", { action: "save", id, data });
  assert.throws(() => go("warehouse", { action: "dispatch", id: b }));
  for (const id of [b, a]) go("sale", { action: "confirm", id });
  const stock = inventory(read())("SP-04", "Hà Nội");
  assert.equal(stock.orders[b], 100);
  assert.ok(stock.orders[a] < 100);
  // Q60: asked for by sales, agreed by accounting.
  go("sale", { action: "askRelease", id: b });
  go("finance", { action: "release", id: b });
  go("warehouse", { action: "dispatch", id: b });
  assert.equal(read()[b].status, "Đang giao");
  assert.throws(() => go("warehouse", { action: "dispatch", id: b }));
});
test("Stock alerts distinguish 3 low from 2 out of stock", () => {
  const stock = inventory(db),
    items = list(db, "product").filter((p) => p.nature === "Hàng hóa");
  assert.equal(items.filter((p) => stock(p.id).available === 0).length, 2);
  assert.equal(
    items.filter(
      (p) =>
        stock(p.id).available > 0 && stock(p.id).available < (p.minStock ?? 0),
    ).length,
    3,
  );
});

import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import {
  stats,
  total,
  debt,
  paid,
  overpaid,
  saleValue,
  makeLine,
  inventory,
  deliveries,
  returnValue,
  warrantyEnd,
  localDay,
  plus,
  dues,
  productSales,
} from "../lib/crm/sales-calc";
import {
  empty,
  entity,
  list,
  type DB,
  type Row,
} from "../lib/crm/sales-model";
import { execute, scope, type Command } from "../lib/crm/sales-store";
import { cycleOf, invoiceable } from "../lib/crm/sales-after";

const db = seed(demoNow),
  today = localDay(demoNow),
  M = 1e6,
  id = "ĐH-9001",
  warehouse = "Hà Nội";

// The 28.512.000 order: 10 SP-04 + 10 SP-05, 12% off, 8% VAT, delivered and recorded.
function order(x: Partial<Row> = {}) {
  return entity.parse({
    kind: "order",
    id,
    name: "An Lâm",
    customer: "KH-101",
    rep: "Hoàng Anh",
    creator: "sale",
    status: "Đã giao",
    date: today,
    recorded: today,
    recognition: "Đã ghi",
    warehouse,
    discount: 12,
    due: today,
    lines: ["SP-04", "SP-05"].map((k) => ({
      ...makeLine(db[k], 10, today),
      delivered: 10,
    })),
    payments: [{ date: today, amount: 10 * M }],
    ...x,
  });
}
function session(x: Partial<Row> = {}, extra: DB = {}) {
  const base: DB = { ...db, ...extra, [id]: order(x) };
  let delta = empty();
  const read = (): DB => ({ ...base, ...delta.rows });
  return {
    read,
    all: () => list(read(), "order"),
    go: (role: Parameters<typeof execute>[2], cmd: Command, now = demoNow) => {
      delta = execute(base, delta, role, cmd, now);
    },
  };
}
type S = ReturnType<typeof session>;
function giveBack(
  s: S,
  code: string,
  qty: number,
  index = 0,
  condition: "Còn bán được" | "Hàng lỗi" = "Còn bán được",
) {
  s.go("sale", {
    id: code,
    action: "save",
    data: {
      kind: "return",
      order: id,
      reason: "Sai mẫu",
      items: [{ index, qty, value: 0, condition }],
    },
  });
  s.go("sale", { id: code, action: "submit" });
}
const month = (s: S) => stats(s.all(), "2026-12-01", today, today);
const company = (s: S) => stats(s.all(), "2026", today, today);

test("N1: after-sales records leave every opening figure untouched", () => {
  const dec = stats(list(db, "order"), "2026-12-01", today, today);
  assert.deepEqual(
    [dec.sales, dec.paid, dec.debt, dec.late],
    [4860 * M, 3720 * M, 1140 * M, 320 * M],
  );
  assert.deepEqual(
    [
      "customer",
      "activity",
      "lead",
      "return",
      "invoice",
      "warranty",
      "care",
      "stockout",
      "purchase",
      "note",
    ].map((k) => list(db, k as Row["kind"]).length),
    [40, 120, 24, 2, 10, 12, 15, 3, 4, 30],
  );
  assert.ok(list(db, "return").every((r) => r.status === "Chờ duyệt"));
});

test("K1, K2, K11: a return changes money on approval and stock on receipt", () => {
  const s = session();
  assert.equal(total(s.read()[id]), 28_512_000);
  const stock = () => inventory(s.read())("SP-04", warehouse);
  const [before, beforeAll, actual] = [month(s), company(s), stock().actual];
  giveBack(s, "TH-101", 2);
  assert.equal(s.read()["TH-101"].amount, 3_801_600);
  assert.equal(month(s).sales, 4_888_512_000);
  assert.equal(debt(s.read()[id]), 18_512_000);
  assert.throws(() => s.go("sale", { id: "TH-101", action: "approve" }));
  s.go("manager", { id: "TH-101", action: "approve" });
  assert.equal(month(s).sales, 4_884_710_400);
  assert.equal(debt(s.read()[id]), 14_710_400);
  assert.equal(month(s).debt, 1_154_710_400);
  assert.equal(company(s).debt, 1_814_710_400);
  assert.equal(month(s).ordered, before.ordered);
  assert.equal(month(s).paid, before.paid);
  assert.equal(company(s).sales, beforeAll.sales - 3_801_600);
  assert.equal(overpaid(s.read()[id]), 0);
  // Product figures add up to the same net sales as the order.
  const net = s.read()[id];
  assert.equal(
    productSales(net, ["SP-04"]) + productSales(net, ["SP-05"]),
    saleValue(net),
  );
  assert.equal(productSales(net, ["SP-04"]), 19_008_000 - 3_801_600);
  assert.equal(stock().actual, actual);
  s.go("manager", { id: "TH-101", action: "restock" });
  assert.equal(stock().actual, actual + 2);
  assert.throws(() =>
    s.go("manager", { id: "TH-101", action: "cancel", reason: "x" }),
  );
});

test("K2: faulty goods are kept apart from available stock", () => {
  const s = session();
  const before = inventory(s.read())("SP-04", warehouse);
  giveBack(s, "TH-101", 2, 0, "Hàng lỗi");
  s.go("manager", { id: "TH-101", action: "approve" });
  s.go("manager", { id: "TH-101", action: "restock" });
  const after = inventory(s.read())("SP-04", warehouse);
  assert.equal(after.available, before.available);
  assert.equal(after.defective, 2);
});

test("K3, K11: a refund never exceeds what was overpaid", () => {
  const s = session({ payments: [{ date: today, amount: 28_512_000 }] });
  const refund = (code: string, amount: number) =>
    s.go("sale", {
      id: code,
      action: "save",
      data: { kind: "refund", order: id, amount, reason: "Trả hàng" },
    });
  assert.throws(() => refund("HT-101", 1), /vượt/);
  giveBack(s, "TH-101", 2);
  s.go("manager", { id: "TH-101", action: "approve" });
  assert.throws(() => refund("HT-101", 3_801_601), /vượt/);
  refund("HT-101", 3_801_600);
  s.go("sale", { id: "HT-101", action: "submit" });
  assert.throws(() => s.go("manager", { id: "HT-101", action: "approve" }));
  const collected = company(s).paid;
  s.go("director", { id: "HT-101", action: "approve" });
  assert.equal(company(s).paid, collected - 3_801_600);
  assert.equal(paid(s.read()[id]), 28_512_000 - 3_801_600);
  assert.equal(s.read()[id].payments!.length, 1);
  assert.equal(debt(s.read()[id]), 0);
  assert.throws(() => refund("HT-102", 1), /vượt/);
});

test("K4: partial returns add up to the order to the last dong", () => {
  const s = session({ payments: [] });
  [3, 3, 3].forEach((q, i) => {
    giveBack(s, "TH-" + (101 + i), q);
    s.go("manager", { id: "TH-" + (101 + i), action: "approve" });
  });
  assert.throws(() => giveBack(s, "TH-104", 2), /vượt/);
  giveBack(s, "TH-104", 1);
  s.go("manager", { id: "TH-104", action: "approve" });
  giveBack(s, "TH-105", 10, 1);
  s.go("manager", { id: "TH-105", action: "approve" });
  const o = s.read()[id];
  assert.equal(
    o.returns!.reduce((n, x) => n + x.amount, 0),
    28_512_000,
  );
  assert.equal(debt(o), 0);
  // An uneven split still closes exactly.
  const odd = entity.parse({
    ...order(),
    lines: [{ ...makeLine(db["SP-04"], 3, today), price: 100, delivered: 3 }],
    discount: 0,
  });
  const taken: Parameters<typeof returnValue>[1] = [];
  for (let i = 0; i < 3; i++)
    taken.push({
      index: 0,
      qty: 1,
      value: returnValue(odd, taken, 0, 1),
      condition: "Còn bán được",
    });
  assert.equal(
    taken.reduce((n, x) => n + x.value, 0),
    total(odd),
  );
});

test("K5: an earlier month keeps its figure and the approval month takes the cut", () => {
  const s = session({ date: "2026-11-10", recorded: "2026-11-10" });
  giveBack(s, "TH-101", 2);
  s.go("manager", { id: "TH-101", action: "approve" });
  const o = s.read()[id];
  assert.equal(saleValue(o, "2026-11-01", "2026-11-30"), 28_512_000);
  assert.equal(saleValue(o, "2026-12-01", "2026-12-31"), -3_801_600);
  assert.equal(stats([o], "2026-12-01", today, today).sales, -3_801_600);
});

test("Returns cut the latest instalment first", () => {
  const s = session({
    payments: [],
    due: plus(today, 30),
    schedule: [{ date: plus(today, -10), amount: 10 * M }],
  });
  giveBack(s, "TH-101", 2);
  s.go("manager", { id: "TH-101", action: "approve" });
  assert.deepEqual(
    dues(s.read()[id]).map((d) => d.amount),
    [10 * M, 18_512_000 - 3_801_600],
  );
});

test("K6: one invoice request per delivery, within what is left", () => {
  const lines = [{ ...makeLine(db["SP-04"], 10, today), delivered: 10 }];
  const s = session({
    lines,
    shipments: [
      { date: today, index: 0, qty: 4, code: "PG-A" },
      { date: today, index: 0, qty: 6, code: "PG-B" },
    ],
  });
  const ask = (code: string, shipment: string, qty: number) =>
    s.go("sale", {
      id: code,
      action: "save",
      data: {
        kind: "invoice",
        order: id,
        shipment,
        items: [{ index: 0, qty, value: 0, condition: "Còn bán được" }],
      },
    });
  assert.equal(deliveries(s.read()[id]).length, 2);
  assert.throws(() => ask("HDN-101", "PG-A", 5), /vượt/);
  ask("HDN-101", "PG-A", 4);
  assert.throws(() => ask("HDN-102", "PG-A", 1), /đã có/);
  giveBack(s, "TH-101", 2);
  s.go("manager", { id: "TH-101", action: "approve" });
  assert.equal(invoiceable(s.read(), s.read()[id], "PG-B", 0), 4);
  assert.throws(() => ask("HDN-102", "PG-B", 5), /vượt/);
  ask("HDN-102", "PG-B", 4);
  s.go("sale", { id: "HDN-101", action: "submit" });
  s.go("manager", { id: "HDN-101", action: "accept" });
  s.go("manager", {
    id: "HDN-101",
    action: "number",
    data: { invoiceNo: "GIẢ-1", invoiceDate: today },
  });
  giveBack(s, "TH-102", 1);
  s.go("manager", { id: "TH-102", action: "approve" });
  assert.equal(s.read()["HDN-101"].adjust, true);
});

test("K7: issuing a warehouse request takes stock once", () => {
  const s = session({
    status: "Đã xác nhận",
    recorded: undefined,
    lines: [makeLine(db["SP-04"], 3, today)],
    payments: [],
  });
  const stock = () => inventory(s.read())("SP-04", warehouse);
  const before = stock().actual;
  const ask: Command = {
    id: "XK-101",
    action: "save",
    data: {
      kind: "stockout",
      order: id,
      items: [{ index: 0, qty: 3, value: 0, condition: "Còn bán được" }],
    },
  };
  // Q60: accounting lets the goods out before the warehouse is asked.
  assert.throws(() => s.go("sale", ask), /Kế toán duyệt xuất/);
  s.go("sale", { id, action: "askRelease" });
  s.go("finance", { id, action: "release" });
  s.go("sale", ask);
  assert.throws(() => s.go("sale", { id: "XK-101", action: "prepare" }));
  s.go("warehouse", { id: "XK-101", action: "prepare" });
  assert.equal(stock().actual, before);
  s.go("warehouse", { id: "XK-101", action: "issue" });
  assert.equal(stock().actual, before - 3);
  assert.equal(s.read()[id].status, "Đã giao");
  assert.throws(() => s.go("warehouse", { id: "XK-101", action: "issue" }));
  assert.equal(stock().actual, before - 3);
});

test("K8: merging keeps company totals and each document's owner", () => {
  const s = session();
  const [before, source, target] = [company(s), "KH-101", "KH-102"];
  assert.throws(() =>
    s.go("sale", { id: source, action: "merge", data: { customer: target } }),
  );
  s.go("manager", { id: source, action: "merge", data: { customer: target } });
  assert.equal(s.read()[source].mergedInto, target);
  assert.equal(s.read()[id].customer, source);
  assert.equal(s.read()[id].rep, "Hoàng Anh");
  assert.deepEqual(
    [company(s).sales, company(s).debt],
    [before.sales, before.debt],
  );
  assert.throws(() =>
    s.go("manager", {
      id: target,
      action: "merge",
      data: { customer: source },
    }),
  );
  assert.throws(() => s.go("manager", { id: source, action: "toggle" }));
});

test("K9, K10: buying rhythm and calendar-month warranty", () => {
  const make = (d: string, n: number) =>
    entity.parse({ ...order({ date: d }), id: "ĐH-" + n, customer: "KH-X" });
  const three = Object.fromEntries(
    ["2026-10-01", "2026-10-11", "2026-10-31"].map((d, i) => [
      "ĐH-" + i,
      make(d, i),
    ]),
  );
  assert.deepEqual(
    [cycleOf(three, ["KH-X"])!.every, cycleOf(three, ["KH-X"])!.next],
    [15, "2026-11-15"],
  );
  assert.equal(cycleOf({ a: make("2026-10-01", 1) }, ["KH-X"]), null);
  assert.equal(warrantyEnd("2026-08-31", 6), "2027-02-28");
});

test("K11: approval levels and permissions are enforced by commands", () => {
  const s = session();
  assert.throws(
    () =>
      s.go("director", {
        id: "TH-101",
        action: "save",
        data: {
          kind: "return",
          order: id,
          reason: "x",
          items: [{ index: 0, qty: 1, value: 0, condition: "Còn bán được" }],
        },
      }),
    /Giám đốc/,
  );
  s.go("manager", {
    id: "TH-102",
    action: "save",
    data: {
      kind: "return",
      order: id,
      reason: "x",
      items: [{ index: 0, qty: 1, value: 0, condition: "Còn bán được" }],
    },
  });
  s.go("manager", { id: "TH-102", action: "submit" });
  assert.throws(() => s.go("manager", { id: "TH-102", action: "approve" }));
  s.go("director", { id: "TH-102", action: "approve" });
  const foreign = list(db, "order").find((o) => o.rep !== "Hoàng Anh")!;
  assert.throws(() =>
    s.go("sale", {
      id: "TH-103",
      action: "save",
      data: {
        kind: "return",
        order: foreign.id,
        reason: "x",
        items: [{ index: 0, qty: 1, value: 0, condition: "Còn bán được" }],
      },
    }),
  );
  const seen = Object.values(scope(s.read(), "sale")).filter((r) =>
    ["return", "invoice", "warranty", "care", "lead", "note"].includes(r.kind),
  );
  assert.ok(seen.length && seen.every((r) => r.rep === "Hoàng Anh"));
});

test("Lead conversion creates customer, contact and deal exactly once", () => {
  const s = session();
  const count = () =>
    (["customer", "contact", "deal"] as const).map(
      (k) => list(s.read(), k).length,
    );
  const before = count();
  s.go("manager", { id: "TN-001", action: "convert" });
  assert.deepEqual(
    count(),
    before.map((n) => n + 1),
  );
  assert.throws(() => s.go("manager", { id: "TN-001", action: "convert" }));
  assert.deepEqual(
    count(),
    before.map((n) => n + 1),
  );
});

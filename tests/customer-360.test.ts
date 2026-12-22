import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import { empty, list, type DB, type Role, type Row } from "../lib/crm/sales-model";
import { execute, scope, type Command } from "../lib/crm/sales-store";
import {
  buyingCycle,
  confirmed,
  debt,
  localDay,
  plus,
  saleValue,
  stats,
  sum,
} from "../lib/crm/sales-calc";
import {
  coveredGoods,
  customerChecks,
  dueState,
  figuresOf,
  goodsOf,
  lackData,
  lapseRisk,
  purchaseLine,
  recordsOf,
  yearSales,
} from "../lib/crm/customer-360";

const db = seed(demoNow),
  today = localDay(demoNow),
  clients = list(db, "customer"),
  orders = list(db, "order");
const run = (role: Role, ...commands: Command[]) =>
  commands.reduce((d, c) => execute(db, d, role, c, demoNow), empty());
const after = (role: Role, ...commands: Command[]): DB => ({
  ...db,
  ...run(role, ...commands).rows,
});

test("customer figures add up to the company totals", () => {
  const all = clients.map((c) => figuresOf(db, c, today)),
    sold = orders.filter(confirmed);
  assert.equal(
    sum(all, (f) => f.count),
    sold.length,
  );
  assert.equal(
    sum(all, (f) => f.sales),
    sum(sold, (o) => saleValue(o)),
  );
  assert.equal(
    sum(all, (f) => f.debt),
    sum(sold, debt),
  );
  const whole = stats(sold, "", "9999", today);
  assert.equal(
    sum(all, (f) => f.late),
    whole.late,
  );
});

test("K9: days 01, 11 and 31 give a 15 day cycle, one order gives none", () => {
  const cycle = buyingCycle(["2026-10-01", "2026-10-31", "2026-10-11"])!;
  assert.equal(cycle.every, 15);
  assert.equal(cycle.next, "2026-11-15");
  // Two orders on one day are a single purchase.
  assert.equal(buyingCycle(["2026-10-01", "2026-10-01"]), null);
  const base = orders.find(confirmed)!,
    client = db[base.customer!];
  const only = (dates: string[]): DB => ({
    [client.id]: client,
    ...Object.fromEntries(
      dates.map((date, i) => ["X-" + i, { ...base, id: "X-" + i, date }]),
    ),
  });
  const one = figuresOf(only(["2026-10-01", "2026-10-01"]), client, today);
  assert.deepEqual(
    [one.count, one.visits, one.every, one.next, one.risk],
    [2, 1, undefined, undefined, lackData],
  );
});

test("lapse risk follows the stated rule", () => {
  assert.equal(lapseRisk(undefined, 400), lackData);
  assert.equal(lapseRisk(5, 29), "Thấp");
  assert.equal(lapseRisk(60, 60), "Thấp");
  assert.equal(lapseRisk(60, 61), "Trung bình");
  assert.equal(lapseRisk(60, 120), "Trung bình");
  assert.equal(lapseRisk(60, 121), "Cao");
});

test("the next purchase is due within 14 days, late, or not yet", () => {
  assert.equal(dueState(undefined, today), lackData);
  assert.equal(dueState(plus(today, -1), today), "Quá kỳ");
  assert.equal(dueState(today, today), "Sắp đến kỳ");
  assert.equal(dueState(plus(today, 14), today), "Sắp đến kỳ");
  assert.equal(dueState(plus(today, 15), today), "Chưa đến kỳ");
  assert.ok(clients.some((c) => figuresOf(db, c, today).due === "Sắp đến kỳ"));
});

test("goods, months and the purchase line agree with the orders", () => {
  for (const c of clients.slice(0, 8)) {
    const f = figuresOf(db, c, today);
    assert.equal(
      sum(goodsOf(db, f.sold), (g) => g.value),
      f.sales,
    );
    assert.equal(
      sum(yearSales(f.sold, today), (x) => x.value),
      f.sales,
    );
    const line = purchaseLine(f, today)!;
    assert.equal(line.marks.length, f.visits);
    for (const at of [...line.marks.map((x) => x.at), line.today, line.next ?? 0])
      assert.ok(at >= 0 && at <= 100, c.id + " " + at);
  }
});

test("an approved return lowers the quantity and the value bought", () => {
  const form = list(db, "return")[0],
    client = db[form.customer!],
    line = db[form.order!].lines![form.items![0].index];
  const next = after("manager", { id: form.id, action: "approve" });
  const at = (d: DB) =>
    goodsOf(d, recordsOf(d, client, "order")).find((g) => g.sku === line.sku);
  assert.equal((at(db)?.qty ?? 0) - (at(next)?.qty ?? 0), form.items![0].qty);
  assert.equal(
    figuresOf(db, client, today).ordered - figuresOf(next, client, today).ordered,
    form.amount,
  );
});

test("warranty list holds delivered goods only, never services", () => {
  const rows = coveredGoods(db, orders, today);
  assert.ok(rows.length);
  for (const x of rows) {
    assert.ok(x.until >= today && x.from <= today);
    assert.notEqual(db[x.sku].nature, "Dịch vụ");
  }
});

test("checks point at missing, malformed and duplicated information", () => {
  const texts = (r: Row, d: DB = db) => customerChecks(d, r).map((x) => x.text);
  const full: Row = {
    ...clients[1],
    phone: "0900 000 999",
    taxId: "0000000999",
    email: "du@example.test",
    industry: "Khác",
    address: "A",
    shipping: "B",
  };
  assert.deepEqual(texts(full, { ...db, [full.id]: full }), []);
  assert.match(texts({ ...full, phone: "" }).join(), /Thiếu số điện thoại/);
  assert.match(texts({ ...full, phone: "0900 00" }).join(), /chưa đúng dạng/);
  assert.match(texts({ ...full, taxId: "12" }).join(), /10 hoặc 13/);
  assert.match(texts({ ...full, taxId: "" }).join(), /Thiếu mã số thuế/);
  assert.deepEqual(texts({ ...full, taxId: "", legal: "Cá nhân" }), []);
  const twins = clients.filter((c) =>
    customerChecks(db, c).some((x) => x.twin),
  );
  assert.equal(twins.length, 2);
  // Sale compares with visible records only.
  const mine = scope(db, "sale");
  for (const c of list(mine, "customer"))
    for (const x of customerChecks(mine, c))
      if (x.twin) assert.equal(mine[x.twin].rep, "Hoàng Anh");
});

test("new fields are saved and a parent company cannot loop", () => {
  const [a, b] = clients.filter((c) => c.rep === "Hoàng Anh" && !c.parent);
  const save = (id: string, data: Partial<Row>): Command => ({
    id,
    action: "save",
    data: { kind: "customer", ...data },
  });
  const out = run("sale", save(a.id, { shipping: "Kho 2", parent: b.id }));
  assert.equal(out.rows[a.id].shipping, "Kho 2");
  assert.equal(out.rows[a.id].parent, b.id);
  assert.throws(() => run("sale", save(a.id, { parent: a.id })), /vòng lặp/);
  assert.throws(
    () =>
      run("sale", save(a.id, { parent: b.id }), save(b.id, { parent: a.id })),
    /vòng lặp/,
  );
  const other = clients.find((c) => c.rep === "Minh Khang")!;
  assert.throws(
    () => run("sale", save(a.id, { parent: other.id })),
    /phạm vi/,
  );
});

test("merging moves the figures and keeps the chosen new fields", () => {
  const [target, source] = clients.filter((c) => c.rep === "Hoàng Anh"),
    before = [target, source].map((c) => figuresOf(db, c, today));
  const next = after("manager", {
    id: source.id,
    action: "merge",
    data: { customer: target.id, industry: "Khác" },
  });
  const f = figuresOf(next, next[target.id], today);
  assert.equal(f.count, before[0].count + before[1].count);
  assert.equal(f.sales, before[0].sales + before[1].sales);
  assert.equal(next[target.id].industry, "Khác");
});

test("sample contact details can never belong to a real customer", () => {
  for (const c of clients) {
    if (c.phone) assert.match(c.phone, /^0900 0/);
    if (c.email) assert.match(c.email, /@example\.test$/);
    if (c.taxId) assert.match(c.taxId, /^00/);
  }
});

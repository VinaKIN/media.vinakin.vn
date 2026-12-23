import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import { list, type DB, type Row } from "../lib/crm/sales-model";
import {
  confirmed,
  debt,
  localDay,
  netTotal,
  paid,
  pipeline,
  plus,
  quantity,
  sum,
  total,
} from "../lib/crm/sales-calc";
import {
  contactFigures,
  dealFigures,
  orderFigures,
  quoteFigures,
} from "../lib/crm/record-figures";

const db = seed(demoNow),
  today = localDay(demoNow);
const contact = list(db, "contact")[0],
  sample = list(db, "activity")[0];
const act = (id: string, data: Partial<Row>): Row => ({
  ...sample,
  id,
  customer: contact.customer,
  contact: contact.id,
  ...data,
});

test("a contact owns only the interactions logged with that person", () => {
  const blank = contactFigures(db, contact, today);
  assert.equal(blank.own.length, 0);
  assert.equal(blank.last, undefined);
  assert.ok(blank.others.length, "company activity stays visible");
  const next: DB = {
    ...db,
    T1: act("T1", {
      group: "Cuộc gọi",
      status: "Hoàn thành",
      date: plus(today, -5),
    }),
    T2: act("T2", {
      group: "Cuộc gọi",
      status: "Hoàn thành",
      date: plus(today, -2),
    }),
    T3: act("T3", {
      group: "Lịch hẹn",
      status: "Cần làm",
      date: plus(today, 9),
    }),
    T4: act("T4", {
      group: "Lịch hẹn",
      status: "Cần làm",
      date: plus(today, 3),
    }),
  };
  const f = contactFigures(next, contact, today);
  assert.deepEqual([f.calls, f.meets, f.idle], [2, 2, 2]);
  assert.equal(f.last?.id, "T2");
  assert.equal(f.next?.id, "T4", "the nearest open task comes first");
  assert.equal(f.late, false);
  assert.equal(f.others.length, blank.others.length);
});

test("deal forecasts add up to the pipeline forecast", () => {
  const deals = list(db, "deal"),
    all = deals.map((d) => dealFigures(db, d, today));
  assert.equal(
    sum(all, (f) => f.forecast),
    pipeline(deals, db.settings).forecast,
  );
  for (const f of all.filter((x) => !x.open)) assert.equal(f.slow, false);
});

test("a deal is slow only after the allowed days of its step", () => {
  const deal = list(db, "deal").find((d) => d.status === "Đang mở")!,
    limit = db.settings.deadlines![(deal.step ?? 1) - 1];
  const at = (n: number) =>
    dealFigures(db, { ...deal, entered: plus(today, -n) }, today).slow;
  assert.equal(at(limit), false);
  assert.equal(at(limit + 1), true);
});

test("quote versions compare with the version just before", () => {
  const second = list(db, "quote").find((q) => q.version === 2)!,
    first = list(db, "quote").find(
      (q) => q.series === second.series && q.version === 1,
    )!;
  const f = quoteFigures(db, second, today);
  assert.equal(f.versions, 2);
  assert.equal(f.before?.id, first.id);
  assert.equal(f.change, total(second) - total(first));
  assert.equal(quoteFigures(db, first, today).change, undefined);
});

test("order figures match the order formulas and stay within 0 and 100%", () => {
  for (const o of list(db, "order")) {
    const f = orderFigures(o, today);
    assert.equal(f.value, netTotal(o));
    assert.equal(f.paid, paid(o));
    assert.equal(f.debt, debt(o));
    assert.ok(f.late <= f.debt);
    assert.ok(f.paidShare >= 0 && f.paidShare <= 1);
    assert.ok(f.sentShare >= 0 && f.sentShare <= 1);
    if (confirmed(o) && o.lines!.every((l) => l.delivered >= quantity(l)))
      assert.ok(Math.abs(f.sentShare - 1) < 1e-9);
  }
});

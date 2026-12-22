import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import { list, salesBrands } from "../lib/crm/sales-model";
import { localDay, stats } from "../lib/crm/sales-calc";
import { panels, sliceValue } from "../lib/crm/dashboard";
import { reps } from "../lib/crm/presentation";

const db = seed(demoNow),
  today = localDay(demoNow),
  orders = list(db, "order"),
  from = today.slice(0, 8) + "01";
const all = panels({
  db,
  orders,
  deals: list(db, "deal"),
  reps,
  approvals: [],
  tasks: [],
  from,
  to: today,
  today,
  period: "Tháng",
});
const values = (id: string) =>
  all[id].slices.map((s) => sliceValue(all[id], s));

test("popup totals match the four dashboard cards", () => {
  const card = stats(orders, from, today, today);
  assert.deepEqual(
    ["doanh-so", "don-hang", "da-thu", "con-phai-thu"].map(
      (id) => values(id)[0],
    ),
    [card.sales, card.count, card.paid, card.debt],
  );
});

test("B1-B3: month split, aging and expected collections", () => {
  const M = 1e6;
  assert.deepEqual(values("nhan-vien"), [
    1520 * M,
    1300 * M,
    1140 * M,
    900 * M,
  ]);
  assert.deepEqual(values("loai"), [2820 * M, 1140 * M, 640 * M, 260 * M]);
  assert.deepEqual(values("tuoi-no"), [
    820 * M,
    500 * M,
    240 * M,
    150 * M,
    90 * M,
  ]);
  assert.deepEqual(values("du-kien-thu").slice(0, 4), [
    980 * M,
    220 * M,
    440 * M,
    160 * M,
  ]);
  assert.equal(values("thang")[11], 4860 * M);
  assert.equal(values("luy-ke").at(-1), 4860 * M);
});

test("the five brands add back to the company figures", () => {
  const each = salesBrands.map((brand) =>
    panels({
      db,
      orders,
      deals: list(db, "deal"),
      reps,
      approvals: [],
      tasks: [],
      from,
      to: today,
      today,
      period: "Tháng",
      brand,
    }),
  );
  for (const id of ["doanh-so", "da-thu", "con-phai-thu", "tuoi-no", "co-hoi"])
    all[id].slices.forEach((slice, i) =>
      assert.equal(
        each.reduce((n, p) => n + sliceValue(p[id], p[id].slices[i]), 0),
        sliceValue(all[id], slice),
        id + " " + slice.key,
      ),
    );
  salesBrands.forEach((brand, i) => {
    assert.equal(
      values("hang")[i],
      sliceValue(each[i]["doanh-so"], each[i]["doanh-so"].slices[0]),
    );
    assert.ok(values("hang")[i] > 0, brand + " has no sales this month");
  });
  console.log(salesBrands.join(" "), values("hang").join(" "));
});

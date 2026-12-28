import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seedAll } from "../lib/crm/sales-seed-web";
import { scope } from "../lib/crm/sales-store";
import { list } from "../lib/crm/sales-model";
import { documentImpact } from "../modules/settings/logic/documentImpact";
import {
  monthlyUsage,
  findSite,
  sites,
  documentPeriod,
} from "../modules/settings/logic/overview";

const db = seedAll(demoNow);
const order = list(db, "order")[0];
const quote = list(db, "quote")[0];

test("F20 · Xếp đúng tháng theo ngày lập, bỏ bản trùng và thùng rác khi đổi năm", () => {
  const bill = { ...order, id: "A", date: "2026-01-01" };
  const { rows } = documentImpact(
    [
      bill,
      bill,
      { ...quote, id: "B", date: "2025-12-31" },
      { ...order, id: "C", date: "2026-01-31" },
      { ...quote, id: "D", date: "2026-01-01" },
      {
        ...quote,
        id: "E",
        date: "2026-02-01",
        deleted: { by: "director", at: "2026-02-02" },
      },
    ],
    undefined,
  );
  const current = monthlyUsage(rows);
  assert.deepEqual(current.years, ["2026", "2025"]);
  assert.deepEqual(current.periods[0], {
    key: "2026-01",
    month: 1,
    order: 2,
    quote: 1,
  });
  assert.equal(current.periods[1].quote, 0);
  assert.equal(current.scale, 4);
  assert.deepEqual(monthlyUsage(rows, "2025").totals, { quote: 1, order: 0 });
  assert.equal(monthlyUsage(rows, "2025").periods[11].quote, 1);
});
test("F20 · Chỉ đếm chứng từ của Sale trong phạm vi xem, khớp từng liên kết tháng", () => {
  const mine = scope(db, "sale");
  const { rows } = documentImpact(Object.values(mine), mine.settings);
  assert.ok(rows.length > 0);
  assert.ok(
    rows.length < documentImpact(Object.values(db), db.settings).rows.length,
  );
  for (const item of monthlyUsage(rows).periods) {
    const selected = rows.filter((row) =>
      row.date.startsWith(documentPeriod(item.key)),
    );
    assert.equal(item.order + item.quote, selected.length);
    assert.ok(selected.every((row) => mine[row.id]));
  }
});
test("F20 · Không có dữ liệu và tháng không hợp lệ", () => {
  assert.equal(monthlyUsage([]).year, undefined);
  assert.deepEqual(monthlyUsage([]).totals, { order: 0, quote: 0 });
  assert.equal(documentPeriod("2026-00"), "");
  assert.equal(documentPeriod("2026-13"), "");
  assert.equal(documentPeriod("2026-12"), "2026-12");
  assert.equal(documentPeriod("review"), "");
});
test("F20 · Ba showroom, chỉ Hà Nội và TP.HCM có kho", () => {
  assert.equal(sites.length, 3);
  assert.equal(findSite("dn").warehouse, false);
  assert.equal(findSite("hn").warehouse, true);
  assert.equal(findSite("hcm").warehouse, true);
  assert.equal(findSite("khac").name, "Hà Nội");
});

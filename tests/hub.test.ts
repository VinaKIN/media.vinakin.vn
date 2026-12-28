import { strict as assert } from "node:assert";
import test from "node:test";
import { seedAll } from "../lib/crm/sales-seed-web";
import { scope } from "../lib/crm/sales-store";
import { demoView, demoNow, initialDemo, applyDemo } from "../lib/group/demo";
import { check } from "../lib/group/model";
import {
  report,
  recordAt,
  insight,
  waiting,
  searchRows,
  related,
} from "../modules/hub/logic/overview";
const base = seedAll(demoNow);
test("HOME · tháng 12 giữ doanh số và công nợ của CRM", () => {
  const x = report(scope(base, "director"));
  assert.equal(x.month.length, 8);
  assert.equal(x.sales, 4860000000);
  assert.equal(x.balance, 1140000000);
  assert.equal(x.collected, 3720000000);
  assert.equal(x.overdue, 320000000);
  assert.equal(x.deals.length, 12);
  assert.equal(x.forecast, 2671000000);
  assert.equal(x.customers.length, 40);
});
test("HOME · tìm, gợi ý, biểu đồ và liên kết dùng cùng phạm vi", () => {
  const db = scope(base, "sale"),
    x = report(db);
  assert.equal(x.sales, 1520000000);
  assert.ok(x.customers.length < 40);
  const hidden = report(base).customers.find((r) => !db[r.id])!;
  assert.ok(hidden);
  assert.equal(
    recordAt(db, "file:///business.html#crm-customers?view=" + hidden.id),
    undefined,
  );
  assert.equal(searchRows(db, hidden.id).length, 0);
  assert.deepEqual(report(scope(base, "dealer")).alerts, []);
  assert.deepEqual(insight("lương", x).rows, []);
  assert.ok(
    insight("Gertio", x).rows.every(
      (r) => db[r.id] && r.web?.source === "gertio",
    ),
  );
  assert.ok(related(db, x.customers[0]).every((r) => db[r.id]));
});
test("HOME · cùng hồ sơ trên Next và tệp tĩnh, không mở mã trên sai phân hệ", () => {
  const db = scope(base, "director");
  for (const url of [
    "file:///business.html#crm-customers?view=KH-108&full=1",
    "http://localhost/crm/customers?view=KH-108",
  ])
    assert.equal(recordAt(db, url)?.id, "KH-108");
  assert.equal(
    recordAt(db, "http://localhost/crm/orders?view=KH-108"),
    undefined,
  );
});
test("Duyệt trong chat · đúng vai trò, phiên bản và lý do khi trả mẫu", () => {
  const s = initialDemo(),
    v = demoView(s, "director");
  const { command } = waiting(v)[0];
  assert.equal(waiting(demoView(s, "sale")).length, 0);
  assert.ok(check(demoView(s, "manager"), command));
  assert.ok(
    check(v, { ...command, action: { ...command.action, accept: false } }),
  );
  const saved = applyDemo(
    s,
    "director",
    command,
    "11111111-2222-4333-8444-555555555555",
  );
  assert.ok(check(demoView(saved, "director"), command));
  assert.equal(waiting(demoView(saved, "director")).length, 0);
});

import { strict as assert } from "node:assert";
import test from "node:test";
import { seedAll } from "../lib/crm/sales-seed-web";
import { scope } from "../lib/crm/sales-store";
import { demoNow } from "../lib/group/demo";
import { attentionRows } from "../modules/hub/logic/attention";
import { report } from "../modules/hub/logic/overview";

const base = seedAll(demoNow);
const db = scope(base, "director");
const x = report(db);
test("HOME · báo nợ mọi kỳ, giữ đúng chỉ số đơn tháng 12", () => {
  assert.equal(x.overdue, 320_000_000);
  assert.equal(x.balance, 1_140_000_000);
  assert.equal(x.sales, 4_860_000_000);
  assert.equal(x.collected, 3_720_000_000);
  assert.equal(x.forecast, 2_671_000_000);
  const debt = x.alerts.filter(a => a.kind === "Công nợ");
  assert.equal(debt.length, 5);
  assert.equal(x.overdueAll, 980_000_000);
  assert.equal(new Set(debt.map(a => a.row.id)).size, 5);
});

test("HOME · cùng hồ sơ và ưu tiên với Chốt ngày theo vai trò", () => {
  for (const role of ["director", "sale", "dealer"] as const) {
    const visible = scope(base, role);
    const result = report(visible);
    const expected = attentionRows(visible, result);
    assert.deepEqual(result.alerts.map(a => [a.row.id, a.urgent]), expected.map(a => [a.row.id, a.urgent]));
    assert.ok(result.alerts.every(a => visible[a.row.id]));
    if (role === "dealer") assert.equal(result.overdueAll, 0);
  }
  assert.equal(x.alerts.length, 41);
  assert.equal(x.alerts.filter(a => a.urgent).length, 29);
});

test("HOME · hạn phản hồi, phân công và ngừng liên hệ áp dụng cho từng khách", () => {
  for (const id of ["TN-102", "TN-104"]) {
    const row = db[id];
    assert.ok(row.web);
    const alert = (patch: Partial<typeof row>) =>
      report({ ...db, [id]: { ...row, ...patch } }).alerts.find(a => a.row.id === id);
    assert.equal(alert({})?.urgent, false);
    assert.equal(alert({ rep: "" })?.urgent, true);
    assert.equal(alert({ web: { ...row.web, received: "2026-12-01T02:00:00Z" } })?.urgent, true);
    assert.equal(alert({ web: { ...row.web, responded: demoNow } }), undefined);
    assert.equal(alert({ active: false }), undefined);
    assert.equal(alert({ consents: [{ purpose: "contact", granted: false, at: demoNow, notice: "" }] }), undefined);
  }
});

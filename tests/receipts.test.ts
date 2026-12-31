import assert from "node:assert/strict";
import test from "node:test";
import { demoNow } from "../lib/group/demo";
import { debt, localDay, paid } from "../lib/crm/sales-calc";
import { myTurn } from "../lib/crm/after-view";
import { notices } from "../lib/crm/notices";
import { empty, type Role } from "../lib/crm/sales-model";
import { seed } from "../lib/crm/sales-seed";
import { execute, type Command } from "../lib/crm/sales-store";

// Q62: Sale báo đã thu, Kế toán xác nhận thì mới tính vào công nợ.
const base = seed(demoNow),
  today = localDay(demoNow),
  M = 1e6;
const order = Object.values(base).find(
  (r) => r.kind === "order" && r.rep === "Hoàng Anh" && debt(r) >= 30 * M,
)!;
const before = { debt: debt(order), paid: paid(order) };
function session() {
  let changes = empty();
  return {
    run: (role: Parameters<typeof execute>[2], c: Omit<Command, "id">) => {
      changes = execute(base, changes, role, { id: order.id, ...c }, demoNow);
    },
    row: () => ({ ...base, ...changes.rows })[order.id],
    db: () => ({ ...base, ...changes.rows }),
  };
}
const report = { action: "receive" as const, qty: 10 * M, reason: "CK-01" };

test("Sale báo thu không đổi nợ; xác nhận giảm đúng một lần", () => {
  const s = session();
  s.run("sale", report);
  assert.deepEqual([debt(s.row()), paid(s.row())], [before.debt, before.paid]);
  assert.throws(
    () => s.run("sale", { action: "clearReceipt", index: 0 }),
    /Kế toán/,
  );
  assert.throws(
    () => s.run("manager", { action: "clearReceipt", index: 0 }),
    /Kế toán/,
  );
  s.run("finance", { action: "clearReceipt", index: 0 });
  assert.deepEqual(
    [debt(s.row()), paid(s.row())],
    [before.debt - 10 * M, before.paid + 10 * M],
  );
  assert.throws(
    () => s.run("finance", { action: "clearReceipt", index: 0 }),
    /đã được xử lý/,
  );
});
test("trả lại cần lý do và không đổi nợ; báo lại được", () => {
  const s = session();
  s.run("sale", report);
  assert.throws(
    () => s.run("finance", { action: "returnReceipt", index: 0 }),
    /lý do/,
  );
  s.run("finance", {
    action: "returnReceipt",
    index: 0,
    reason: "Chưa thấy tiền",
  });
  assert.deepEqual([debt(s.row()), paid(s.row())], [before.debt, before.paid]);
  assert.throws(
    () => s.run("finance", { action: "clearReceipt", index: 0 }),
    /đã được xử lý/,
  );
  s.run("sale", { ...report, reason: "CK-02" });
  assert.equal(s.row().claims?.length, 2);
});
test("báo thu cần chứng từ, không vượt nợ kể cả khoản đang chờ", () => {
  const s = session();
  assert.throws(() => s.run("sale", { ...report, reason: "" }), /chứng từ/);
  s.run("sale", { ...report, qty: before.debt - 5 * M });
  assert.throws(() => s.run("sale", report), /vượt/);
  s.run("sale", { ...report, reason: "CK-02", qty: 5 * M });
});
test("Kế toán không tự báo thu, xác nhận đủ tiền một lần", () => {
  const s = session();
  s.run("sale", { ...report, qty: before.debt });
  assert.throws(() => s.run("finance", { action: "receive", qty: before.debt }));
  assert.equal(debt(s.row()), before.debt);
  s.run("finance", { action: "clearReceipt", index: 0 });
  assert.equal(debt(s.row()), 0);
  assert.throws(() => s.run("finance", { action: "clearReceipt", index: 0 }), /đã được xử lý/);
});
test("khoản chờ xác nhận chỉ vào mục chờ duyệt của người xác nhận", () => {
  const s = session();
  const seen = (role: Role | "finance") =>
    myTurn(s.db(), role, today).some((r) => r.id === order.id);
  assert.equal(seen("director"), false);
  s.run("sale", report);
  assert.deepEqual([seen("director"), seen("manager"), seen("finance")], [false, false, true]);
  const notice = notices(s.db(), "director", today).find(
    (n) => n.record.id === order.id && n.group === "Chờ tôi duyệt",
  );
  assert.equal(notice, undefined);
  s.run("finance", { action: "clearReceipt", index: 0 });
  assert.equal(seen("finance"), false);
});

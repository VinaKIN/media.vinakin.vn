import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../lib/crm/sales-seed";
import { demoNow } from "../lib/group/demo";
import { empty, type Row } from "../lib/crm/sales-model";
import { execute, loadChanges, type Command } from "../lib/crm/sales-store";
import {
  inventory,
  makeLine,
  plus,
  localDay,
  paid,
  debt,
} from "../lib/crm/sales-calc";

const today = localDay(demoNow),
  base = seed(demoNow),
  id = "DH-QA",
  customer = "KH-101";
const fields = {
  kind: "order",
  customer,
  lines: [makeLine(base["SP-04"], 1, today)],
  warehouse: "Hà Nội",
  receiver: "Khách QA",
  address: "HN",
  due: plus(today, 5),
} satisfies Partial<Row>;

function sample(db = base) {
  let delta = empty();
  const go = (
    actor: Parameters<typeof execute>[2],
    action: Command["action"],
    more: Partial<Command> = {},
  ) => {
    delta = execute(db, delta, actor, { id, action, ...more }, demoNow);
  };
  const read = () => ({ ...db, ...delta.rows });
  const draft = () => go("sale", "save", { data: fields });
  const confirm = () => {
    draft();
    go("sale", "confirm");
  };
  const reload = () => loadChanges(JSON.stringify(delta));
  return {
    go,
    read,
    draft,
    confirm,
    reload,
    stock: () => inventory(read())("SP-04"),
  };
}

test("V21 chứng từ đang chờ và đã ghi chỉ trừ nợ một lần", () => {
  const s = sample();
  s.confirm();
  const proof = { qty: 500_000, reason: " CK-0001 " };
  s.go("sale", "receive", proof);
  assert.throws(
    () => s.go("sale", "receive", { qty: 400_000, reason: "ck-0001" }),
    /chứng từ/i,
  );
  assert.equal(paid(s.read()[id]), 0);
  s.go("finance", "clearReceipt", { index: 0 });
  assert.throws(() => s.go("sale", "receive", proof), /chứng từ/i);
  assert.equal(debt(s.read()[id]), 1_660_000);
  assert.equal(s.reload()?.rows[id].payments?.[0].proof, "CK-0001");
});

test("V22 Q62 không ghi tiền thay Kế toán mặc định", () => {
  const s = sample();
  s.confirm();
  s.go("sale", "receive", { qty: 800_000, reason: "PT-2" });
  assert.throws(
    () => s.go("director", "clearReceipt", { index: 0 }),
    /Kế toán/,
  );
  assert.throws(() =>
    s.go("director", "receive", { qty: 100_000, reason: "PT-3" }),
  );
  assert.equal(paid(s.read()[id]), 0);
});

test("V25 Q41 khóa xuất khi chờ hủy và giữ hàng đến lúc duyệt", () => {
  const s = sample();
  s.confirm();
  const held = s.stock().held;
  s.go("sale", "cancel", { reason: "Sai mẫu" });
  assert.equal(s.read()[id].status, "Đã xác nhận");
  assert.equal(s.stock().held, held);
  assert.throws(() => s.go("sale", "askRelease"));
  assert.throws(() => s.go("sale", "approveCancel"));
  s.go("manager", "rejectCancel", { reason: "Kiểm tra lại" });
  s.go("sale", "cancel", { reason: "Khách đã xác nhận" });
  s.go("manager", "approveCancel");
  assert.equal(s.read()[id].status, "Đã hủy");
  assert.equal(s.stock().held, held - 1);
  assert.throws(() => s.go("manager", "approveCancel"));
  assert.ok(s.reload());
});

test("Q135 Giám đốc không tạo chứng từ kinh doanh", () => {
  for (const kind of ["order", "quote", "stockout"] as const)
    assert.throws(
      () => sample().go("director", "save", { data: { ...fields, kind } }),
      /Giám đốc/,
    );
});

test("V26 hạn mức trống chỉ được lưu nháp", () => {
  const s = sample({
    ...base,
    [customer]: { ...base[customer], credit: undefined },
  });
  s.draft();
  assert.throws(() => s.go("sale", "confirm"), /hạn mức/);
  assert.equal(s.read()[id].status, "Nháp");
});

test("Q60 chỉ Kho xuất sau khi Kế toán duyệt", () => {
  const s = sample();
  s.confirm();
  s.go("sale", "askRelease");
  assert.throws(() => s.go("director", "release"));
  s.go("finance", "release");
  const shipment = { index: 0, qty: 1 };
  for (const role of ["sale", "manager", "director", "finance"] as const)
    assert.throws(() => s.go(role, "ship", shipment));
  s.go("warehouse", "ship", shipment);
  assert.equal(s.read()[id].status, "Đã giao");
  assert.ok(s.reload());
});

import assert from "node:assert/strict";
import test from "node:test";
import { demoNow } from "../lib/group/demo";
import {
  debt,
  dues,
  inventory,
  localDay,
  makeLine,
  plus,
  stats,
} from "../lib/crm/sales-calc";
import { empty, list, type Row } from "../lib/crm/sales-model";
import { seed } from "../lib/crm/sales-seed";
import { execute, scope, type Command } from "../lib/crm/sales-store";

const base = seed(demoNow),
  today = localDay(demoNow);
const order = "ĐH-1204",
  customer = "KH-104",
  draft = "ĐH-1211";
const assign: Command = { id: customer, action: "assign", rep: "Hoàng Anh" };
const plan: Command = {
  id: order,
  action: "plan",
  date: plus(today, 3),
  qty: 20_000_000,
};
const receive: Command = {
  id: order,
  action: "receive",
  date: today,
  qty: 10_000_000,
  reason: "CK-01",
};
// Q62: a reported receipt lowers debt only once accounting confirms it.
const settle: Command = { id: order, action: "clearReceipt", index: 0 };
function session() {
  let changes = empty();
  const run = (command: Command, role: Parameters<typeof execute>[2] = "sale") => {
    changes = execute(base, changes, role, command, demoNow);
  };
  const read = () => ({ ...base, ...changes.rows });
  const stop = (id: string) =>
    run(
      { id, action: "toggle", reason: "Ngừng bán", confirmStop: true },
      "manager",
    );
  return { run, read, stop, changes: () => changes };
}

test("02f Sale nhận khách được lập lịch trên đơn đã ghi của người khác", () => {
  const s = session();
  assert.throws(() => s.run(plan), /phạm vi/);
  s.run(assign, "manager");
  s.run(plan);
  const row = s.read()[order];
  assert.deepEqual(row.schedule?.at(-1), { date: plan.date, amount: plan.qty });
  assert.ok(
    dues(row).some((d) => d.date === plan.date && d.amount === plan.qty),
  );
  assert.equal(debt(row), debt(base[order]));
  assert.equal(row.rep, base[order].rep);
  assert.equal(s.changes().log.at(-1)?.action, "plan");
  s.run({ ...assign, rep: base[order].rep }, "manager");
  assert.throws(() => s.run(plan), /phạm vi/);
  assert.throws(() => s.run(receive), /phạm vi/);
  assert.equal(scope(s.read(), "sale")[order], undefined);
});

test("02g Ghi thu sau bàn giao giảm nợ, giữ nguyên người và số được ghi doanh số", () => {
  const s = session();
  const sales = () =>
    stats(
      list(s.read(), "order").filter((x) => x.rep === base[order].rep),
      "2026-12",
      today,
      today,
    ).sales;
  const before = sales();
  assert.throws(() => s.run(receive), /phạm vi/);
  s.run(assign, "manager");
  s.run(receive);
  assert.equal(debt(s.read()[order]), debt(base[order]));
  s.run(settle, "finance");
  const row = s.read()[order];
  assert.equal(debt(row), debt(base[order]) - 10_000_000);
  assert.equal(row.rep, base[order].rep);
  assert.equal(row.recorded, base[order].recorded);
  assert.equal(sales(), before);
  assert.equal(s.changes().log.at(-1)?.action, "clearReceipt");
  assert.throws(() => s.run({ ...receive, qty: debt(row) + 1 }), /vượt/);
  assert.throws(() =>
    s.run({ id: order, action: "void", index: 0, reason: "Nhầm" }),
  );
  assert.throws(() => s.run({ id: order, action: "cancel", reason: "Nhầm" }));
  assert.throws(() =>
    s.run({ id: order, action: "save", data: { note: "Sửa" } }),
  );
  assert.throws(() => s.run(receive, "dealer"));
});

const fields = (sku: string): Partial<Row> => ({
  kind: "order",
  customer: "KH-101",
  receiver: "A",
  address: "HN",
  warehouse: "Hà Nội",
  due: plus(today, 5),
  lines: [makeLine(base[sku], 1, today)],
});
for (const [sku, stopped] of [
  ["SP-04", "SP-04"],
  ["SP-36", "SP-05"],
] as const) {
  test(
    "04c Nháp cũ không được xác nhận khi ngừng bán " +
      stopped +
      " trong " +
      sku,
    () => {
      const s = session();
      s.run({ id: draft, action: "save", data: fields(sku) });
      s.stop(stopped);
      const prev = s.changes();
      const held = inventory(s.read())(stopped).held;
      assert.throws(() => s.run({ id: draft, action: "confirm" }), /ngừng bán/);
      assert.equal(s.changes(), prev);
      assert.equal(s.read()[draft].status, "Nháp");
      assert.equal(inventory(s.read())(stopped).held, held);
      assert.throws(
        () => s.run({ id: "ĐH-1212", action: "save", data: fields(sku) }),
        /ngừng bán/,
      );
      s.run({ id: stopped, action: "toggle" }, "director");
      s.run({ id: draft, action: "confirm" });
      assert.equal(s.read()[draft].status, "Đã xác nhận");
    },
  );
}

test("04d Ngừng bán sau khi chốt báo giá chặn cả tạo đơn và xác nhận lại, không đổi bước", () => {
  const s = session();
  const id = "BG-126";
  s.run({
    id,
    action: "save",
    data: {
      kind: "quote",
      customer: "KH-101",
      deal: "CH-251",
      lines: fields("SP-04").lines,
      until: plus(today, 5),
    },
  });
  s.run({ id, action: "submit" });
  s.run({ id, action: "send" });
  s.run({ id, action: "agree" });
  const data = { ...fields("SP-04"), quote: id };
  s.run({ id: draft, action: "save", data });
  s.stop("SP-04");
  const before = s.read()["CH-251"];
  assert.throws(
    () => s.run({ id: draft, action: "confirm", step: 9 }),
    /ngừng bán/,
  );
  assert.deepEqual(s.read()["CH-251"], before);
  s.run({ id: draft, action: "cancel", reason: "Thay mã" });
  assert.throws(
    () => s.run({ id: "ĐH-1212", action: "save", data }),
    /ngừng bán/,
  );
  assert.equal(s.read()["ĐH-1212"], undefined);
});

test("04e Đơn xác nhận từ trước vẫn giao được khi ngừng bán thành phần combo", () => {
  const s = session();
  s.run({ id: draft, action: "save", data: fields("SP-36") });
  s.run({ id: draft, action: "confirm" });
  s.stop("SP-05");
  // Q60: asked for by sales, agreed by accounting.
  s.run({ id: draft, action: "askRelease" });
  s.run({ id: draft, action: "release" }, "finance");
  s.run({ id: draft, action: "ship", index: 0, qty: 1 }, "warehouse");
  assert.equal(s.read()[draft].status, "Đã giao");
});

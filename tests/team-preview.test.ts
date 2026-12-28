import test from "node:test";
import assert from "node:assert/strict";
import { entity, empty, type DB, type Row } from "../lib/crm/sales-model";
import { scope } from "../lib/crm/sales-store";
import { teamChanges } from "../lib/crm/team-preview";

const north = { id: "QL", team: "B1" };
test("Q134 · tên người liên hệ trên khách không phải mã hồ sơ liên hệ", () => {
  const customer = make("named", { team: "B1", contact: "Người nhận mẫu" });
  assert.equal(scope({ named: customer }, "manager", north).named, customer);
});
const central = { id: "QT", team: "T1" };
function make(id: string, props: Partial<Row> = {}) {
  return entity.parse({
    kind: "customer",
    name: id,
    id,
    date: "2026-12-18",
    ...props,
  });
}
const db: DB = {
  a: make("a", { team: "B1" }),
  b: make("b", { team: "T1" }),
  c: make("c"),
  // The form schema trims text. Also check an unparsed value and a similar code.
  d: { ...make("d"), team: " B1 " },
  other: make("other", { team: "B10" }),
  p: make("p", { kind: "product" }),
  x: make("x", { kind: "contact", customer: "a" }),
  y: make("y", { kind: "deal", customer: "b" }),
  z: make("z", { kind: "note", target: "x" }),
  quote: make("quote", { kind: "quote", customer: "b", deal: "y" }),
  order: make("order", { kind: "order", customer: "b", quote: "quote" }),
  bad: make("bad", { kind: "deal", customer: "a", contact: "y" }),
  orphan: make("orphan", { kind: "note", target: "unknown" }),
  loop: make("loop", { kind: "note", target: "loop" }),
  conflict: make("conflict", { kind: "customer", team: "B1", mergedInto: "b" }),
};

test("Q134 · mỗi quản lý chỉ xem đúng khách và liên kết của đội", () => {
  assert.deepEqual(Object.keys(scope(db, "manager", north)), [
    "a",
    "p",
    "x",
    "z",
  ]);
  assert.deepEqual(Object.keys(scope(db, "manager", central)), [
    "b",
    "p",
    "y",
    "quote",
    "order",
  ]);
  assert.equal(scope(db, "director"), db);
});
test("Q134 · thiếu đội hoặc thiếu người xem không được nhận dữ liệu khách", () => {
  for (const user of [
    undefined,
    { id: "QL", team: "" },
    { id: "", team: "B1" },
  ])
    assert.deepEqual(Object.keys(scope(db, "manager", user)), ["p"]);
});
test("Q134 · đổi mã đội chuyển cả liên hệ và ghi chú, không chuyển theo tên Sale", () => {
  const moved = { ...db, a: { ...db.a, team: "T1" } };
  assert.deepEqual(Object.keys(scope(moved, "manager", north)), ["p"]);
  assert.ok(scope(moved, "manager", central).z);
});
test("Q134 · tạo mới theo đội đang dùng và chặn sửa hoặc nối chéo đội", () => {
  const visible = scope(db, "manager", north);
  const save = (row: Row) =>
    teamChanges(db, visible, { ...empty(), rows: { [row.id]: row } }, north);
  assert.equal(save(make("new")).rows.new.team, "B1");
  assert.equal(save({ ...db.a, name: "mới" }).rows.a.team, "B1");
  assert.throws(() => save({ ...db.b, name: "mới" }));
  assert.throws(() => save({ ...db.a, team: "T1" }));
  assert.throws(() => save(make("extra", { kind: "deal", customer: "b" })));
  const changes = teamChanges(
    db,
    visible,
    { ...empty(), rows: { b: db.b, a: { ...db.a, name: "mới" } } },
    north,
  );
  assert.deepEqual(changes.rows.b, db.b);
});

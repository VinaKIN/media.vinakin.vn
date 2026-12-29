import test from "node:test";
import assert from "node:assert/strict";
import { entity, empty, type DB, type Row } from "../lib/crm/sales-model";
import { scope } from "../lib/crm/sales-store";
import { teamChanges } from "../lib/crm/team-preview";

const sales = [
  { id: "NV01", name: "Sale Bắc 01", team: "B1" },
  { id: "NV05", name: "Sale Bắc 05", team: "B1" },
];
const manager = { id: "QL", team: "B1", sales };
const me = { ...manager, id: "NV01", sale: true };
function make(id: string, fields: Partial<Row> = {}) {
  return entity.parse({ kind: "customer", name: id, id, date: "2026-12-29",
    rep: "Hoàng Anh", team: "B1", ...fields });
}
const records: DB = {
  mine: make("mine", { assignedSaleId: "NV01" }),
  waiting: make("waiting"),
  other: make("other", { assignedSaleId: "NV05" }),
  south: make("south", { team: "N1", assignedSaleId: "NV01" }),
  missing: make("missing", { team: undefined }),
  phone: make("phone", { kind: "contact", customer: "mine" }),
  note: make("note", { kind: "note", target: "phone" }),
  hidden: make("hidden", { kind: "deal", customer: "other", rep: "" }),
  mixed: make("mixed", { kind: "deal", customer: "mine", contact: "hidden" }),
};
test("Q134 · Sale phải đúng đội và đúng mã, kể cả liên hệ, cơ hội và ghi chú", () => {
  assert.deepEqual(Object.keys(scope(records, "sale", me)), ["mine", "phone", "note"]);
  assert.deepEqual(Object.keys(scope(records, "sale", { ...me, sales: [] })), []);
  assert.deepEqual(Object.keys(scope(records, "sale", { ...me, team: "N1" })), []);
  assert.ok(!scope(records, "sale").mine);
  assert.ok(!scope(records, "sale").phone);
  assert.ok(!scope(records, "sale").hidden);
});
test("Q134 · tạo nhanh hoặc nhập tên mặc định không tự giao khách", () => {
  const next = teamChanges({}, {}, { ...empty(), rows: { waiting: make("waiting") } }, manager);
  assert.equal(next.rows.waiting.team, "B1");
  assert.equal(next.rows.waiting.rep, "");
  assert.equal(next.rows.waiting.assignedSaleId, undefined);
  assert.deepEqual(scope(next.rows, "sale", me), {});
  assert.equal(scope(records, "manager", manager).waiting.rep, "");
  assert.equal(records.waiting.rep, "Hoàng Anh");
});
test("Q134 · giao, giao lại và thu hồi quyền xem theo mã Sale", () => {
  const db = { waiting: records.waiting };
  function give(before: DB, id: string) {
    const allowed = scope(before, "manager", manager);
    const rows = { waiting: { ...before.waiting, name: "Khách " + id } };
    return teamChanges(before, allowed, { ...empty(), rows }, manager,
      new Map([["waiting", id]])).rows;
  }
  const first = give(db, "NV01");
  assert.equal(scope(first, "sale", me).waiting.assignedSaleId, "NV01");
  const second = give(first, "NV05");
  assert.deepEqual(scope(second, "sale", me), {});
  assert.ok(scope(second, "sale", { ...me, id: "NV05" }).waiting);
  assert.throws(() => give(first, "NV03"));
  assert.throws(() => give(first, "Hoàng Anh"));
  assert.throws(() => give(first, ""));
});
test("Q134 · Sale chỉ tạo cho mình, không nhận khách chờ hoặc tự đổi người", () => {
  const permitted = scope(records, "sale", me);
  const save = (row: Row) => teamChanges(records, permitted,
    { ...empty(), rows: { [row.id]: row } }, me);
  assert.equal(save(make("new")).rows.new.assignedSaleId, me.id);
  assert.throws(() => save({ ...records.waiting, name: "nhận" }));
  assert.throws(() => save({ ...records.mine, assignedSaleId: "NV05" }));
  assert.throws(() => save({ ...records.mine, team: "N1" }));
});

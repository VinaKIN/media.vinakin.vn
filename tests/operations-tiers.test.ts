import assert from "node:assert/strict";
import test from "node:test";
import { levels, roleTier, tierOptions, tierView, validView, restrictRow } from "../modules/settings/logic/operations-preview";

const broad = { ops: "0123456", scope: 3, metrics: ["Ngày công", "Lượt đi muộn"] };
const team = { ...broad, scope: 1, ops: "01234" };

test("Bốn cấp dùng chung nhãn, tài khoản kỹ thuật không mặc nhiên là Vận hành", () => {
  assert.deepEqual(Object.values(levels), ["Vận hành", "BLĐ", "Phòng ban", "Nhân viên"]);
  assert.equal(roleTier("admin"), undefined);
  assert.equal(roleTier("director"), "board");
  assert.equal(roleTier("manager"), "department");
  assert.equal(roleTier("sale"), "employee");
  for (const base of ["hr", "finance", "stock"]) {
    assert.equal(roleTier(base), "department");
    assert.equal(roleTier(base, "employee"), "employee");
    assert.deepEqual(tierOptions(base), ["department", "employee"]);
  }
  assert.throws(() => roleTier("sale", "department"));
  assert.throws(() => roleTier("hr", "operator"));
  assert.throws(() => roleTier("manager", "board"));
});

test("Q133 và Q134 · Trần cấp không mở rộng quyền của nhóm, phòng và cá nhân", () => {
  const limit = { ops: "01", scope: 2, metrics: ["Ngày công"] };
  assert.deepEqual(tierView(team, "department", limit), { ops: "01234", scope: 1, metrics: ["Ngày công"] });
  assert.equal(tierView(broad, "employee").scope, 0);
  assert.equal(tierView(broad, "department").scope, 2);
  const direct = restrictRow(team, { ops: "012", scope: 0, metrics: ["Lượt đi muộn"] });
  assert.deepEqual(tierView(direct, "employee", { ...limit, scope: 0 }), { ops: "12", scope: 0, metrics: [] });
  assert.equal(broad.scope, 3);
});

test("Chỉ xem tổng hợp không mở hồ sơ, nhập, xuất hay duyệt. Đổi lại khôi phục đúng quyền gốc", () => {
  assert.deepEqual(tierView(broad, "board", {ops:"0",scope:3,metrics:["Ngày công"]}),
    {ops:"0",scope:3,metrics:["Ngày công"]});
  assert.deepEqual(tierView(broad, "board", {ops:"",scope:0,metrics:[]}), {ops:"",scope:0,metrics:[]});
  assert.deepEqual(tierView(broad, "board"), broad);
  assert.equal(tierView(broad, "board", {ops:"01",scope:3,metrics:["Ngày công"]}).ops.includes("5"),false);
});

test("Từ chối cấu hình xem ngoài cấp, thao tác ghi hoặc chỉ số lạ", () => {
  const cap = { ops:"01", scope:2, metrics:["Ngày công"] };
  const check = (r: typeof cap) => validView(r, "department", broad.metrics);
  assert.ok(check(cap));
  for(const invalid of [{...cap,scope:3},{...cap,ops:"012"},{...cap,ops:"1"},{...cap,metrics:["Lương"]},
    {...cap,metrics:["Ngày công","Ngày công"]},{...cap,metrics:[]},{...cap,scope:-1}]) assert.equal(check(invalid),false);
});

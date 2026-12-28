import { test } from "node:test";
import assert from "node:assert/strict";
import { seed } from "../modules/teamspace/logic/model";
import { sample } from "../modules/teamspace/flow/logic/model";
import {
  advise,
  intentFor,
  reply,
} from "../modules/teamspace/flow/logic/advisor";
const day = "2026-12-27",
  s = sample(seed(day), day);
const ask = (q: string, role = "manager") => advise(s, role, day, "2026-12", q);
test("Nhận câu tiếng Việt và không dấu, không suy diễn ngoài chủ đề", () => {
  assert.equal(intentFor("Đơn nào đang chờ kế toán?"), "debt");
  assert.equal(intentFor("con thieu bao nhieu doanh so"), "outlook");
  assert.equal(intentFor("Đơn nào quá hạn?"), "late");
  assert.equal(intentFor("công việc nào chậm giao hàng"), "late");
  assert.equal(intentFor("cần duyệt doanh số"), "review");
  assert.equal(intentFor("bão có vào miền Bắc không"), null);
});
test("Trợ lý dẫn nguồn và tính thử theo quyền, không ghi lệnh", () => {
  const before = structuredClone(s);
  assert.equal(ask("Đơn nào quá hạn?").orders.length, 2);
  assert.equal(ask("Đơn nào đang chờ kế toán?").orders[0].id, "DH-052");
  assert.match(ask("Nếu DH-053 trễ sang tháng sau?").body, /516.000.000/);
  assert.equal(ask("DH-052", "NV000001").orders.length, 0);
  assert.equal(ask("doanh số tháng này", "NV000001").goal, undefined);
  assert.deepEqual(ask("DH-052", "NV000001"), ask("DH-888", "NV000001"));
  assert.equal(ask("Cho tôi xem lương DH-052").orders.length, 0);
  assert.equal(ask("Xóa DH-052").orders.length, 0);
  assert.ok(ask("DH-052").draft);
  assert.deepEqual(s, before);
});
test("Khách hỏi giá hoặc cam kết cần người phụ trách", () => {
  assert.match(reply("Có cam kết giá không").label, /Cần người/);
  assert.match(reply("xin chào").body, /khu vực/);
});

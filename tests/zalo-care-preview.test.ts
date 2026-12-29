import test from "node:test";
import assert from "node:assert/strict";
import {
  samples,
  filterCare,
  addDraft,
  replyStep,
  suggestOrder,
  orderStep,
} from "../lib/group/zalo-care-preview";
test("Lọc nhóm, trạng thái chờ và công trình liên kết", () => {
  const t = samples();
  assert.equal(filterCare(t, "", "group").length, 1);
  assert.equal(filterCare(t, "", "waiting").length, 2);
  assert.equal(filterCare(t, "CT-MAU-03", "all").length, 1);
});
test("Nhân viên soạn nháp, quản lý duyệt và nhân viên chỉ gửi mô phỏng", () => {
  let t = samples()[0];
  assert.equal(addDraft(t, "manager", "r", "Mẫu"), null);
  t = addDraft(t, "employee", "r", "Mẫu")!;
  assert.equal(replyStep(t, "employee", "r", "approve"), null);
  assert.equal(replyStep(t, "employee", "r", "simulate"), null);
  t = replyStep(t, "manager", "r", "approve")!;
  t = replyStep(t, "employee", "r", "simulate")!;
  assert.equal(t.replies[0].state, "simulated");
  assert.equal(replyStep(t, "employee", "r", "simulate"), null);
});
test("Tách mã và số lượng mẫu, xác nhận rồi mới duyệt đơn", () => {
  let t = samples()[0];
  t = suggestOrder(t, "employee")!;
  assert.equal(t.order?.qty, 4);
  assert.equal(orderStep(t, "manager"), null);
  t = orderStep(t, "employee")!;
  t = orderStep(t, "manager")!;
  assert.equal(t.order?.state, "approved");
  assert.equal(suggestOrder(samples()[2], "employee"), null);
});

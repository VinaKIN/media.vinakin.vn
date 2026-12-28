import test from "node:test";
import assert from "node:assert/strict";
import {
  assistantCommand,
  unfinishedCommand,
  promiseIn,
  reminderTime,
  reviewRisks,
} from "../modules/hub/logic/guided";
import {
  received,
  receiveLead,
  assignmentVersion,
  pendingLead,
} from "../modules/hub/logic/receipts";
import { seedAll } from "../lib/crm/sales-seed-web";
import { demoNow } from "../lib/group/demo";
import { empty } from "../lib/crm/sales-model";
import { execute, scope } from "../lib/crm/sales-store";
test("M10 · giữ phần nháp trước trợ lý và không gửi lệnh dở", () => {
  assert.deepEqual(assistantCommand("@Hoàng Anh giữ câu này @cSkH soạn tin"), {
    agent: "CSKH",
    draft: "@Hoàng Anh giữ câu này",
    question: "soạn tin",
  });
  assert.equal(assistantCommand("abc@example.test"), undefined);
  assert.equal(unfinishedCommand("@CS"), true);
  assert.equal(unfinishedCommand("@"), true);
  assert.equal(unfinishedCommand("@Hoàng Anh cùng kiểm tra"), false);
});
test("M12 · chỉ đề nghị nhắc và đợi giờ xác nhận ở Việt Nam", () => {
  assert.ok(promiseIn("Chiều em gửi báo giá."));
  assert.ok(promiseIn("Em sẽ kiểm tra và báo lại."));
  assert.equal(promiseIn("Em đã gửi báo giá chiều nay."), false);
  assert.equal(promiseIn("Nhận được rồi."), false);
  const now = Date.parse("2026-12-28T01:00:00Z");
  assert.equal(reminderTime("2026-12-28T08:00", now), undefined);
  assert.equal(reminderTime("2027-02-29T12:00", now), undefined);
  assert.equal(
    reminderTime("2026-12-28T08:01", now),
    "2026-12-28T01:01:00.000Z",
  );
});
test("M14 · nội bộ, khác hồ sơ và bản vẽ cũ, không tra mã ngoài quyền", () => {
  assert.equal(
    reviewRisks("Nội bộ KH-105", ["Ban ve v1.pdf"], ["KH-108"], 2).length,
    3,
  );
  assert.deepEqual(reviewRisks("Xin chào KH-108", [], ["KH-108"]), []);
  assert.equal(reviewRisks("", ["file.pdf"], []).length, 1);
  assert.equal(reviewRisks("Đã nhận", [], [], 3, true).length, 1);
});
const db = seedAll(demoNow);
const id = "TN-001",
  r = db[id],
  v = assignmentVersion(r, empty());
test("M13 · nhận một lần, có nhật ký, vẫn phải trả lời, không tự phân công", () => {
  const data = receiveLead(db, empty(), "sale", id, v, demoNow);
  assert.ok(received(scope({ ...db, ...data.rows }, "sale"), r, v));
  assert.equal(data.log.length, 1);
  assert.equal(data.rows[id], undefined);
  assert.equal(pendingLead(r), true);
  assert.equal(receiveLead(db, data, "sale", id, v, demoNow), data);
  for (const who of ["dealer", "director", "manager"] as const)
    assert.throws(() => receiveLead(db, empty(), who, id, v, demoNow));
  assert.throws(() => receiveLead(db, empty(), "sale", "TN-002", v, demoNow));
  assert.throws(() =>
    receiveLead(
      { ...db, [id]: { ...r, status: "Đã chuyển" } },
      empty(),
      "sale",
      id,
      v,
      demoNow,
    ),
  );
  const reassigned = execute(
    db,
    data,
    "manager",
    { id, action: "assign", rep: "Minh Khang", reason: "Đổi đầu mối" },
    demoNow,
  );
  assert.throws(() => receiveLead(db, reassigned, "sale", id, v, demoNow));
  const returned = execute(
    db,
    reassigned,
    "manager",
    { id, action: "assign", rep: "Hoàng Anh", reason: "Nhận lại" },
    demoNow,
  );
  assert.notEqual(assignmentVersion(returned.rows[id], returned), v);
  assert.throws(() => receiveLead(db, returned, "sale", id, v, demoNow));
});

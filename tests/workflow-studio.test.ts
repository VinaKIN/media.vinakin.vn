import { test } from "node:test";
import assert from "node:assert/strict";
import {
  execute,
  validate,
  condition,
  hasLoop,
  expand,
  safeRoles,
  eventKey,
  validBatch,
  sampleEvent,
  ensureRevision,
  assignPoint,
  requireActor,
  eventData,
  type Definition,
} from "../modules/teamspace/automation/logic/engine";
const rule: Definition = {
  name: "Sự kiện công việc",
  folder: "Hộp việc",
  app: 5,
  ev: 0,
  cond: 6,
  steps: [
    { a: 5, g: 7, body: "Mã [Mã phiếu]" },
    { a: 1, g: 0, body: "Báo [Người phụ trách]" },
  ],
};
const p = sampleEvent(0, 6);
test("Workflow · Khi Webhook thì HTTP thử, thay biến và chọn nhánh", () => {
  const x = execute(rule, p);
  assert.equal(x.st, 0);
  assert.equal(x.out[0].body, "Mã WF-018");
  assert.equal(x.out[0].target, "7");
  assert.equal(execute(rule, sampleEvent(1, 6)).st, 2);
  const other = execute(
    {
      ...rule,
      steps: [...rule.steps, { a: 4, g: 0, body: "Từ chối", otherwise: true }],
    },
    sampleEvent(1, 6),
  );
  assert.equal(other.st, 0);
  assert.deepEqual(
    other.out.map((x) => x.index),
    [2],
  );
});
test("Workflow · phân biệt điều kiện không đạt và hành động thiếu người nhận", () => {
  const d = { ...rule, cond: 1 };
  assert.equal(execute(d, sampleEvent(1, 1)).st, 2);
  const failure = execute(d, sampleEvent(2, 1), true);
  assert.equal(failure.pass, true);
  assert.equal(failure.st, 1);
  assert.equal(failure.out[0].ok, true);
  assert.equal(failure.out[1].ok, false);
});
test("Workflow · kiểm tra trước phát hành và trường đầu vào", () => {
  assert.ok(validate({ ...rule, steps: [] }));
  assert.ok(
    validate({ ...rule, steps: [{ ...rule.steps[0], body: "[Lương]" }] }),
  );
  assert.ok(validate({ ...rule, steps: [{ a: 5, g: 1, body: "Sai đích" }] }));
  assert.ok(validate({ ...rule, checks: [{ field: 1, op: 4, value: "3" }] }));
  assert.ok(!eventData.safeParse({ ...p, delivered: 11 }).success);
  assert.equal(
    expand("[Người phụ trách] / [Nguồn]", p),
    "Điều phối mẫu / Website",
  );
});
test("Workflow · kết hợp VÀ, HOẶC cho tám toán tử", () => {
  for (const [op, field, value, yes] of [
    [0, 2, "10", true],
    [1, 2, "10", false],
    [2, 0, "WF", true],
    [3, 0, "WF", false],
    [4, 2, "8", true],
    [5, 2, "20", true],
    [6, 1, "", false],
    [7, 1, "", true],
  ] as const) {
    const d = { ...rule, checks: [{ field, op, value }] };
    assert.equal(condition(d, p), yes);
    assert.equal(condition({ ...d, any: true }, p), true);
  }
});
test("Workflow · phục hồi không chạy lại bước thành công", () => {
  const old = execute(rule, p, true);
  assert.equal(old.st, 1);
  assert.equal(old.out[0].ok, true);
  const next = execute(rule, p, false, old.out);
  assert.equal(next.st, 0);
  assert.deepEqual(
    next.out.map((r) => r.attempts),
    [1, 2],
  );
  assert.equal(old.out[1].ok, false);
});
test("Workflow · bảo vệ xung đột, khóa trùng và chu trình", () => {
  assert.throws(() => ensureRevision(7, 6));
  assert.equal(eventKey(1, " A-1"), eventKey(1, "a-1"));
  assert.notEqual(eventKey(1, "A"), eventKey(2, "A"));
  assert.equal(
    hasLoop([
      [0, 1],
      [1, 2],
    ]),
    false,
  );
  assert.equal(
    hasLoop([
      [0, 1],
      [1, 2, 0],
    ]),
    true,
  );
  assert.equal(hasLoop([[3, 3]]), true);
});
test("Workflow · cấm tự duyệt và bảo vệ quản trị cuối cùng", () => {
  assert.throws(() => requireActor("manager", "approve", "manager"));
  assert.throws(() => requireActor("staff", "write"));
  assert.doesNotThrow(() => requireActor("director", "approve", "manager"));
  assert.throws(() => safeRoles([["1", "A", "Quản trị hệ thống"]], 0));
});
test("Workflow · nhập đúng thứ tự cột, chặn nguyên lô lỗi hoặc trùng", () => {
  const body = [
    ["Tên mẫu", "Tên luồng", "Thư mục"],
    ["A", "Thử 1", "Kinh doanh"],
  ];
  assert.equal(validBatch(body, [], ["A"])[0].idx, 0);
  assert.throws(() => validBatch([...body, body[1]], [], ["A"]));
  assert.throws(() => validBatch(body, ["thử 1"], ["A"]));
  assert.throws(() => validBatch(body, [], ["B"]));
});
test("Workflow · sửa việc giữ điểm, phát sinh cần duyệt và chỉ tính một lần", () => {
  let ids: string[] = [];
  for (const [extra, ok] of [
    ["", true],
    ["", true],
    ["PS1", false],
    ["PS1", true],
    ["PS1", true],
  ] as const)
    ids = assignPoint("A", extra, ok, ids);
  assert.deepEqual(ids, ["A", "A/PS1"]);
});

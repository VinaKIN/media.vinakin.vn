import test from "node:test";
import assert from "node:assert/strict";
import {
  seed,
  commit,
  move,
  deadline,
  visible,
  validate,
  removeStage,
  createTask,
  assign,
  reverse,
  field,
  possible,
  modes,
} from "../modules/teamspace/process/logic/board";
import { rows, fromRows } from "../modules/teamspace/process/logic/exchange";
const now = Date.parse("2026-12-26T09:00:00+07:00");
test("Bảng CABIN TẮM có 13 cột, hai bước số 2 riêng, 17 trường và 12 trường bắt buộc", () => {
  const f = seed(now).flows[0];
  assert.equal(f.stages.length, 13);
  assert.notEqual(f.stages[1].id, f.stages[2].id);
  assert.equal(f.fields.length, 17);
  assert.equal(f.fields.filter((x) => x.required).length, 12);
  assert.equal(
    deadline(now, 72, true),
    Date.parse("2026-12-30T09:00:00+07:00"),
  );
  assert.equal(deadline(now, 4, false), now + 14400000);
});
test("Từ kỹ thuật đến báo giá cần bản vẽ, kỹ thuật và việc con, đổi người và hạn đúng một lần", () => {
  const b = seed(now),
    f = b.flows[0],
    j = f.tasks.find((t) => t.stage === "tech")!;
  j.todo = [{ title: "Kiểm tra", by: 0, done: false }];
  const run = () => move(f, j, "quote", 0, now, {});
  assert.throws(run, /công việc/);
  j.todo[0].done = true;
  assert.throws(run, /Bản vẽ/);
  assert.equal(j.stage, "tech");
  move(f, j, "quote", 0, now, {
    files: { design: [{ id: "id", name: "banve.pdf" }] },
    data: { technician: "Tổ kỹ thuật" },
  });
  assert.equal(j.stage, "quote");
  assert.equal(j.owner, j.first);
  assert.equal(j.due, now + 48 * 3600000);
  assert.throws(run);
  assert.throws(() => move(f, j, "order", 0, now, {}));
  assert.throws(() => move(f, j, "tech", 0, now, {}), /lý do/);
  move(f, j, "tech", 0, now, { reason: "Kiểm tra lại" });
  assert.equal(j.log.at(-1)?.to, "tech");
});
test("Phiên bản, sai quyền, xung đột và hoàn tác nhóm", () => {
  const b = seed(now);
  const a = commit(b, 0, "abc", 0, now, "Sửa", (f) => {
    f.name = "Thử";
  });
  assert.equal(
    commit(a, 0, "abc", 0, now, "Sửa", () => assert.fail()),
    a,
  );
  assert.throws(
    () => commit(a, 0, "other", 0, now, "Sửa", () => {}),
    /thẻ khác/,
  );
  assert.throws(
    () => commit(b, 0, "invalid", 2, now, "Sửa", () => {}),
    /quyền/,
  );
  assert.throws(() =>
    commit(b, 0, "bad", 0, now, "Thử", (f) => {
      f.name = "Hỏng";
      removeStage(f, "tech");
    }),
  );
  assert.equal(b.flows[0].name, "CABIN TẮM");
});
test("Trả tùy chọn, quyền xem, nháp và trạng thái kết thúc", () => {
  const f = seed(now).flows[0],
    j = f.tasks.find((t) => t.stage === "tech")!;
  f.stages[2].back = "none";
  assert.throws(() => move(f, j, "review", 0, now, { reason: "Trả" }));
  assert.equal(visible(j, 99), false);
  const d = createTask(f, "Nháp", 0, now, {}, true);
  assert.throws(() => validate(f, d, "start"));
  assert.equal(visible(d, 2), false);
  assert.throws(() => move(f, d, "review", 0, now, {}));
  assert.throws(() => move(f, j, "failed", 0, now, {}));
  move(f, j, "failed", 0, now, { reason: f.reasons[0] });
  assert.throws(() => move(f, j, "done", 0, now, {}));
});
test("Excel dạng bảng gom đúng dòng, không chấp nhận mã trùng khác nội dung", () => {
  const f = seed(now).flows[0],
    t = f.tasks.find((j) => j.stage === "start")!;
  t.lines = ["Dòng A", "Dòng B"];
  const sheet = rows(f, [t], true);
  assert.equal(sheet.length, 3);
  const got = fromRows(f, sheet, "many");
  assert.equal(got.length, 1);
  assert.deepEqual(got[0].lines, t.lines);
  sheet[2][1] = "Khác tên";
  assert.throws(() => fromRows(f, sheet, "many"));
});
test("Bốn mức kéo ngược độc lập, quy tắc nhận và chặn người không thuộc nhóm", () => {
  const f = seed(now).flows[0],
    t = f.tasks[2],
    step = f.stages[2];
  step.allowed = ["start"];
  const actual = reverse.map((r) => {
    step.back = r;
    return possible(f, t)
      .map((s) => s.id)
      .filter((k) => ["start", "review"].includes(k));
  });
  assert.deepEqual(actual, [[], ["review"], ["start"], ["start", "review"]]);
  step.mode = modes[0];
  assert.equal(assign(f, t, step, 9, 0), -1);
  step.rules = [{ field: "product", value: t.data.product, owner: 4 }];
  assert.equal(assign(f, t, step, 3, 0), 4);
  step.rules = [];
  step.mode = modes[4];
  step.team = [1, 3];
  f.tasks = [t];
  assert.equal(assign(f, t, step, -1, 0.9), 3);
});
test("Điều kiện ẩn bỏ qua trường bắt buộc, khi hiện phải đúng ngày và đúng số", () => {
  const f = seed(now).flows[0],
    j = f.tasks[0];
  f.fields.push({
    ...field("visit", "Ngày hẹn", "", "Ngày"),
    when: "price",
    equals: "Có",
  });
  j.data.price = "Không";
  validate(f, j, "start");
  j.data.price = "Có";
  assert.throws(() => validate(f, j, "start"));
  j.data.visit = "2026-02-29";
  assert.throws(() => validate(f, j, "start"));
  j.data.visit = "2026-02-28";
  j.data.area = "2,5";
  validate(f, j, "start");
  j.data.area = "1e5";
  assert.throws(() => validate(f, j, "start"));
});
test("Sự kiện thử chỉ ghi đúng quy trình, bước và nhiệm vụ bị tác động", () => {
  const b = seed(now);
  b.flows[0].hooks = ["tech|all", "review|move"];
  const next = commit(b, 0, "hook", 0, now, "Đã chuyển 1 nhiệm vụ", (f) =>
    move(f, f.tasks[0], "review", 0, now, {}),
  );
  assert.equal(next.flows[0].events?.length, 1);
  assert.match(next.flows[0].events![0].what, /CT-001/);
  assert.equal(b.flows[0].tasks[0].stage, "start");
});

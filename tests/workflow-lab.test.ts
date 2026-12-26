import { test } from "node:test";
import assert from "node:assert/strict";
import { seed } from "../modules/teamspace/logic/model";
import {
  shortlist,
  preview,
  templates,
  sample,
  apply,
  revenue,
  amount,
  type Action,
  type Lab,
} from "../modules/teamspace/flow/logic/model";

const today = "2026-12-26",
  month = "2026-12",
  staff = seed(today);
function fresh() {
  return sample(staff, today);
}
function act(s: Lab, cmd: Action, who = "manager", when = today) {
  return apply(s, cmd, who, when, s.rev);
}
test("Q30, Q60 · không vượt bước công nợ, không tính giao thiếu, giao đủ chờ quản lý duyệt", () => {
  let s = fresh();
  const id = s.orders.find((o) => o.stage === "debt")!.id;
  const step = (actor: string, qty = 0) => {
    s = act(s, { kind: "next", id, qty }, actor);
  };
  const original = revenue(s, month);
  assert.throws(() => step("store"));
  assert.throws(() => step("manager"));
  step("accounts");
  step("store");
  step("ship", 1);
  assert.equal(revenue(s, month), original);
  assert.throws(() => step("manager"));
  assert.throws(() => step("ship", 99));
  step("ship", 3);
  assert.equal(revenue(s, month), original);
  step("manager");
  assert.equal(revenue(s, month), original + 48000000);
  assert.throws(() => step("manager"));
  s = act(
    s,
    { kind: "return", id, value: 3000000, note: "Trả một phần" },
    "manager",
    "2027-01-05",
  );
  assert.equal(revenue(s, month), original + 48000000);
  assert.equal(revenue(s, "2027-01"), -3000000);
  assert.throws(() =>
    act(s, { kind: "return", id, value: 46000000, note: "Vượt số còn lại" }),
  );
});
test("Phiên bản cũ, vai trò chỉ đọc, kỳ khóa không được ghi", () => {
  const s = fresh();
  const cmd: Action = { kind: "lock", period: month };
  assert.throws(() => apply(s, cmd, "manager", today, 1));
  assert.throws(() => act(s, cmd, "director"));
  const closed = act(s, cmd);
  assert.throws(() =>
    act(closed, {
      kind: "check",
      id: s.goals[0].id,
      value: 0,
      note: "Kiểm tra",
      confidence: "Cao",
    }),
  );
  assert.throws(() =>
    act(closed, {
      kind: "next",
      id: s.orders.find((o) => o.stage === "review")!.id,
    }),
  );
});
test("Q47 · chỉ tiêu từng chiều độc lập, điều chỉnh lũy kế không cộng chéo", () => {
  const s = fresh();
  assert.equal(amount(s, s.goals[0]), revenue(s, month));
  assert.equal(amount(s, s.goals[0]), 316000000);
  assert.equal(amount(s, s.goals[1]), 164000000);
  assert.equal(amount(s, s.goals[2]), 164000000);
  assert.equal(amount(s, s.goals[3]), 164000000);
  assert.equal(amount(s, s.goals[5]), 152000000);
  assert.equal(amount(s, s.goals[6]), 140000000);
});
test("Thử lại đúng một bước lỗi, không tăng số phiếu và không chạy lại khi đã thành công", () => {
  const s = fresh(),
    id = s.runs.find((r) => r.status === "Thất bại")!.id;
  const done = act(s, { kind: "retry", id });
  assert.equal(done.runs.length, s.runs.length);
  assert.equal(done.runs.find((r) => r.id === id)?.status, "Thành công");
  assert.throws(() => act(done, { kind: "retry", id }));
  assert.deepEqual(done.orders, s.orders);
  assert.deepEqual(done.goals, s.goals);
});
test("Gợi ý ít đơn nhất, không thay đổi doanh số đã duyệt", () => {
  const s = fresh(),
    orders = s.orders.filter((o) => o.stage !== "done");
  const plan = shortlist(orders, 184000000);
  assert.equal(plan.length, 3);
  assert.equal(
    plan.reduce((n, x) => n + x.total, 0),
    192000000,
  );
  assert.equal(shortlist(orders, 0).length, 0);
  assert.equal(shortlist(orders, 500000000).length, 6);
  assert.equal(revenue(s, month), 316000000);
});
test("Giữ bản đang chạy khi lưu nháp, mô phỏng không ghi dữ liệu và đúng ngưỡng", () => {
  const s = fresh(),
    id = s.flows[0].id,
    o = s.orders[4],
    before = structuredClone(s);
  const rule = {
    ...templates[0],
    condition: "Đạt ngưỡng" as const,
    limit: 24000000,
  };
  assert.equal(preview(rule, o, today).pass, true);
  assert.equal(preview({ ...rule, limit: 24000001 }, o, today).pass, false);
  assert.equal(preview({ ...rule, limit: 23999999 }, o, today).pass, true);
  assert.deepEqual(s, before);
  const draft = act(s, { kind: "draft", id, rule });
  assert.equal(draft.flows[0].versions.length, 1);
  const published = act(draft, { kind: "publish", id, rule });
  assert.equal(published.flows[0].versions.length, 2);
  assert.deepEqual(published.runs, s.runs);
  assert.throws(() => act(s, { kind: "draft", id, rule }, "director"));
  assert.throws(() =>
    act(s, {
      kind: "publish",
      id,
      rule: { ...rule, actions: ["Giao việc", "Giao việc"] },
    }),
  );
});
test("Lập một phiếu cho mã đơn, chặn trùng và việc con còn mở, trả lại có lý do", () => {
  let s = fresh();
  const data = { ...s.orders[0], doc: "DON-TEST", due: today };
  const a: Action = { kind: "order", data };
  assert.throws(() => act(s, a, "accounts"));
  s = act(s, a, "sale");
  const id = s.orders[0].id;
  assert.throws(() => act(s, a, "sale"));
  assert.equal(s.orders[0].stage, "intake");
  const task: Action = { kind: "sub", id, name: "Đối chiếu" };
  s = act(s, task, "sale");
  assert.throws(() => act(s, { kind: "next", id }, "sale"));
  s = act(s, task, "sale");
  s = act(s, { kind: "next", id }, "sale");
  assert.throws(() => act(s, { kind: "reject", id, note: "" }, "plant"));
  s = act(s, { kind: "reject", id, note: "Bổ sung hồ sơ" }, "plant");
  assert.equal(s.orders[0].stage, "intake");
  assert.equal(s.orders[0].id, id);
  s = act(s, { kind: "next", id }, "sale");
  s = act(s, { kind: "next", id }, "plant");
  assert.throws(() => act(s, { kind: "next", id }, "accounts"));
  s = act(s, { kind: "next", id }, "sale");
  assert.equal(s.orders[0].stage, "debt");
});
test("Chỉ chủ mục tiêu được cập nhật, không nhập đè doanh số tự động", () => {
  const s = fresh(),
    a: Action = {
      kind: "check",
      id: "G3",
      confidence: "Cao",
      note: "Kiểm tra",
      value: 1,
    };
  assert.throws(() => act(s, a, "NV000003"));
  const checked = act(s, a, "VNK01");
  assert.equal(checked.goals[3].updates[0].value, 164000000);
  const manual = act(s, { ...a, id: "G7", value: 92 });
  assert.equal(amount(manual, manual.goals[7]), 92);
  assert.equal(amount(s, s.goals[7]), 88);
  assert.throws(() => act(s, { ...a, id: "G7", value: -1 }));
  assert.equal(s.rev, 0);
});

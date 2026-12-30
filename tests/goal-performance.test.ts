import assert from "node:assert/strict";
import test from "node:test";
import {
  seed,
  actual,
  execute,
  makeGoal,
  score,
  weighted,
  viewable,
  waitingOn,
  schema,
  type Action,
  type Model,
} from "../modules/coordination/logic/model";
import {
  allocate,
  calculate,
  endDate,
  first,
  evaluateRule,
  ruleOf,
} from "../modules/coordination/logic/performance";
const run = (m: Model, a: Action, u = 0) =>
  execute(m, u, a, "2026-12-28T09:30:00Z", m.version);
const s = seed();
const draft: Action = {
  kind: "proposal",
  rule: {
    ...ruleOf(s, s.goals[0]),
    mode: "Công thức",
    expression: "MIN(110,X/T*100)",
    target: 30,
  },
  date: "2026-12-29",
  id: "MT01",
  reason: "Kế hoạch",
  draft: false,
};
const review: Action = {
  kind: "sign",
  id: "PC-1",
  approve: true,
  reason: "Kiểm tra đạt",
};
const blank = {
  ...first,
  id: "P1",
  name: "Tháng 1",
  start: "2027-01-01",
  asOf: "2027-01-15",
  end: "2027-01-31",
};
test("Bộ tính có kiểm tra số, độ dài, biến và thứ tự", () => {
  assert.equal(
    calculate("MIN(150, MAX(X,T) / T * 100)", { X: 15, T: 10 }),
    150,
  );
  assert.equal(calculate("-1+6/2*3-(4+1)", {}), 3);
  for (const exp of [
    "1 / 0",
    "T +",
    "X.W",
    "new Function()",
    "1 1",
    "constructor",
    "0-1",
    "(".repeat(240),
  ])
    assert.throws(() => calculate(exp, {}));
  const rule = ruleOf(s, s.goals[0]);
  assert.equal(evaluateRule({ ...rule, mode: "Nghịch" }, 48, 0), 50);
  assert.equal(evaluateRule({ ...rule, mode: "Nghịch" }, 0, 0), 100);
  assert.equal(
    evaluateRule(
      { ...rule, mode: "Theo bậc", expression: "0:0;50:70;100:120" },
      14,
      0,
    ),
    70,
  );
  assert.throws(() =>
    evaluateRule({ ...rule, mode: "Theo bậc", expression: "50:100" }, 50, 0),
  );
});
test("Duyệt độc lập, ngày hiệu lực, từ chối, nhật ký phiên bản", () => {
  const m = run(s, draft);
  assert.equal(m.goals[0].target, 24);
  assert.throws(() => run(m, review));
  assert.throws(() => run(m, draft));
  assert.throws(() => run(run(s, draft, 2), review, 2));
  assert.equal(
    run(m, { ...review, approve: false }, 2).proposals[0].state,
    "Từ chối",
  );
  const future = run(m, review, 2);
  assert.equal(future.goals[0].target, 24);
  const active = run(
    future,
    { kind: "advance", id: first.id, date: "2026-12-29" },
    2,
  );
  assert.equal(active.goals[0].target, 30);
  assert.equal(score(active, active.goals[0]), 60);
  assert.equal(active.proposals[0].before.target, 24);
  assert.throws(() =>
    run(active, { kind: "advance", id: first.id, date: "2026-12-23" }, 2),
  );
});
test("Chia chỉ tiêu không mất phần lẻ, cấm ghi đè vào cấp tổng", () => {
  assert.deepEqual(allocate(11, [40, 60]), [4, 7]);
  assert.throws(() => allocate(10, [50, 49]));
  let m = run(s, {
    kind: "newGoal",
    value: makeGoal("A", "Kiểm tra", 0, "hồ sơ", 11),
  });
  m = run(m, {
    kind: "allocate",
    id: "A",
    rows: [
      { ratio: 40, axis: "Showroom", owner: 1, scope: "Đà Nẵng" },
      { ratio: 60, axis: "Showroom", owner: 3, scope: "Hà Nội" },
    ],
  });
  const [a, b] = m.goals.filter((x) => x.parent === "A");
  assert.throws(() =>
    run(m, { kind: "checkin", id: "A", value: 1, reason: "Đã nhận" }),
  );
  assert.throws(() => run(m, { kind: "link", id: a.id, parent: "" }));
  m = run(m, { kind: "checkin", id: a.id, value: 4, reason: "Đã nhận" }, 1);
  assert.equal(actual(m, m.goals[0]), 4);
  assert.equal(
    weighted(m, [m.goals[0], m.goals.find((x) => x.id === a.id)!, b]),
    40,
  );
});
test("Ràng buộc trước sau, đóng vòng hỗn hợp, cải thiện không tăng KPI", () => {
  const link: Action = {
    kind: "scope",
    id: "MT01",
    scope: "Vận hành",
    axis: "Phòng ban",
    partners: ["Kỹ thuật"],
    requires: ["MT02"],
  };
  const m = run(s, link);
  assert.equal(waitingOn(m, m.goals[0]).length, 1);
  assert.throws(() => run(m, { ...link, id: "MT02", requires: ["MT01"] }));
  assert.throws(() => run(m, { kind: "link", id: "MT01", parent: "MT02" }));
  assert.throws(() =>
    run(m, { kind: "review", id: "MT01", reason: "Chốt", lock: true }),
  );
  const n = run(m, {
    kind: "remedy",
    id: "MT01",
    owner: 1,
    title: "Cải thiện",
    reason: "Thiếu bằng chứng",
    due: 30,
  });
  assert.equal(n.jobs[0].project, "MT01");
  assert.equal(n.jobs[0].goal, "");
});
test("Cập nhật nhiều dòng nguyên tử, hoàn tác có đối soát và chặn ghi trùng", () => {
  const a: Action = {
    kind: "sheet",
    rows: [
      { id: "MT01", value: 19, reason: "Biên bản" },
      { id: "MT02", value: 21, reason: "Hồ sơ" },
    ],
  };
  assert.throws(() => run(s, a, 1));
  assert.throws(() => run(s, { ...a, rows: [a.rows[0], a.rows[0]] }));
  const m = run(s, a);
  assert.equal(m.goals[0].base, 19);
  assert.throws(() => run(m, { kind: "undo" }, 1));
  const n = run(m, { kind: "undo" });
  assert.equal(n.goals[0].base, 18);
  assert.throws(() => run(n, { kind: "undo" }));
  assert.equal(s.goals[0].base, 18);
});
test("Sao chép kỳ khác ngày, duyệt hai chiều, đóng kỳ và bổ sung điều chỉnh riêng", () => {
  assert.equal(endDate("Quý", "2027-01-01"), "2027-03-31");
  assert.equal(endDate("Tháng", "2028-02-01"), "2028-02-29");
  const copied = run(s, { kind: "period", value: blank, copy: first.id });
  assert.equal(copied.goals.length, 9);
  assert.equal(copied.goals[5].base, 0);
  let m = run(s, { kind: "period", value: blank, copy: "" });
  const g = {
    ...makeGoal("X", "Kỳ thử", 1, "lần", 10),
    cycle: "P1",
    mode: "Nghịch" as const,
  };
  m = run(m, { kind: "newGoal", value: g });
  assert.equal(score(m, g), 0);
  m = run(m, { kind: "checkin", id: "X", value: 0, reason: "Đã đối chiếu" }, 1);
  assert.equal(score(m, m.goals[0]), 100);
  m = run(m, { kind: "self", id: "X", reason: "Đã đạt" }, 1);
  m = run(m, { kind: "review", id: "X", reason: "Đồng ý", lock: true });
  m = run(m, { kind: "freeze", id: "P1", reason: "Khóa kỳ" }, 2);
  assert.throws(() =>
    run(m, { kind: "review", id: "X", reason: "Mở", lock: false }),
  );
  assert.throws(() =>
    run(m, { kind: "newGoal", value: { ...g, id: "Y", title: "Sau khóa" } }),
  );
  m = run(m, { kind: "correct", id: "X", delta: 2, reason: "Bổ sung" }, 1);
  m = run(m, { kind: "validateCorrection", index: 0 });
  assert.equal(m.freezes[0].rows[0].value, 0);
  assert.equal(m.corrections[0].approved, 0);
});
test("Phân quyền mẫu, giữ bản cũ, không cho sửa qua vai trò đối soát", () => {
  assert.equal(viewable(s, 5, s.goals[0]), true);
  assert.throws(() =>
    run(s, { kind: "checkin", id: "MT01", value: 20, reason: "thử" }, 5),
  );
  assert.equal(
    viewable(run(s, { kind: "access", value: [] }, 2), 5, s.goals[0]),
    false,
  );
  const data = JSON.parse(JSON.stringify(s));
  delete data.periods;
  delete data.proposals;
  delete data.goals[0].cycle;
  assert.equal(schema.parse(data).goals[0].cycle, first.id);
});
test("Kỳ mẫu độc lập, sáu chiều và chứng từ bán hàng không cho nhập trùng", () => {
  assert.throws(() => run(s, { kind: "example" }));
  const m = run(s, { kind: "example" }, 2);
  const sample = m.goals.filter((g) => g.cycle === "VINAKIN-Q4");
  assert.equal(new Set(sample.map((g) => g.axis)).size, 6);
  assert.equal(actual(m, sample[0]), 1400000000);
  assert.equal(m.goals.filter((g) => g.cycle === first.id).length, 5);
  assert.throws(() => run(m, { kind: "example" }, 2));
  assert.throws(() =>
    run(
      m,
      { kind: "checkin", id: sample[0].id, value: 1600000000, reason: "Thử" },
      4,
    ),
  );
  const proposed = run(m, draft, 2);
  assert.equal(
    run(proposed, { ...review, id: proposed.proposals[0].id }, 9).proposals[0]
      .state,
    "Đã duyệt",
  );
});

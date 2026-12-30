import assert from "node:assert/strict";
import test from "node:test";
import {
  actual,
  execute,
  makeJob,
  makeGoal,
  pay,
  seed,
  weighted,
  assigned,
  canSee,
  schema,
  type Action,
  type Model,
} from "../modules/coordination/logic/model";
const run = (m: Model, a: Action, user = 0) =>
  execute(m, user, a, "2026-12-28T16:10:00+07:00", m.version);
const accept = {
  kind: "step",
  id: "CT-073",
  to: 4,
  reason: "Biên bản 73",
} as const;
test("Nghiệm thu, chống ghi trùng, giới hạn nhóm và xung đột hai phiên", () => {
  const m = seed();
  assert.equal(assigned(m, 1).length, 3);
  assert.ok(!canSee(0, 4));
  assert.throws(() => run(m, accept, 1));
  assert.throws(() => run(m, { ...accept, reason: "" }));
  const saved = run(m, accept);
  assert.equal(actual(saved, saved.goals[0]), 19);
  assert.equal(actual(m, m.goals[0]), 18);
  assert.throws(() => run(saved, accept));
  assert.throws(() => execute(saved, 0, accept, "2026", 0));
  assert.equal(saved.credits.length, 1);
});
test("Trả lại, làm lại và nghiệm thu chỉ tính một lần, không bỏ qua bước", () => {
  let m = run(seed(), { ...accept, to: 2 });
  assert.equal(m.jobs.find((j) => j.id === accept.id)?.round, 2);
  assert.throws(() => run(m, accept));
  m = run(m, { ...accept, to: 3 }, 1);
  assert.throws(() => run(m, accept));
  for (const c of m.jobs.find((j) => j.id === accept.id)!.checks)
    m = run(m, { kind: "check", id: accept.id, value: c }, 1);
  m = run(m, accept);
  assert.equal(m.credits.length, 1);
});
test("Quy trình phát sinh cần duyệt độc lập, có thể chặn ghi nhận KPI", () => {
  let m = seed();
  const j = {
    ...makeJob("PS01", "Lắp bổ sung", 1, 1, m.flows[0], false),
    project: accept.id,
    extra: accept.id,
    goal: "MT01",
  };
  m = run(m, { kind: "newJob", value: j }, 1);
  assert.throws(() => run(m, { kind: "newJob", value: j }, 1));
  m = run(m, { ...accept, id: j.id, to: 1 }, 1);
  assert.throws(() => run(m, { ...accept, id: j.id, to: 2 }, 1));
  for (const to of [2, 3, 4]) m = run(m, { ...accept, id: j.id, to });
  assert.equal(m.credits.length, 1);
  m = run(m, accept);
  assert.equal(m.credits.length, 2);
  const a = {
    kind: "settings",
    capacity: 4,
    alert: 1,
    auto: false,
    extra: false,
    connect: true,
  } as const;
  assert.throws(() => run(seed(), a, 1));
  assert.equal(run(run(seed(), a), accept).credits.length, 0);
});
test("Trọng số, mô phỏng và khóa chỉ tiêu", () => {
  let m = seed();
  assert.equal(pay(2000000, 75), 1500000);
  assert.equal(weighted(m, m.goals.slice(0, 1)), 75);
  m = run(m, { kind: "link", id: "MT02", parent: "MT01" });
  assert.throws(() => run(m, { kind: "link", id: "MT01", parent: "MT02" }));
  assert.equal(weighted(m, m.goals.slice(0, 2)), 91);
  m = run(m, { kind: "checkin", id: "MT01", value: 19, reason: "Xác nhận" }, 1);
  assert.throws(() =>
    run(m, { kind: "checkin", id: "MT01", value: 19, reason: "Lặp" }, 1),
  );
  m = run(m, {
    kind: "rule",
    id: "MT01",
    threshold: 98,
    target: 26,
    weight: 30,
    reason: "Kế hoạch mới",
  });
  assert.equal(m.rules.length, 1);
  m = run(m, { kind: "review", id: "MT01", reason: "Duyệt", lock: true });
  assert.throws(() => run(m, accept));
  assert.throws(() =>
    run(m, { kind: "review", id: "MT01", reason: "Duyệt", lock: true }, 1),
  );
});
test("Nhập theo lô nguyên tử và lưu sơ đồ theo phiên bản", () => {
  const m = seed(),
    g = makeGoal("G", "Chất lượng", 1, "lần", 10);
  assert.throws(() =>
    run(m, {
      kind: "bulk",
      rows: [
        { kind: "newGoal", value: g },
        { kind: "newGoal", value: g },
      ],
    }),
  );
  assert.equal(m.goals.length, 5);
  const flow = { ...m.flows[0], route: [0, 3], fast: true };
  const n = run(m, { kind: "flow", value: flow });
  assert.equal(n.jobs[0].route.length, 5);
  assert.deepEqual(makeJob("x", "y", 0, 0, n.flows[0], true).route, [0, 3, 4]);
  assert.throws(() =>
    run(m, { kind: "flow", value: { ...flow, route: [0, 1, 1, 3] } }),
  );
  assert.equal(schema.safeParse({ ...n, other: true }).success, false);
});

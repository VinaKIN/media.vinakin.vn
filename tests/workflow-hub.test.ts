import { test } from "node:test";
import assert from "node:assert/strict";
import { seed } from "../modules/teamspace/logic/model";
import { sample, apply } from "../modules/teamspace/flow/logic/model";
import {
  byDepartment,
  queueFilters,
  salesGoals,
  simulate,
  workQueue,
} from "../modules/teamspace/flow/logic/hub";

const day = "2026-12-26",
  period = "2026-12";
function fresh() {
  const b = seed(day);
  return { b, s: sample(b, day) };
}
test("Kịch bản trễ 72 triệu giữ số thực 316, còn 436 trước khi bù, tìm hai đơn thay thế", () => {
  const { s } = fresh(),
    copy = structuredClone(s);
  const g = salesGoals(s, "manager", period)[0];
  const base = simulate(s, g, day, []);
  assert.equal(base.forecast, 508000000);
  assert.equal(base.remaining, 184000000);
  const plan = simulate(s, g, day, ["DH-053"]);
  assert.equal(plan.actual, 316000000);
  assert.equal(plan.without, 436000000);
  assert.equal(plan.alternatives.length, 2);
  assert.equal(plan.forecast, 516000000);
  assert.equal(plan.gap, 0);
  const partial = simulate(s, g, day, ["DH-053", "DH-052"]);
  assert.equal(partial.forecast, 492000000);
  assert.equal(partial.gap, 8000000);
  assert.deepEqual(s, copy);
});
test("Không trộn doanh số các chiều, không lộ phiếu hoặc chỉ tiêu đồng nghiệp", () => {
  const { s, b } = fresh();
  const role = "NV000003";
  const goals = salesGoals(s, role, period);
  assert.equal(goals.length, 1);
  const plan = simulate(s, goals[0], day, []);
  assert.equal(plan.actual, 152000000);
  assert.ok(plan.base.every((o) => o.sale === role));
  assert.deepEqual(salesGoals(s, "NV000001", period), []);
  assert.equal(
    workQueue(s, b, "NV000001").some((x) => x.order),
    false,
  );
  for (const item of workQueue(s, b, role)) {
    if (item.order) assert.equal(item.order.sale, role);
    else
      assert.ok(
        b.tasks.some(
          (t) => t.id === item.id && [t.tech, t.sales].includes(role),
        ),
      );
  }
});
test("Không dự báo kỳ khóa, kỳ qua, đơn hỏng hoặc hạn ngoài kỳ", () => {
  const { s } = fresh(),
    g = s.goals[0];
  s.orders[0].stage = "failed";
  s.orders[1].due = "2027-01-01";
  const result = simulate(s, g, day, []);
  assert.equal(result.forecast, 500000000);
  assert.equal(simulate(s, g, "2027-01-01", []).forecast, 316000000);
  s.closed.push(period);
  assert.equal(simulate(s, g, day, []).base.length, 0);
  assert.deepEqual(salesGoals(s, "manager", "2027-01"), []);
});
test("Mỗi đơn đi đúng một bộ phận, hạn hôm nay không quá hạn, số trên thẻ khớp danh sách", () => {
  const { s, b } = fresh();
  const items = workQueue(s, b, "manager").filter((i) => i.order);
  assert.deepEqual(
    queueFilters(items, day, false).map((a) => a.length),
    [6, 2, 1, 2],
  );
  const groups = byDepartment(items, day);
  assert.equal(
    groups.reduce((n, g) => n + g.value, 0),
    296000000,
  );
  assert.equal(new Set(groups.flatMap((g) => g.rows.map((r) => r.id))).size, 6);
  assert.equal(groups.find((g) => g.id === "accounts")!.late, 1);
  assert.equal(groups.find((g) => g.id === "ship")!.late, 0);
  assert.deepEqual(
    queueFilters(items, day, true)[1].map((i) => i.id),
    ["DH-051"],
  );
});
test("Sau duyệt, đơn rời hàng chờ, cập nhật doanh số. Trả hàng đúng kỳ", () => {
  const { s, b } = fresh();
  const next = apply(s, { kind: "next", id: "DH-051" }, "manager", day, s.rev);
  assert.ok(!workQueue(next, b, "manager").some((x) => x.id === "DH-051"));
  assert.equal(simulate(next, s.goals[0], day, []).actual, 380000000);
  next.orders[0].returns.push({ value: 10000000, on: day, note: "Mẫu" });
  assert.equal(simulate(next, s.goals[0], day, []).actual, 370000000);
});
test("Duyệt hủy theo cấp, duyệt phát sinh sau nghiệm thu và việc con đang chặn", () => {
  const { s, b } = fresh();
  const t = b.tasks[0];
  b.tasks = [t];
  t.cancel = 1;
  const approval = (role: string) =>
    queueFilters(workQueue(s, b, role), day, true)[1].some(
      (x) => x.id === t.id,
    );
  assert.equal(approval("manager"), true);
  assert.equal(approval("director"), false);
  t.cancel = 2;
  assert.equal(approval("manager"), false);
  assert.equal(approval("director"), true);
  t.cancel = 3;
  assert.equal(
    workQueue(s, b, "manager").some((x) => x.id === t.id),
    false,
  );
  t.cancel = 0;
  t.stage = 3;
  t.extra = 1;
  assert.equal(approval("manager"), true);
  s.orders[1].steps = [{ name: "Bổ sung mã phiếu", done: false }];
  assert.match(
    workQueue(s, b, "manager").find((x) => x.id === "DH-052")!.reason,
    /Bổ sung mã phiếu/,
  );
});

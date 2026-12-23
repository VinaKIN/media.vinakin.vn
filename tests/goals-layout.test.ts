import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import { empty, list, type Role } from "../lib/crm/sales-model";
import { execute, scope, type Command } from "../lib/crm/sales-store";
import {
  datedGoal,
  goalsFor,
  localDay,
  saleValue,
  splitGoal,
  sum,
} from "../lib/crm/sales-calc";
import { reps } from "../lib/crm/presentation";
import { returnReport, serviceReport } from "../lib/crm/after-report";
import {
  arrange,
  blocksOf,
  boards,
  boardIds,
  checkPins,
  freshLayout,
  moveBlock,
  readLayout,
  sections,
  writeLayout,
  type Pin,
} from "../lib/crm/layout";

const base = seed(demoNow),
  today = localDay(demoNow),
  M = 1e6;
const run = (c: Command, role: Role, from = empty()) =>
  execute(base, from, role, c, demoNow);

test("shared-out targets always add up to the company target", () => {
  for (const goal of [0, 1, 999_999, 4300 * M, 6000 * M, 1_234_567_891])
    assert.equal(
      splitGoal(goal).reduce((a, b) => a + b),
      goal,
    );
  assert.deepEqual(splitGoal(6000 * M), [
    1800 * M,
    1500 * M,
    1400 * M,
    1300 * M,
  ]);
  const all = goalsFor(base.settings);
  all.forEach((goal, i) =>
    assert.equal(
      sum(reps, (r) => goalsFor(base.settings, r)[i]),
      goal,
    ),
  );
  assert.equal(datedGoal(all, "2026-10-01", "2026-12-18"), 17100 * M);
});
test("targets save only when people add up to the company, by the Director", () => {
  const goals = goalsFor(base.settings),
    repGoals = Object.fromEntries(
      reps.map((r) => [r, goalsFor(base.settings, r)]),
    );
  const save = (data: Command["data"]): Command => ({
    id: "settings",
    action: "save",
    data,
  });
  const saved = run(save({ goals, repGoals }), "director");
  assert.deepEqual(saved.rows.settings.repGoals, repGoals);
  assert.throws(() => run(save({ goals, repGoals }), "manager"), /Giám đốc/);
  const off = {
    ...repGoals,
    [reps[0]]: repGoals[reps[0]].map((n, i) => (i ? n : n + 1)),
  };
  assert.throws(() => run(save({ repGoals: off }), "director"), /phải bằng/);
  // Changing only the company figure later is refused as well.
  assert.throws(
    () => run(save({ goals: goals.map((n) => n + M) }), "director", saved),
    /phải bằng/,
  );
  const seen = scope({ ...base, ...saved.rows }, "sale").settings.repGoals!;
  assert.deepEqual(Object.keys(seen), [reps[0]]);
});
test("the return report equals the fall in sales, for every grouping", () => {
  const doc = list(base, "return").find((r) => r.status === "Chờ duyệt")!,
    after = run(
      { id: doc.id, action: "approve" },
      doc.creator === "manager" ? "director" : "manager",
    ),
    db = { ...base, ...after.rows };
  const from = "2026-12-01";
  const value = (d: typeof db) =>
    sum(list(d, "order"), (o) => saleValue(o, from, today));
  const digits = (text: string) => Number(text.replace(/[^\d]/g, ""));
  for (const by of ["Lý do", "Nhân viên", "Khách hàng", "Mã hàng"]) {
    const before = returnReport(base, list(base, "order"), from, today, by),
      rows = returnReport(db, list(db, "order"), from, today, by).rows;
    assert.equal(
      sum(before.rows, (r) => digits(r.cells[2])),
      0,
    );
    assert.equal(
      sum(rows, (r) => digits(r.cells[2])),
      doc.amount,
    );
  }
  if (db[doc.order!].recorded)
    assert.equal(value(base) - value(db), doc.amount);
  const mine = (r: { rep: string }) => r.rep === reps[0];
  const all = serviceReport(
    base,
    () => true,
    "2026-01-01",
    today,
    today,
    "Nhân viên",
  );
  assert.equal(
    sum(all.rows, (r) => r.docs.length),
    list(base, "warranty").length + list(base, "care").length,
  );
  assert.deepEqual(
    serviceReport(base, mine, "2026-01-01", today, today, "Nhân viên").rows.map(
      (r) => r.key,
    ),
    [reps[0]],
  );
});
test("a broken layout falls back, and roles do not overwrite each other", () => {
  for (const raw of [null, "", "{", "[]", "5", '{"sale":{"board":"x"}}'])
    assert.deepEqual(readLayout(raw, "sale"), freshLayout());
  const one = writeLayout(null, "sale", { ...freshLayout(), stars: ["A"] }),
    two = writeLayout(one, "manager", {
      ...freshLayout(),
      board: "khach-hang",
    });
  assert.deepEqual(readLayout(two, "sale").stars, ["A"]);
  assert.equal(readLayout(two, "manager").board, "khach-hang");
  // One damaged role does not cost the others their layout.
  const hurt = JSON.stringify({ ...JSON.parse(two), manager: { pins: 1 } });
  assert.deepEqual(readLayout(hurt, "manager"), freshLayout());
  assert.deepEqual(readLayout(hurt, "sale").stars, ["A"]);
});
test("blocks keep their order, drop unknown ones and gain new ones", () => {
  for (const id of boardIds) {
    const fresh = arrange(id);
    assert.equal(
      new Set(fresh.map((b) => b.id)).size,
      boards[id].blocks.length,
    );
    assert.ok(sections(fresh).every((s) => s.title));
  }
  const fresh = arrange("kinh-doanh"),
    moved = moveBlock(fresh, "co-hoi", 0),
    again = arrange("kinh-doanh", [
      { id: "khong-co", size: 1 },
      ...blocksOf(moved).slice(0, 5),
      { id: "co-hoi", size: 3 },
    ]);
  assert.equal(again[0].id, "co-hoi");
  assert.equal(again.length, fresh.length);
  assert.deepEqual(moveBlock(fresh, "thang", -1), fresh);
  assert.deepEqual(sections(moved)[0].title, "");
});
test("an alert is given once for each crossing", () => {
  const pin: Pin = {
    type: "metric",
    id: "doanh-so",
    base: 10,
    at: today,
    alert: "above",
    level: 20,
  };
  const at = (pins: Pin[], value: number | null) =>
    checkPins(pins, () => value, today);
  assert.equal(at([pin], 20), null);
  const first = at([pin], 21)!;
  assert.deepEqual(first[0].told, { at: today, value: 21 });
  assert.equal(at(first, 25), null);
  // Out of sight is not the same as back to normal.
  assert.equal(at(first, null), null);
  const back = at(first, 15)!;
  assert.equal(back[0].hit, false);
  assert.equal(at(back, 30)![0].told!.value, 30);
});

import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import { empty, list, type Row } from "../lib/crm/sales-model";
import { execute, latest, scope } from "../lib/crm/sales-store";
import {
  datedGoal,
  goalsFor,
  localDay,
  makeLine,
  pipeline,
  plus,
  sum,
  total,
} from "../lib/crm/sales-calc";
import { reps } from "../lib/crm/presentation";
import { approvalLevels, compareQuotes } from "../lib/crm/quote";
import { dealStats, missingToMove } from "../lib/crm/deal";
import { note, reminders, sortReminders } from "../lib/crm/reminders";

const db = seed(demoNow),
  today = localDay(demoNow);

test("two versions compare line by line and the gaps add up", () => {
  const line = (sku: string, qty: number) => makeLine(db[sku], qty, today),
    base = list(db, "quote")[0];
  const before: Row = {
      ...base,
      discount: 5,
      lines: [line("SP-01", 2), line("SP-04", 10), line("SP-04", 3)],
    },
    after: Row = {
      ...base,
      discount: 5,
      lines: [line("SP-01", 2), line("SP-04", 12), line("SP-05", 1)],
    };
  const rows = compareQuotes(before, after);
  assert.deepEqual(
    rows.map((x) => [x.sku, x.change]),
    [
      ["SP-01", "Giữ nguyên"],
      ["SP-04", "Đổi"],
      ["SP-04", "Bỏ"],
      ["SP-05", "Thêm"],
    ],
  );
  assert.equal(
    sum(rows, (x) => x.gap),
    total(after) - total(before),
  );
});
test("approval levels follow the quote's state", () => {
  const q = {
    ...list(db, "quote")[0],
    status: "Chờ duyệt",
    approval: ["manager", "director"],
    approved: ["manager"],
  } as Row;
  const states = (r: Row) => approvalLevels(r).map((x) => x.state);
  assert.deepEqual(states(q), ["Đã duyệt", "Đang chờ"]);
  assert.deepEqual(states({ ...q, approved: [] }), [
    "Đang chờ",
    "Chưa tới lượt",
  ]);
  assert.deepEqual(states({ ...q, approved: [], status: "Trả lại" }), [
    "Đã dừng",
    "Đã dừng",
  ]);
});
test("missing conditions agree with what the move command accepts", () => {
  for (const d of list(db, "deal").filter(
    (x) => x.status === "Đang mở" && x.rep && x.step! < 8,
  )) {
    const missing = missingToMove(db, d, (q) => latest(db, q));
    const move = () =>
      execute(
        db,
        empty(),
        "director",
        { id: d.id, action: "move", step: d.step! + 1 },
        demoNow,
      );
    if (missing.length) assert.throws(move, /Thiếu điều kiện/, d.id);
    else assert.equal(move().rows[d.id].step, d.step! + 1);
  }
  const first = list(db, "deal").find((x) => x.status === "Đang mở")!;
  assert.deepEqual(
    missingToMove(db, { ...first, step: 1, rep: "", note: "" }, () => true),
    ["người phụ trách", "nhu cầu"],
  );
});
test("deal figures by person add up to the whole pipeline", () => {
  const deals = list(db, "deal"),
    stats = dealStats(db, deals, [...reps], "2026-01-01", today),
    assigned = pipeline(
      deals.filter((d) => d.rep),
      db.settings,
    );
  assert.equal(
    sum(stats, (x) => x.forecast),
    assigned.forecast,
  );
  assert.equal(
    sum(stats, (x) => x.open),
    assigned.potential,
  );
  assert.equal(
    sum(stats, (x) => x.wins),
    deals.filter((d) => d.status === "Thắng").length,
  );
  assert.equal(
    sum(stats, (x) => x.goal),
    datedGoal(goalsFor(db.settings), "2026-01-01", today),
  );
});
test("reminders stay in scope, count unseen ones and come back when put off", () => {
  const all = reminders(db, "manager", today);
  assert.equal(new Set(all.map((x) => x.id)).size, all.length);
  // The two sample returns and the pending quote wait for a manager.
  assert.equal(
    all.filter((x) => x.group === "Chờ tôi duyệt" && x.record.kind === "return")
      .length,
    2,
  );
  const sale = reminders(scope(db, "sale"), "sale", today);
  assert.ok(sale.length);
  assert.ok(sale.every((x) => x.record.rep === reps[0]));
  assert.ok(!sale.some((x) => x.group === "Chờ tôi duyệt"));
  assert.deepEqual(reminders(scope(db, "dealer"), "dealer", today), []);

  const [a, b] = all;
  let noted = note([], [a.id], all);
  noted = note(noted, [b.id], all, plus(today, 3));
  const now = sortReminders(all, noted, today);
  assert.equal(now.listed.length, all.length - 1);
  assert.equal(now.fresh.length, all.length - 2);
  const later = sortReminders(all, noted, plus(today, 3));
  assert.equal(later.listed.length, all.length);
  assert.ok(later.fresh.some((x) => x.id === b.id));
  assert.equal(note(noted, [], [a]).length, 1);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  flowSummary,
  matchesState,
  windowSummary,
} from "../modules/teamspace/automation/logic/overview";

const runs = [
  { d: 0, app: 0, st: 1 },
  { d: 0, app: 0, st: 1, fixed: true },
  { d: 0, app: 0, st: 0 },
  { d: 6, app: 1, st: 0 },
  { d: 7, app: 0, st: 0 },
  { d: 13, app: 0, st: 3 },
  { d: 14, app: 0, st: 4 },
];

test("Workflow • tổng quan và lịch sử cùng nguồn, cùng khoảng ngày, giữ lần chạy gốc", () => {
  const selected = windowSummary(runs, 0, 6, "0", 6);
  assert.deepEqual(selected.current, runs.slice(0, 3));
  assert.equal(selected.span, 7);
  assert.deepEqual(selected.before, runs.slice(4, 6));
  assert.equal(selected.rate, 33.3);
  assert.equal(selected.current.filter((r) => matchesState(r, "1")).length, 2);
  assert.equal(selected.current.filter((r) => matchesState(r, "0")).length, 1);
  assert.deepEqual(selected.pending, [runs[0]]);
  assert.deepEqual(selected.rank, [{ app: 0, count: 3, pending: 1 }]);
});
test("Workflow • tổng theo ứng dụng và trạng thái khớp, kỳ trống không hiển thị tỷ lệ giả", () => {
  const selected = windowSummary(runs, 0, 6, "", 6);
  assert.equal(selected.rate, 50);
  assert.equal(
    selected.current.length,
    selected.rank.reduce((n, r) => n + r.count, 0),
  );
  const empty = windowSummary(runs, 0, 0, "4", 6);
  assert.equal(empty.rate, null);
  assert.deepEqual(empty.rank, []);
  assert.deepEqual(empty.pending, []);
  assert.equal(windowSummary(runs, 0, 0, "", 6).span, 1);
});
test("Workflow • luồng đang chạy có bản nháp vẫn chỉ tính một lần trong tổng", () => {
  const rollup = flowSummary([
    { on: true, live: {}, draft: {} },
    { on: false, live: {} },
    { on: false, draft: {} },
  ]);
  assert.deepEqual(rollup, { total: 3, on: 1, off: 1, draft: 2 });
});

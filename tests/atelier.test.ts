import { test } from "node:test";
import assert from "node:assert/strict";
import {
  slotProblem,
  initialBoard,
  move,
  parseBoard,
  saveBoard,
  groupStage,
  cashBands,
  inputRows,
  checkIntake,
  ruleCandidates,
  programs,
} from "../lib/crm/atelier";
const today = "2026-12-18";
test("Điều phối không đổi số đầu kỳ, chặn giao trùng, sai kỹ năng và phiếu đóng", () => {
  const board = initialBoard(today),
    job = board.jobs[0];
  assert.equal(board.jobs.length, 8);
  assert.match(slotProblem(board, { ...job, id: "BH-199" }), /Trùng/);
  assert.match(slotProblem(board, { ...job, team: "C" }), /kỹ năng/);
  assert.equal(slotProblem(board, { ...job, start: job.start + 2 }), "");
  assert.match(slotProblem(board, { ...job, start: 17 }), /giờ/);
  assert.ok(
    move(board, { ...job, start: job.start + 2 }).jobs[0].start ===
      job.start + 2,
  );
  assert.equal(board.jobs[0].start, job.start);
  assert.equal(parseBoard("not valid"), null);
  assert.equal(
    parseBoard(JSON.stringify({ ...board, jobs: [job, job] })),
    null,
  );
  const done: typeof job = { ...job, checks: [true, true, true], signed: true };
  assert.throws(() => move(move(board, done), job));
  assert.throws(() => move(board, { ...job, signed: true }));
});
test("Phiên cũ không thể ghi đè lịch ở thẻ khác", () => {
  const board = initialBoard(today),
    next = move(board, { ...board.jobs[0], start: 10 });
  assert.equal(saveBoard(board, null, next).revision, 1);
  assert.throws(() => saveBoard(board, JSON.stringify(next), next));
  assert.throws(() => saveBoard(board, "invalid", next));
});
test("Dự thu tách nợ quá hạn, đúng mốc ngày, không gộp khoản xa vào tuần cuối", () => {
  const x = cashBands(
    today,
    5,
    ["2026-12-17", "2026-12-18", "2026-12-24", "2026-12-25", "2027-01-22"].map(
      (date, i) => ({ date, amount: 100 + i }),
    ),
  );
  assert.deepEqual(
    x.map((b) => b.amount),
    [100, 203, 103, 0, 0, 0, 104],
  );
  assert.deepEqual(
    [1, 3, 4, 6, 7, 9, 10].map(groupStage),
    [0, 0, 1, 1, 2, 2, 3],
  );
});
test("Kiểm tra đầu vào giữ 0 đầu, từ chối công thức, phát hiện trùng trong lô và hồ sơ", () => {
  const data = inputRows(
    "Hà\t0912 345 678\tGERTIO\nBảo\t+84 912345678\tROMADIO\n=cmd\t0987654321\tKhác\nMinh\t0901234567\tKhóa\nAn\t\t",
  );
  assert.deepEqual(
    checkIntake(data, ["0901 234 567"]).map((x) => x.state),
    [
      "Sẵn sàng",
      "Trùng trong lô",
      "Cần kiểm tra",
      "Đã có hồ sơ",
      "Cần kiểm tra",
    ],
  );
  assert.equal(data[0].phone, "0912345678");
  assert.equal(new Set(programs.map((p) => p.id)).size, 26);
  assert.equal(ruleCandidates(programs[0], {}, today).length, 0);
});

import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import { scope } from "../lib/crm/sales-store";
import { list } from "../lib/crm/sales-model";
import { dues, debt, sum } from "../lib/crm/sales-calc";
import { figures } from "../lib/crm/workspace";
import { sliceValue } from "../lib/crm/dashboard";
test("Tổng hợp và danh sách công nợ cùng phạm vi, quy tắc không mở rộng quyền", () => {
  const db = seed(demoNow);
  assert.equal(list(db, "activity").length, 120);
  for (const role of ["director", "manager", "sale"] as const) {
    const visible = scope(db, role);
    const orders = list(visible, "order");
    const bands = cashBands(
      today,
      13,
      orders.flatMap((o) => dues(o)),
    );
    assert.equal(
      sum(bands, (b) => b.amount),
      sum(orders, debt),
    );
    for (const p of programs)
      for (const match of ruleCandidates(p, visible, today))
        assert.ok(visible[match.id]);
    const f = figures(visible, role, today, {});
    const panel = f.panels["luy-ke"],
      last = panel.slices.at(-1)!;
    assert.equal(
      sliceValue(panel, last),
      sliceValue(f.panels["doanh-so"], f.panels["doanh-so"].slices[0]),
    );
    if (role === "director") {
      assert.equal(sliceValue(panel, last), 4860000000);
      assert.equal(
        sliceValue(f.panels["da-thu"], f.panels["da-thu"].slices[0]),
        3720000000,
      );
      assert.equal(
        sliceValue(
          f.panels["con-phai-thu"],
          f.panels["con-phai-thu"].slices[0],
        ),
        1140000000,
      );
      assert.equal(f.f.forecast, 2671000000);
    }
  }
});
test("Chạy thử chỉ nhắc sau 5 ngày và bỏ báo giá đã kết thúc", () => {
  const db = seed(demoNow),
    quote = list(db, "quote")[0],
    rule = programs.find((r) => r.id === "quote-2")!;
  const r = { ...quote, status: "Đã gửi", sent: "2026-12-13" };
  assert.equal(rule.match(r, today, db), false);
  assert.equal(rule.match(r, "2026-12-19", db), true);
  assert.equal(rule.match({ ...r, status: "Đồng ý" }, "2026-12-19", db), false);
});

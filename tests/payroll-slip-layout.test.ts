import { test } from "node:test";
import assert from "node:assert/strict";
import { seedBook } from "../modules/payroll/run/book";
import {
  slipRows,
  slipMonth,
  slipNumber,
} from "../modules/payroll/run/slipRows";
import { lines } from "../modules/payroll/logic/public-sample";

function example() {
  let next = 0;
  return seedBook(() => String(++next)).periods.find(
    (c) => c.month === "2026-11",
  )!.rows[0];
}

test("Phiếu đủ 31 dòng theo mẫu, bao gồm số 0 và khoản chưa phân bổ", () => {
  const r = example();
  const rows = slipRows(r, false);
  assert.equal(rows.length, 31);
  assert.deepEqual(
    rows.map((row) => row.label),
    lines.map(([name]) => name),
  );
  assert.deepEqual(
    rows.slice(0, 4).map((row) => row.value),
    [r.employee.id, r.employee.name, r.employee.job, r.employee.target],
  );
  assert.equal(rows[4].value, undefined);
  assert.equal(rows[8].value, r.input.sales);
  assert.equal(rows[9].value, "85%");
  assert.equal(rows[12].value, 0);
  assert.equal(
    rows[13].value,
    r.insParts.reduce((a, b) => a + b, 0),
  );
  assert.equal(rows[16].value, undefined);
  assert.equal(rows[25].value, undefined);
  assert.equal(rows[30].value, r.net);
  assert.ok(!rows.some((row) => row.formula));
  r.employee.target = 0;
  assert.equal(slipRows(r, true)[9].value, undefined);
  assert.equal(slipNumber(1234567), "1,234,567");
  assert.equal(slipNumber(23.25), "23.25");
});

test("Chỉ lấy khoản được phép hiện, không cộng trùng hoa hồng hay trừ tạm ứng hai lần", () => {
  const r = example();
  r.extras = [
    {
      name: "Hoa hồng kiêm nhiệm",
      code: lines[22][1],
      amount: 300000,
      show: true,
      kind: "Thu nhập",
      formula: "3 * 100000",
    },
    {
      name: "Mục ẩn",
      code: lines[19][1],
      amount: 120000,
      show: false,
      kind: "Thu nhập",
      formula: "120000",
    },
  ];
  r.gross = 10420000;
  r.deduct = 720000;
  r.tax = 70000;
  r.input.advance = 200000;
  r.net = 9500000;
  const rows = slipRows(r, false);
  assert.equal(rows[19].value, undefined);
  assert.equal(rows[22].value, 300000);
  assert.deepEqual(
    rows.slice(-5).map((v) => v.value),
    [10420000, 650000, 9770000, 70000, 9500000],
  );
  assert.ok(!JSON.stringify(rows).includes("Mục ẩn"));
  assert.ok(!JSON.stringify(rows).includes("3 * 100000"));
  assert.equal(slipRows(r, true)[22].formula, "3 * 100000");
  assert.deepEqual(
    rows[30].details.map((v) => v.value),
    [10420000, 720000, 200000, 9500000],
  );
});

test("Ngày cuối tháng của kỳ phiếu khớp tháng ngắn, tháng dài và năm nhuận", () => {
  assert.equal(
    slipMonth("2026-11"),
    "Lương T11/2026 · 01/11/2026 – 30/11/2026",
  );
  assert.ok(slipMonth("2028-02").endsWith("29/02/2028"));
  assert.ok(slipMonth("2026-02").endsWith("28/02/2026"));
  assert.ok(slipMonth("2026-12").endsWith("31/12/2026"));
});

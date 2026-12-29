import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { initial } from "../modules/payroll/logic/catalog";
import { apply, seedBook } from "../modules/payroll/run/book";
import {
  type Book,
  type Role,
  type Action,
} from "../modules/payroll/run/model";
import { readXlsx } from "../shared/data/logic/sheet";
import {
  templateFile,
  inputRows,
  preview,
  standardDays,
} from "../modules/payroll/run/excel";
const cat = initial(),
  at = "2026-12-29T00:00:00.000Z";
const run = (b: Book, role: Role, a: Action) =>
  apply(b, role, a, cat, at, randomUUID);
function sample() {
  const b = seedBook(randomUUID),
    c = b.periods[0],
    period = c.id;
  const days = standardDays(b, c);
  const sealed = run(b, "hr", { op: "seal", period });
  return { b, c, period, days, sealed };
}
test("Q77 · tải và đọc lại mẫu theo vai trò, công không lẫn lương", async () => {
  const { c, days } = sample();
  for (const role of ["hr", "finance"] as const) {
    const [first, guide] = await readXlsx(templateFile(c, role, days).buffer);
    assert.ok(guide.rows.length >= 4);
    assert.equal(first.rows.length, 7);
    assert.ok(first.rows[0].includes("Họ tên"));
    assert.deepEqual(inputRows(first.rows, c, role, days), c.inputs);
    if (role === "hr") assert.ok(!JSON.stringify(first).includes("KPI"));
    else assert.ok(first.rows[0].includes("Tạm ứng"));
  }
});
test("Q77 · công lẻ, nhập cột đổi thứ tự, 0 xóa khoản, ô trống giữ giá trị cũ", () => {
  const { c, days } = sample();
  const hr = inputRows(
    [
      ["Ngày công", "Mã NV"],
      ["25,75", "NV02"],
    ],
    c,
    "hr",
    days,
  );
  assert.equal(hr[0].days, 25.75);
  const a = inputRows(
    [
      ["Mã", "KPI", "Làm thêm", "Hoa hồng"],
      ["NV02", "", "0", "1.250.000"],
    ],
    c,
    "finance",
    days,
  );
  assert.equal(a[0].kpi, 1500000);
  assert.equal(a[0].commission, 1250000);
  assert.equal(
    inputRows(
      [
        ["Mã", "KPI"],
        ["NV02", "0"],
      ],
      c,
      "finance",
      days,
    )[0].kpi,
    0,
  );
});
test("Chặn sai mã, công, kỳ, sửa cột đối chiếu và sai vai trò trước khi lưu", async () => {
  const { c, days } = sample();
  for (const row of [
    [
      ["Mã", "KPI"],
      ["NV01", "1"],
      ["NV01", "2"],
    ],
    [
      ["Mã", "KPI"],
      ["NV99", "1"],
    ],
    [
      ["Mã", "KPI"],
      ["NV01", "=1+1"],
    ],
    [
      ["Mã", "KPI"],
      ["NV01", "1.25"],
    ],
    [
      ["Mã", "Ngày công"],
      ["NV01", "22"],
    ],
    [
      ["Mã", "KPI", "KPI"],
      ["NV01", "1", "0"],
    ],
  ])
    assert.throws(() => inputRows(row, c, "finance", days));
  assert.throws(() =>
    inputRows(
      [
        ["Mã", "Ngày công"],
        ["NV01", "26.25"],
      ],
      c,
      "hr",
      days,
    ),
  );
  assert.throws(() =>
    inputRows(
      [
        ["Mã", "KPI"],
        ["NV01", "4000"],
      ],
      c,
      "hr",
      days,
    ),
  );
  const [sheet] = await readXlsx(templateFile(c, "finance", days).buffer);
  for (const title of ["Kỳ lương", "Họ tên", "Công đã ghi", "Đơn vị"]) {
    const copy = structuredClone(sheet.rows);
    const k = copy[0].indexOf(title);
    assert.notEqual(k, -1);
    copy[1][k] = "sai";
    assert.throws(() => inputRows(copy, c, "finance", days));
  }
});
test("Q77 · tính thử không ghi, chốt công rồi nhập và tính cả kỳ một lần", () => {
  const { b, c, period, sealed } = sample(),
    lines = [{ ...c.inputs[0] }];
  const before = JSON.stringify(b);
  const estimate = preview(b, c, cat, lines);
  assert.equal(JSON.stringify(b), before);
  assert.equal(estimate.rows[0].gross, 40000000);
  assert.equal(estimate.rows[0].insurance, 4200000);
  assert.equal(estimate.rows[0].tax, 1580000);
  assert.equal(estimate.rows[0].net, 34220000);
  const a: Action = { op: "importPay", period, lines };
  assert.throws(() => run(b, "finance", a));
  for (const r of ["hr", "director", "employee"] as const)
    assert.throws(() => run(sealed, r, a));
  const result = run(sealed, "finance", a),
    cycle = result.periods[0];
  assert.equal(cycle.status, 2);
  assert.equal(cycle.rows.length, 6);
  assert.equal(result.revision, sealed.revision + 1);
  assert.deepEqual(cycle.rows, estimate.rows);
  const recalc = run(result, "finance", {
    ...a,
    lines: [{ ...lines[0], advance: 100000 }],
  });
  assert.equal(recalc.periods[0].rows[0].net, 34120000);
  assert.equal(recalc.periods[0].rows[1].net, cycle.rows[1].net);
  assert.throws(() =>
    run(result, "finance", { ...a, lines: [{ ...lines[0], days: 25 }] }),
  );
  const submitted = run(result, "finance", { op: "submit", period });
  assert.throws(() => run(submitted, "finance", a));
  assert.throws(() =>
    run(result, "finance", { ...a, period: b.periods[1].id }),
  );
});
test("Không ghi nửa bảng khi một dòng có lỗi hoặc số công bị sửa", () => {
  const { c, period, sealed } = sample();
  const old = JSON.stringify(sealed);
  assert.throws(() =>
    run(sealed, "finance", {
      op: "importPay",
      period,
      lines: [
        { ...c.inputs[0], kpi: 1000000 },
        { ...c.inputs[1], days: 22 },
      ],
    }),
  );
  assert.equal(JSON.stringify(sealed), old);
});

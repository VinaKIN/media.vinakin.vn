import test from "node:test";
import assert from "node:assert/strict";
import {
  reconcile,
  readGrid,
  calculateExample,
  reconcilePoints,
} from "../modules/payroll/preview/reconcile.mjs";
const ok = {
  person: "NV-M01",
  month: "12/2026",
  ref: "EX-1",
  code: "CONG_THU_NHAP_KHAC",
  amount: "50000",
};
test("Tách đúng dòng hợp lệ, cùng mã trong lô bị giữ cả hai", () => {
  const a = reconcile([ok, ok, { ...ok, ref: "EX-2" }]);
  assert.deepEqual(
    a.map((x: { state: string }) => x.state),
    ["error", "error", "ok"],
  );
  assert.equal(a[2].amount, 50000);
});
test("Đã ghi thì bỏ trùng, khác số tiền phải dừng", () => {
  const recorded = reconcile([ok]);
  assert.equal(reconcile([ok], recorded)[0].state, "duplicate");
  assert.equal(
    reconcile([{ ...ok, amount: "50001" }], recorded)[0].state,
    "error",
  );
});
test("Kỳ khác, tổng phụ, số tiền sai, người khác bị từ chối", () => {
  for (const changes of [
    { month: "11/2026" },
    { person: "NV-M02" },
    { code: "TONG_THU_NHAP_KHAC" },
    { amount: "=2+2" },
    { amount: "-1" },
    { amount: "0" },
    { amount: "1000000000" },
  ])
    assert.equal(reconcile([{ ...ok, ...changes }])[0].state, "error");
});
test("Đọc bảng Excel dạng Tab và CSV, chặn trùng tiêu đề và cột lệch", () => {
  assert.equal(readGrid("A\tB\n1\t2").rows[0][1], "2");
  assert.equal(readGrid('A;B\n1;"x;y"').rows[0][1], "x;y");
  assert.throws(() => readGrid("A;A\n1;2"));
  assert.throws(() => readGrid("A;B\n1;2;3"));
});
test("Hoa hồng mẫu. Đủ tiền và thu một phần, mỗi trường hợp có và không ứng", () => {
  assert.deepEqual(
    [
      calculateExample(true, 0).pay,
      calculateExample(true, 300000).pay,
      calculateExample(false, 0).pay,
      calculateExample(false, 300000).pay,
    ],
    [9400000, 9100000, 9160000, 8860000],
  );
  assert.equal(calculateExample(true, 300000, 70000).pay, 9120000);
  assert.throws(() => calculateExample(true, -1, 100));
});
test("Điểm làm lại chỉ ghi một lần, phát sinh riêng cần duyệt", () => {
  const r = { id: "T", origin: "T", approved: true, points: 18 };
  const a = reconcilePoints([
    r,
    { ...r, id: "R" },
    { ...r, id: "PS1", extra: true, points: 2 },
    { ...r, id: "PS1", extra: true, points: 2 },
    { ...r, id: "PS2", extra: true, approved: false, points: 3 },
  ]);
  assert.equal(a.points, 20);
  assert.equal(a.trace.filter((x) => x.added).length, 2);
});

import sample from "../modules/payroll/preview/examples.json";
test("Danh mục minh họa và dòng phiếu khớp nhau", () => {
  const codes = new Set(sample.company.map((r) => r.id));
  assert.equal(codes.size, 202);
  assert.equal(sample.slip.length, 31);
  assert.equal(sample.available.length, 2);
  assert.equal(Object.keys(sample.review).length, 10);
  for (const id of Object.keys(sample.review)) assert.ok(codes.has(id));
  for (const line of sample.slip) {
    if (line.mapping)
      for (const code of line.mapping.split(" + "))
        assert.ok(codes.has(code), code);
  }
  for (const r of sample.company) {
    for (const token of r.f.match(/[A-ZĐ_][A-ZĐ0-9_]*/g) || [])
      assert.ok(codes.has(token), token);
  }
});

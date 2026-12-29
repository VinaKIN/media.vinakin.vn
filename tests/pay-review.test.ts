import test from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  change,
  initial,
  trial,
  validateItem,
  type Item,
} from "../modules/payroll/logic/catalog";

const state = initial();
const sample: Item = { ...blank(), code: "PC_THU", name: "Khoản thử" };
const save = (patch: Partial<Item>) =>
  validateItem({ ...sample, ...patch }, state.items);

test("Rà soát · công thức cố định sai không thể lưu", () => {
  assert.throws(() => save({ formula: "=1/0" }), /chia cho 0/);
  assert.throws(() => save({ formula: '="abc"' }), /kết quả số/);
  assert.throws(() => save({ cap: "=-1" }), /không được âm/);
  assert.doesNotThrow(() => save({ formula: "=IF(1=1,100,1/0)" }));
  assert.doesNotThrow(() => save({ formula: "=LUONG_CO_BAN/SO_CONG_CHUAN" }));
});
test("Rà soát · số tiền ở hai phía định mức, thuế một phần và số 0", () => {
  const row = {
    ...sample,
    cap: "=500000",
    exempt: "=200000",
    tax: "Miễn thuế một phần" as const,
  };
  assert.equal(
    trial({ ...row, formula: "=499999" }, state.items, {}),
    "499.999 đ · Chịu thuế 299.999 đ · Miễn thuế 200.000 đ",
  );
  assert.equal(
    trial({ ...row, formula: "=500000" }, state.items, {}),
    "500.000 đ · Chịu thuế 300.000 đ · Miễn thuế 200.000 đ",
  );
  assert.equal(
    trial({ ...row, formula: "=500001" }, state.items, {}),
    "500.000 đ · Đã áp định mức · Chịu thuế 300.000 đ · Miễn thuế 200.000 đ",
  );
  assert.equal(trial({ ...sample, formula: "=0" }, state.items, {}), "0 đ");
  assert.throws(() => save({ ...row, formula: "=199999" }), /phải nằm/);
});
test("Rà soát · tính thử không đưa ra số tiền khi còn thiếu hoặc trùng hai phần thuế", () => {
  const row = {
    ...sample,
    formula: "=100",
    tax: "Miễn thuế một phần" as const,
  };
  for (const patch of [{}, { taxable: "=70", exempt: "=30" }])
    assert.throws(
      () => trial({ ...row, ...patch }, state.items, {}),
      /một phần/,
    );
});
test("Rà soát · không nhận ngày không tồn tại kể cả trong dữ liệu nhập thử", () => {
  const date: Item = { ...sample, kind: "Ngày", nature: "Khác" };
  assert.equal(trial(date, [], { PC_THU: "2024-02-29" }), "2024-02-29");
  for (const s of ["2026-02-29", "2026-04-31", "2026-00-01", "2026-12-00"]) {
    assert.throws(() => trial(date, [], { PC_THU: s }), /ngày/i);
    assert.throws(() => save({ ...date, formula: '="' + s + '"' }), /ngày/i);
  }
});
test("Rà soát · xóa hàng loạt không phụ thuộc thứ tự tích chọn, không xóa nguồn đang dùng", () => {
  const origin = { ...sample, code: "PC_GOC" };
  const current = {
    revision: 1,
    items: [origin, { ...sample, formula: "=PC_GOC*0.1" }],
  };
  for (const codes of [
    ["PC_GOC", "PC_THU"],
    ["PC_THU", "PC_GOC"],
  ])
    assert.throws(
      () => change(current, { version: 1, op: { action: "remove", codes } }),
      /PC_GOC.*PC_THU/,
    );
  assert.deepEqual(
    current.items.map((v) => v.status),
    ["Đang theo dõi", "Đang theo dõi"],
  );
});
test("Rà soát · không âm thầm đổi đơn vị thành toàn công ty khi chọn kèm đơn vị con", () => {
  assert.throws(() => save({ units: ["VinaKIN", "Kho / Xưởng"] }), /đơn vị/i);
  assert.throws(() => save({ units: ["Công trình", "Công trình"] }), /đơn vị/i);
});

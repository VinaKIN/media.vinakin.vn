import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  validate,
  change,
  blank,
  trial,
  library,
  makeCode,
  examples,
  references,
  type Item,
  type Op,
} from "../modules/payroll/logic/catalog";
import { parseFormula, display } from "../modules/payroll/logic/formula";
const start = initial();
const run = (op: Op) => change(start, { version: 0, op });
const sample: Item = {
  ...blank(),
  name: "Phụ cấp thử",
  code: "PC_TEST",
  formula: "=LUONG_CO_BAN*1.5%",
};
const fx = (s: string) =>
  display(
    parseFormula("=" + s).run(() => {
      throw Error("Thiếu dữ liệu");
    }),
  );
test("Mốc 2 · 202 thành phần, hai mã chưa dùng, 15 hàm hệ thống hợp lệ", () => {
  assert.equal(start.items.length, 202);
  assert.equal(library.length, 139);
  assert.equal(start.items.filter((r) => r.origin === "Mặc định").length, 137);
  assert.equal(start.items.filter((r) => r.mode === "Mặc định").length, 15);
  validate(start.items);
  assert.equal(makeCode("Phụ cấp Đà Nẵng"), "PHU_CAP_DA_NANG");
  assert.equal(
    run({
      action: "add",
      codes: ["SO_THANG_CO_TREN_BANG_LUONG", "TONG_LUONG_NAM"],
    }).items.length,
    204,
  );
});
test("Tính thử · thập phân chính xác, ưu tiên, điều kiện, chuỗi, phần trăm, làm tròn", () => {
  assert.equal(fx("0.1+0.2=0.3"), "Đúng");
  assert.equal(fx("10+2*3"), "16");
  assert.equal(fx('IF(AND(1=1,OR(3<>3,2<=3)),"Có",1/0)'), "Có");
  assert.equal(
    fx(
      "SUM(MIN(1,3),MAX(2,4),ABS(-3),ROUND(1.55,1),ROUNDUP(0.01),ROUNDDOWN(3.7))",
    ),
    "13,6",
  );
  assert.equal(fx("100000000*1.5%"), "1.500.000");
  assert.equal(fx("ROUND(-1.5)"), "−2");
  assert.throws(() => fx("1/0"), /chia cho 0/);
  for (const s of ["=A(", "1+3", "=X.Y", "=IF(2)", "=1+2)", "=1+"])
    assert.throws(() => parseFormula(s));
});
test("Tính thử · định mức, thuế một phần và tổng theo phạm vi", () => {
  assert.equal(trial(sample, start.items, examples), "150.000 đ");
  assert.equal(
    trial(
      { ...sample, cap: "=100000", taxable: "=30000" },
      start.items,
      examples,
    ),
    "100.000 đ · Đã áp định mức · Chịu thuế 30.000 đ · Miễn thuế 70.000 đ",
  );
  assert.equal(
    trial(
      { ...sample, mode: "Cộng tổng", target: "LUONG_CO_BAN" },
      start.items,
      { LUONG_CO_BAN: "300;700" },
    ),
    "1.000 đ",
  );
  assert.throws(() => trial(sample, start.items, {}), /Nhập/);
  assert.deepEqual(references(sample), ["LUONG_CO_BAN"]);
});
test("Mốc 2 · kiểm tra thiếu mã, mã trùng và vòng qua nhiều dòng", () => {
  const add = (r: Partial<Item>) =>
    run({ action: "save", item: { ...sample, ...r } });
  assert.throws(() => add({ code: "TAM_UNG" }), /tồn tại/);
  assert.throws(() => add({ formula: "=CHUA_CO" }), /Không tìm/);
  assert.throws(() => add({ formula: "=PC_TEST" }), /vòng/);
  assert.throws(
    () =>
      validate([
        { ...sample, code: "A", formula: "=B+1" },
        { ...sample, code: "B", formula: "=A+1" },
      ]),
    /A → B → A/,
  );
  assert.throws(
    () => add({ tax: "Miễn thuế một phần", taxable: "=1", exempt: "=1" }),
    /Chỉ nhập/,
  );
  assert.throws(
    () =>
      run({
        action: "save",
        previous: "BHXH",
        item: { ...start.items.find((i) => i.code === "BHXH")!, type: "Khác" },
      }),
    /cố định/,
  );
});
test("Mốc 2 · lưu, chống ghi đè, ngừng theo dõi, xóa mềm và khôi phục", () => {
  const a = run({ action: "save", item: sample });
  assert.throws(
    () => change(a, { version: 0, op: { action: "stop", codes: ["PC_TEST"] } }),
    /thay đổi/,
  );
  const b = change(a, {
    version: 1,
    op: { action: "stop", codes: ["PC_TEST"] },
  });
  assert.equal(b.items[0].status, "Ngừng theo dõi");
  assert.throws(
    () => run({ action: "remove", codes: ["LUONG_CO_BAN"] }),
    /đang dùng/,
  );
  const c = change(b, {
    version: 2,
    op: { action: "remove", codes: ["PC_TEST"] },
  });
  assert.equal(c.items[0].status, "Đã xóa");
  assert.equal(
    change(c, { version: 3, op: { action: "restore", codes: ["PC_TEST"] } })
      .items[0].status,
    "Đang theo dõi",
  );
  assert.equal(start.items.length, 202);
});

import assert from "node:assert/strict";
import test from "node:test";
import { planImport } from "../lib/web/import";
import { reconcile } from "../lib/web/reconcile";

const header = "ma_khach,ten,dien_thoai,email,tinh,nguon";
const rows = Array.from({ length: 3183 }, (_, i) => {
  const n = String(i + 1).padStart(5, "0");
  return `${n},Khách giả định ${n},0900 000 ${String(i % 1000).padStart(3, "0")},k${n}@example.test,Hà Nội,Excel`;
});
const file = (lines: string[]) => Buffer.from("\uFEFF" + [header, ...lines].join("\r\n"));

test("C2 đủ 3.183 dòng, giữ nguyên mã, chạy lại không tạo thêm", () => {
  const plan = planImport(file(rows), new Set(), 3183);
  assert.equal(plan.read, 3183);
  assert.equal(plan.create.length + plan.match.length + plan.reject.length, 3183);
  assert.equal(plan.create[0].code, "00001");
  assert.equal(plan.create[0].consent, undefined);
  const again = planImport(file(rows), new Set(plan.create.map((r) => r.code)), 3183);
  assert.equal(again.create.length, 0);
  assert.equal(again.match.length, 3183);
  assert.notEqual(again.confirm, plan.confirm);
  assert.throws(() => planImport(file(rows.slice(1)), new Set(), 3183), /row_count/);
});

test("C2 mã có dấu cách, chữ thường, trùng, thiếu tên", () => {
  const plan = planImport(
    file([
      ' 0a B ,"Công ty ""Giả"", định",0900000001,,,',
      "0A B,Tên,+84900000001,,,",
      "X,Một,,,,",
      "X,Hai,,,,",
      "Y,,,,,",
      ",Không mã,,,,",
    ]),
    new Set(),
  );
  assert.deepEqual(plan.create.map((r) => r.code), [" 0a B ", "0A B"]);
  assert.equal(plan.create[0].name, 'Công ty "Giả", định');
  assert.deepEqual(plan.reject.map((r) => r.reason), ["duplicate_code", "duplicate_code", "no_name", "no_code"]);
  assert.deepEqual(plan.samePhoneRows, [[2, 3]]);
  assert.deepEqual(plan.paddedCodeRows, [2]);
});

test("file hỏng hoặc không phải UTF-8 thì không có kế hoạch nào", () => {
  assert.throws(() => planImport(file(["1,thiếu cột"]), new Set()), /csv_columns_row_2/);
  assert.throws(() => planImport(file(['1,"chưa đóng,,,,']), new Set()), /csv_unclosed_quote/);
  assert.throws(() => planImport(Buffer.from([0xff, 0xfe, 0x41]), new Set()), TypeError);
});

test("đối chiếu CRM với Drive", () => {
  const csv = (...lines: string[]) =>
    Buffer.from(["ma_ho_so,phien_ban,trang_thai,gia_tri,thoi_diem", ...lines].join("\n"));
  assert.deepEqual(
    reconcile(
      csv("A,1,quoting,10,x", "B,1,intake,,x"),
      csv("A,1,contract,11,x", "C,1,done,1,x"),
    ),
    { missingInCrm: ["C"], missingInDrive: ["B"], stageDiff: ["A"], valueDiff: ["A"] },
  );
});

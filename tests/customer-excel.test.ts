import assert from "node:assert/strict";
import test from "node:test";
import { GET, POST } from "../app/api/customers/route";
import { parseCustomers, template, labels, fields } from "../modules/customers/logic/template";
import { classify, holderNames, prepare, request } from "../modules/customers/logic/check";
import { columns, headings } from "../modules/excel/logic/catalog";
import { readXlsx, writeXlsx } from "../shared/data/logic/sheet";
import { readImport } from "../shared/data/logic/guided-import";

const read = (rows: string[][]) => parseCustomers([{ name: "Khách hàng", rows }]);
test("Mẫu Excel giữ các cột CRM, mã và số 0 đầu cùng vị trí dòng gốc", async () => {
  const [blank] = await readXlsx(template().buffer);
  assert.deepEqual(
    blank.rows[0].slice(0, columns.customer.length),
    columns.customer.map((k) => headings[k]),
  );
  assert.deepEqual(
    blank.rows[0],
    fields.map((k) => labels[k]),
  );
  blank.rows.push([], ["000012", "Khách mẫu", "0900000008", "", "0000000123"]);
  const file = new File([writeXlsx([blank])], "khach.xlsx");
  const rows = parseCustomers(await readImport(file));
  assert.deepEqual(
    [rows[0].line, rows[0].id, rows[0].phone, rows[0].taxId],
    [3, "000012", "0900000008", "0000000123"],
  );
  assert.equal(request.safeParse({ op: "preview", rows }).success, true);
  for (const bad of [
    { ...rows[0], owner: "tự giao" },
    { ...rows[0], name: "a\0b" },
  ])
    assert.equal(request.safeParse({ op: "preview", rows: [bad] }).success, false);
  assert.throws(() => read([["Tên"], ["Khách"]]), /Thiếu/);
  assert.throws(
    () =>
      read([
        ["Mã", "Tên", "Mã KH"],
        ["001", "Khách"],
      ]),
    /cùng ý nghĩa/,
  );
  assert.throws(
    () =>
      read([
        ["Mã", "Tên", "Ghi thêm"],
        ["001", "Khách"],
      ]),
    /ngoài mẫu/,
  );
});
test("Tách toàn bộ cặp trùng, cả dòng đầu, phân biệt nghi trùng, dòng lỗi và người phụ trách", () => {
  const rows = read([
    ["Tên khách hàng", "Mã KH", "SĐT", "Email", "MST", "Phụ trách"],
    ["Công ty A", "KH 01", "0900000009"],
    ["Công ty B", "kh01"],
    ["Công ty C", "03", "+84 (0) 900 000 009"],
    ["Mẫu D", "04", "", "D@example.test"],
    ["Mẫu E", "05", "", "d@example.test"],
    ["Mẫu F", "06", "", "", "0012345678-002"],
    ["Mẫu G", "07", "", "", "0012345678002"],
    ["Nhôm Đỏ", "08"],
    ["NHOM DO", "09"],
    ["Sai mã", "10", "", "", "", "ngoài đội"],
    ["", "11", "900000008", "x", "123"],
    ["Mới", "12", "", "", "", "sale"],
  ]);
  const checked = prepare(rows, "me", new Set(["sale"]));
  const result = classify(checked, []);
  assert.deepEqual(
    result.map((r) => r.status),
    [...Array(7).fill("duplicate"), "possible", "possible", "error", "error", "valid"],
  );
  assert.equal(checked.at(-1)?.owner, "sale");
  assert.equal(checked[0].owner, "me");
  assert.equal(result[10].reasons.length, 4);
  assert.deepEqual(result[0].reasons, ["Mã giống dòng 3", "Điện thoại giống dòng 4"]);
});
test("Nhận người phụ trách theo họ tên, không đoán khi hai người trùng tên", () => {
  const names = holderNames([
    { actor: "a1", label: "Nguyễn  Văn An" },
    { actor: "b1", label: "Lê Bình" },
    { actor: "b2", label: "Lê Bình" },
    { actor: "c1", label: null },
  ]);
  const rows = read([
    ["Mã", "Tên", "Phụ trách"],
    ["1", "Khách một", "nguyễn văn an"],
    ["2", "Khách hai", "Lê Bình"],
    ["3", "Khách ba", ""],
    ["4", "Khách bốn", "Nguyen Van An"],
  ]);
  const checked = prepare(rows, "me", new Set(["a1", "b1", "b2", "c1"]), names);
  assert.deepEqual([checked[0].owner, checked[2].owner], ["a1", "me"]);
  assert.deepEqual(
    checked.map((r) => r.problems.length),
    [0, 1, 0, 1],
  );
});
test("Đóng điểm nhập khách trên bản tĩnh và từ chối yêu cầu thiếu phiên ở bản nội bộ", async (t) => {
  const old = process.env.CRM_GROUP_MODE;
  t.after(() => {
    if (old === undefined) delete process.env.CRM_GROUP_MODE;
    else process.env.CRM_GROUP_MODE = old;
  });
  const url = "https://example.test/api/customers";
  process.env.CRM_GROUP_MODE = "preview";
  assert.equal((await GET(new Request(url))).status, 404);
  process.env.CRM_GROUP_MODE = "authenticated";
  assert.equal((await GET(new Request(url))).status, 401);
  assert.equal((await POST(new Request(url, { method: "POST", body: "{}" }))).status, 401);
});

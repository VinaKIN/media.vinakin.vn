import assert from "node:assert/strict";
import { test } from "node:test";
import { readSheets, writeXlsx, parseText } from "../shared/data/logic/sheet";

const ns =
  'xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const workbook = (formula = "") =>
  writeXlsx([{ name: "Nhân sự", rows: [] }], {
    styles: `<x:styleSheet ${ns}><x:cellXfs count="2"><x:xf/><x:xf numFmtId="14"/></x:cellXfs></x:styleSheet>`,
    worksheet: () => `<x:worksheet ${ns}><x:sheetData>
 <x:row r="1"><x:c r="A1" t="inlineStr"><x:is><x:t>Ngày vào làm</x:t></x:is></x:c></x:row>
 <x:row r="2" />
 <x:row r="4"><x:c r="A4" t="n" s="1">${formula}<x:v>46027</x:v></x:c></x:row>
 <x:row r="6"><x:c r="A6" t="d"><x:v>2026-01-05T00:00:00.000Z</x:v></x:c></x:row>
 </x:sheetData></x:worksheet>`,
  }).buffer;
test("Nhận ô ngày có tiền tố XML và giữ số dòng gốc của Excel", async () => {
  const lines: number[][] = [];
  const [sheet] = await readSheets(
    "bang.xlsx",
    workbook(),
    true,
    undefined,
    lines,
  );
  assert.deepEqual(sheet.rows, [
    ["Ngày vào làm"],
    ["2026-01-05"],
    ["2026-01-05"],
  ]);
  assert.deepEqual(lines, [[1, 4, 6]]);
});
test("Thẻ công thức có tiền tố cũng phải bị chặn", async () => {
  await assert.rejects(
    readSheets("bang.xlsx", workbook("<x:f>1+1</x:f>"), true),
    /Ô A4 .*công thức/,
  );
});
test("Dòng CSV có ô nhiều dòng và dòng trắng giữ đúng vị trí khi báo lỗi", () => {
  const lines: number[] = [];
  const rows = parseText('\nMã;Họ tên\r\nX;"Hai\ndòng"\r\n\nY;Lan', lines);
  assert.deepEqual(rows, [
    ["Mã", "Họ tên"],
    ["X", "Hai\ndòng"],
    ["Y", "Lan"],
  ]);
  assert.deepEqual(lines, [2, 3, 6]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  presentation,
  applyChange,
} from "../modules/teamspace/logic/directory";
import { intakeFields, guessMapping } from "../modules/teamspace/logic/intake";
import { readSheets, writeXlsx } from "../shared/data/logic/sheet";
const day = "2026-12-30";
const book = presentation(day);
const list = intakeFields(book, day);
const header = [
  "Mã nhân viên",
  "Họ và tên",
  "Bộ phận",
  "Chức danh",
  "Ngày vào làm",
  "Ca làm việc",
];
test("Hai tiêu đề cùng nghĩa phải chọn thủ công trong chế độ hồ sơ đầy đủ", () => {
  const mapped = guessMapping(list, [...header, "Họ tên"]);
  assert.equal(mapped[list.findIndex((f) => f.key === "name")], -1);
  assert.equal(mapped[list.findIndex((f) => f.key === "org")], 2);
});
test("Hồ sơ 6 cột không suy đoán chi nhánh, hồ sơ mở rộng giữ nơi làm việc", async () => {
  const lines: number[][] = [];
  const first = [
    "NV-VK1",
    "Nhân viên thử",
    "VP",
    "Kinh doanh miền Bắc",
    "05/01/2026",
    "HC",
  ];
  const sheets = await readSheets(
    "thu.xlsx",
    writeXlsx([
      { name: "Hướng dẫn", rows: [["Chỉ dùng dữ liệu thử"]] },
      {
        name: "Hồ sơ",
        rows: [
          [...header, "Chi nhánh"],
          first,
          [],
          ["NV-VK2", ...first.slice(1), "Hà Nội"],
        ],
      },
    ]).buffer,
    true,
    undefined,
    lines,
  );
  const [heads, ...people] = sheets[1].rows;
  assert.deepEqual(lines[1], [1, 2, 4]);
  const map = guessMapping(list, heads);
  const rows = people.map((r) =>
    Object.fromEntries(list.map((f, i) => [f.key, r[map[i]] ?? ""])),
  );
  const saved = applyChange(
    book,
    "hr",
    "NV-VK1",
    { kind: "import", rows },
    day + "T03:00:00Z",
    book.rev,
  );
  assert.equal(
    saved.directory?.profiles["NV-VK1"].base.branch,
    "Chưa xác định",
  );
  assert.equal(saved.directory?.profiles["NV-VK2"].base.branch, "Hà Nội");
  assert.equal(saved.staff.length, book.staff.length + 2);
});

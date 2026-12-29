import { test } from "node:test";
import assert from "node:assert/strict";
import { readSheets, writeXlsx } from "../shared/data/logic/sheet";
import {
  needsReview,
  reviewBatch,
} from "../modules/teamspace/automation/logic/engine";

const columns = ["Tên luồng", "Thư mục", "Tên mẫu"];
const row = (name: string) => [name, "Điều phối", "Giao việc"];
const templates = ["Giao việc"];

test("Workflow · tên trùng vẫn được xem trước, giữ nguyên chính tả và dấu", () => {
  const nfd = "Hủy   đơn".normalize("NFD");
  const result = reviewBatch(
    [columns, row(nfd), row("HỦY ĐƠN"), row("Huy don"), row("Hủy đơn")],
    ["Hủy đơn"],
    templates,
  );
  assert.deepEqual(result.map(needsReview), [true, true, false, true]);
  assert.equal(result[0].name, nfd);
  assert.equal(result[0].existingName, "Hủy đơn");
  assert.equal(result[1].previousLine, 2);
  assert.equal(result[3].previousLine, 2);
});

test("Workflow · hàng trống trong Excel và CSV vẫn tính vào số dòng nguồn", async () => {
  const rows = [columns, [], row("Tạo việc"), [], row("Tạo  việc")];
  const file = writeXlsx([
    { name: "Workflow", rows },
    { name: "Khác", rows },
  ]);
  const csv = new TextEncoder().encode(
    rows.map((r) => r.join(";")).join("\r\n"),
  );
  for (const [name, bytes] of [
    ["mẫu.xlsx", file],
    ["mẫu.csv", csv],
  ] as const) {
    const positions: number[] = [];
    const sheets = await readSheets(name, bytes.buffer, true, positions);
    assert.deepEqual(positions, [1, 3, 5]);
    assert.deepEqual(sheets, await readSheets(name, bytes.buffer));
    const result = reviewBatch(sheets[0].rows, [], templates, positions);
    assert.deepEqual(result.map(needsReview), [false, true]);
    assert.equal(result[1].line, 5);
    assert.equal(result[1].previousLine, 3);
    assert.throws(
      () => reviewBatch(sheets[0].rows, [], [], positions),
      /Dòng 3/,
    );
  }
});

test("Workflow · cảnh báo trùng không bỏ qua lỗi bắt buộc hoặc giới hạn lô", () => {
  const rows = Array.from({ length: 100 }, () => row("Việc trùng"));
  assert.equal(
    reviewBatch([columns, ...rows], [], templates).filter(needsReview).length,
    99,
  );
  assert.throws(
    () => reviewBatch([columns, ...rows, rows[0]], [], templates),
    /100/,
  );
  assert.throws(
    () => reviewBatch([columns, rows[0], [], row("")], [], templates),
    /Dòng 4 thiếu tên/,
  );
  assert.throws(
    () =>
      reviewBatch(
        [columns, rows[0], ["Việc trùng", "", "Giao việc"]],
        [],
        templates,
      ),
    /thiếu thư mục/,
  );
  assert.throws(
    () => reviewBatch([columns, row("Tên")], [], ["Khác"]),
    /không được hỗ trợ/,
  );
});

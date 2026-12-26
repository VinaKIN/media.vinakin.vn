import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readPins,
  movePin,
  searchApp,
} from "../components/crm/launcher-behavior";

const preview = [
  "people",
  "hr",
  "workflow",
  "payroll",
  "chat",
  "business",
  "marketing",
];
test("Ghim tối đa bốn mục hợp lệ, cho phép bỏ hết và không tự thêm mục ngoài quyền", () => {
  const main = ["hr", "chat", "business", "marketing"];
  assert.deepEqual(readPins(null, preview), [
    "people",
    "workflow",
    "hr",
    "payroll",
  ]);
  assert.deepEqual(readPins("[]", preview), []);
  assert.deepEqual(readPins('["people","chat","chat","hr","invalid"]', main), [
    "chat",
    "hr",
  ]);
  assert.deepEqual(
    readPins(JSON.stringify(preview), preview),
    preview.slice(0, 4),
  );
  assert.deepEqual(readPins("bad input", main), readPins(null, main));
  assert.deepEqual(readPins('["workflow"]', main), readPins(null, main));
});
test("Kéo thả hai chiều không nhân đôi hoặc làm rơi mục đã ghim", () => {
  const pins = readPins(null, preview);
  const moved = movePin(pins, "hr", 0);
  assert.deepEqual(moved, ["hr", "people", "workflow", "payroll"]);
  assert.deepEqual(movePin(moved, "hr", 2), pins);
  assert.equal(movePin(pins, "chat", 0), pins);
  assert.deepEqual(movePin([], "chat", 4), ["chat"]);
  assert.deepEqual(movePin(["hr", "chat"], "business", 1), [
    "hr",
    "business",
    "chat",
  ]);
});
test("Tìm không dấu theo tên và mô tả", () => {
  assert.equal(searchApp("  BẢNG LƯƠNG "), "bang luong");
  assert.ok(searchApp("Nhân sự Chấm công và đơn từ").includes("don tu"));
});

import test from "node:test";
import assert from "node:assert/strict";
import { permissionMenu, permissionSection, activeOperations } from "../modules/settings/logic/system-preview";

test("Phân quyền dùng năm nhóm, đủ mười liên kết cũ, mỗi liên kết thuộc đúng một nhóm", () => {
  assert.equal(permissionMenu.length, 5);
  assert.equal(permissionMenu.flatMap(item => item.pages).length, 10);
  for (let n = 1; n <= 10; n++) {
    const group = permissionSection("3." + n);
    assert.ok(group);
    assert.equal(permissionSection(group.to), group);
  }
  assert.equal(permissionSection("3.7")?.to, "3.10");
  assert.equal(permissionSection("3.8")?.to, "3.1");
  assert.equal(permissionSection("3.5")?.to, "3.4");
  assert.equal(permissionSection("3.9")?.to, "3.6");
  assert.equal(permissionSection("7.1"), undefined);
});

test("Quyền nhập tay, Excel, xuất và duyệt hiển thị độc lập theo mã được cấp", () => {
  assert.deepEqual(activeOperations("0123"), ["Xem tổng hợp", "Xem chi tiết", "Thêm mới", "Chỉnh sửa"]);
  assert.deepEqual(activeOperations("14"), ["Xem chi tiết", "Nhập Excel"]);
  assert.deepEqual(activeOperations("56"), ["Xuất dữ liệu", "Duyệt"]);
  assert.deepEqual(activeOperations(""), []);
});

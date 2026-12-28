import test from "node:test";
import assert from "node:assert/strict";
import {
  filterDirectory,
  canLock,
  systemLinks,
  systemRoute,
  appOrder,
  directoryRows,
} from "../modules/settings/logic/system-preview";

const rows = Array.from({ length: 41 }, (_, i) => ({
  id: "NV" + i,
  name: (i ? "Người mẫu " : "Trưởng Đội ") + i,
  team: i ? "B1" : "T1",
  role: i ? "sale" : "manager",
  locked: i === 1,
  base: i ? "sale" : "manager",
  roleName: i ? "Kinh doanh" : "Quản lý",
  edit: false,
  phone: "",
  job: "",
  email: "",
}));
test("Hệ thống: đủ 9 mục, liên kết cũ và đường dẫn Phân quyền", () => {
  assert.equal(systemLinks.length, 9);
  assert.equal(new Set(systemLinks.map((x) => x.to)).size, 9);
  assert.equal(systemRoute("/system/company-info"), "5.1");
  assert.equal(systemRoute("/system/permission/access-control/user"), "3.10");
  assert.equal(systemRoute("3.2"), "3.2");
  assert.equal(systemRoute("2.11"), "2.11");
  assert.equal(systemRoute("https://example.test"), undefined);
});
test("Tìm tiếng Việt, lọc vai trò, giới hạn trang kể cả khi URL bị sửa", () => {
  assert.equal(filterDirectory(rows, "truong doi", "", 1, 20).items[0].id, "NV0");
  assert.equal(filterDirectory(rows, "", "sale", 8, 20).page, 2);
  assert.equal(filterDirectory(rows, "", "", 3, 20).items.length, 1);
  assert.equal(filterDirectory(rows, "", "", -1, 99).items.length, 20);
  assert.equal(filterDirectory(rows, "", "khongco", 2, 20).total, 0);
});
test("Q133, Q134: lọc trước khi đếm, không đưa liên hệ ngoài quyền vào bảng", () => {
  const list = directoryRows(
    rows.filter((p) => p.team === "B1"),
    "NV1",
    false,
  );
  assert.equal(list.length, 40);
  assert.equal(list[1].email, "");
  assert.equal(list[0].email, "nv1@example.test");
  assert.equal(directoryRows([rows[0]], "AD", true)[0].email, "nv0@example.test");
  assert.equal(canLock("AD", true, rows[1]), true);
  assert.equal(canLock("AD", false, rows[1]), false);
  assert.equal(canLock("NV1", true, rows[1]), false);
  for (const base of ["admin", "director"])
    assert.equal(canLock("AD", true, { ...rows[1], base }), false);
});
test("Thanh công cụ chỉ hiện ứng dụng được giao, không lặp khi đổi thứ tự", () => {
  assert.deepEqual(appOrder(["CRM", "HR", "KHO"], ["HR", "XYZ", "HR"]), ["HR", "CRM", "KHO"]);
  assert.deepEqual(appOrder([], ["HR"]), []);
});

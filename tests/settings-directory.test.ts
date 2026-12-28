import { test } from "node:test";
import assert from "node:assert/strict";
import {
  directoryRows,
  filterDirectory,
  directorySummary,
  systemSearch,
  type Member,
} from "../modules/settings/logic/system-preview";

const people: Member[] = Array.from({ length: 15 }, (_, i) => ({
  id: "TEST" + i,
  team: i < 13 ? "B1" : "T1",
  name: "Nhân viên " + i,
  role: "sale",
  roleName: "Kinh doanh",
  base: "sale",
  locked: i === 3,
  online: i < 5,
  edit: false,
}));
const rows = directoryRows(people, "TEST0", false);

test("Số tài khoản và phiên mở chỉ lấy theo phạm vi được xem, bỏ phiên của tài khoản đã khóa", () => {
  assert.deepEqual(directorySummary(rows.slice(0, 5)), { all: 5, active: 4, locked: 1, online: 4 });
  assert.deepEqual(directorySummary([]), { all: 0, active: 0, locked: 0, online: 0 });
  assert.equal(rows[1].email, "");
  assert.equal(filterDirectory(rows, "test1@example.test", "", 1, 20).total, 0);
});
test("Lọc kết hợp trước khi phân trang, giữ số lượng theo đơn vị khi chọn trạng thái", () => {
  const result = filterDirectory(rows, "nhan vien", "sale", 4, 10, { team: "B1", status: "locked" });
  assert.deepEqual(
    result.items.map((x) => x.id),
    ["TEST3"],
  );
  assert.equal(result.page, 1);
  assert.deepEqual(result.summary, { all: 13, active: 12, locked: 1, online: 4 });
  assert.equal(filterDirectory(rows, "", "", 2, 10, { team: "B1", status: "active" }).items.length, 2);
  assert.equal(filterDirectory(rows, "", "", 1, 20, { status: "online" }).total, 4);
  assert.equal(filterDirectory(rows, "", "", 1, 20, { team: "T1", status: "online" }).total, 0);
  assert.equal(filterDirectory(rows, "", "", 1, 20, { team: "X", status: "active" }).total, 0);
});
test("Tìm chức năng bằng tiếng Việt, bỏ dấu và ghép đúng số mục kể cả mục 10", () => {
  const tree = [
    [],
    ["Email và mạng xã hội"],
    ["Cơ cấu tổ chức"],
    Array.from({ length: 10 }, (_, i) => (i === 9 ? "Người dùng" : "Vai trò")),
  ];
  assert.equal(systemSearch(tree, "Nguoi  dung")[0].to, "3.10");
  assert.equal(systemSearch(tree, "co cau")[0].to, "2.1");
  assert.equal(systemSearch(tree, "Dữ liệu lạ").length, 0);
  assert.equal(systemSearch(tree, "3.10").length, 1);
});

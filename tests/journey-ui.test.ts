import test from "node:test";
import assert from "node:assert/strict";
import { seedAll } from "../lib/crm/sales-seed-web";
import { demoNow } from "../lib/group/demo";
import { scope } from "../lib/crm/sales-store";
import { gridDensity } from "../modules/settings/public";
import { focusOf } from "../lib/crm/journey";
import { displayColumns, hiddenColumns, sortKeys, resizeWidth } from "../lib/crm/grid-view";

test("Mật độ dùng chung cho phòng Kinh doanh, độc lập Ban Giám đốc và Đại lý", () => {
  const text = JSON.stringify({
    gridDensities: { business: "compact", board: "roomy" },
  });
  assert.equal(gridDensity(text, "sale"), "compact");
  assert.equal(gridDensity(text, "manager"), "compact");
  assert.equal(gridDensity(text, "director"), "roomy");
  assert.equal(gridDensity(text, "dealer"), "normal");
  assert.equal(gridDensity("{}", "manager"), "normal");
  assert.equal(gridDensity("hỏng", "manager"), "normal");
});

const db = seedAll(demoNow),
  c = db["KH-108"],
  d = db["CH-249"];
const today = "2026-12-18";

test("CH-249 · tách hạn bước, việc trễ, việc tiếp theo và hẹn khách", () => {
  const focus = focusOf(db, c, d, today);
  assert.equal(focus?.deadline, "2026-12-12");
  assert.equal(focus?.overdueDays, 6);
  assert.equal(focus?.late[0]?.id, "HD-007");
  assert.equal(focus?.next?.id, "HD-017");
  assert.equal(focus?.meeting, "2026-12-25");
  assert.equal(focusOf(db, c, d, "2026-12-12")?.overdueDays, 0);
  assert.equal(focusOf(db, c, d, "2026-12-16")?.late.length, 0);
  assert.equal(focusOf(db, c, d, "2026-12-16")?.next?.id, "HD-007");
});
test("Đổi cơ hội, hồ sơ bị thu hồi hoặc sai khách không mang việc của CH-249 sang", () => {
  for (const id of ["CH-H001", "CH-H047"]) {
    const x = focusOf(db, c, db[id], today);
    assert.equal(x?.late.length, 0);
    assert.equal(x?.meeting, undefined);
    assert.equal(x?.deadline, undefined);
  }
  assert.equal(focusOf(db, db["KH-101"], d, today), undefined);
  assert.equal(focusOf(scope(db, "sale"), c, d, today), undefined);
  const changed = { ...db, [d.id]: { ...d, next: "2026-12-29" } };
  assert.equal(focusOf(changed, c, d, today)?.meeting, "2026-12-29");
});
test("Bảng gọn giữ cột tên, loại mã cột lạ và không làm mất cột mới", () => {
  assert.deepEqual(
    displayColumns([0, 3, 1, 2, 4], [3, 1, 0, 99, 1], [2]),
    [0, 3, 1, 4],
  );
  assert.deepEqual(displayColumns([0, 3, 1, 2], [], [0, 2]), [0, 3, 1]);
  assert.deepEqual(sortKeys(2, true, "1,-3,8,1,0,abc", 4), [
    [2, -1],
    [1, 1],
    [3, -1],
    [0, 1],
  ]);
  assert.deepEqual(hiddenColumns("all", [0, 1, 2]), []);
  assert.deepEqual(hiddenColumns("0,1,1,x,3", [0, 1, 2]), [1]);
  assert.equal(resizeWidth(50), 100);
  assert.equal(resizeWidth(630), 460);
});

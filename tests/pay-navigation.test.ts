import test from "node:test";
import assert from "node:assert/strict";
import {
  destinations,
  options,
  panelIndex,
  searchMenu,
  sectionLink,
} from "../modules/payroll/logic/navigation";
test("GĐ1 · 15 mục con, 8 thiết lập, đường dẫn duy nhất và tìm không dấu", () => {
  assert.equal(destinations.length, 30);
  assert.equal(new Set(destinations.map(([, id]) => id)).size, 30);
  assert.equal(options.length, 8);
  assert.equal(searchMenu("cham cong")[0][1], "data/attendance");
  for (const [, id] of destinations)
    assert.match(sectionLink(id, true, "finance"), /^payroll\.html\?/);
  assert.equal(sectionLink("me", false, "finance"), "/me/payslips");
  assert.match(
    sectionLink("salarycomposition/system-category", false, "director"),
    /catalog=system&role=director/,
  );
});
test("GĐ1 · mở nhanh đúng trang và giữ phạm vi vai trò", () => {
  assert.equal(panelIndex("4", "finance"), 4);
  assert.equal(panelIndex("4", "director"), 0);
  assert.equal(panelIndex("7", "hr"), 7);
  assert.equal(panelIndex("7", "employee"), 0);
  assert.equal(panelIndex("999", "finance"), 0);
});

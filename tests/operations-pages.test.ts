import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { privilegedRow, restrictRow } from "../modules/settings/logic/operations-preview";

// Run the V5 script before mounting a page, with a fresh storage snapshot per visit.
const script = readFileSync("scripts/v5.js", "utf8");
function visit(path: string, actor: string, owner: string, allowImport = true) {
  const admin = actor === "AD" || actor === "AP";
  const role = admin ? "admin" : "sale";
  const team = actor === "NV03" ? "T1" : "B1";
  const features = Array.from({ length: 16 }, (_, i) => [0, String(i), "Số lượng"]);
  const items = features.map((_, i) => {
    const metrics = ["Số lượng"];
    if (admin) return privilegedRow(i, actor === "AD", metrics);
    const row = { ops: "0124", scope: 0, metrics };
    const cap = team === "B1" && !allowImport && i === 0 ? { ...row, ops: "012" } : undefined;
    return restrictRow(row, cap);
  });
  // AD's saved profile can still be the old one when another tab has changed the owner.
  const account = { id: actor, role, team, features, items, active: true, policyVersion: 1,
    owner: actor === "AD", admin: actor === "AD", crmSales: [actor] };
  const db = { operations: { owner }, acPeople: { [actor]: { id: actor, role, team } },
    acRoles: { [role]: { base: role } } };
  const snapshot = JSON.stringify({ actor, schema: 5, account, db });
  const window = {} as { vkV5: { mount: boolean; admin: boolean } };
  const noop = () => undefined;
  runInNewContext(script, {
    URL, URLSearchParams, window, location: { href: "https://example.test/v5/" + path },
    localStorage: { getItem: () => snapshot }, sessionStorage: { setItem: noop, getItem: noop },
    history: { replaceState: noop, pushState: noop }, addEventListener: noop,
    document: { addEventListener: noop, createElement: () => ({}), head: { append: noop } },
  });
  return window.vkV5;
}

test("V5 từ chối hồ sơ chủ cũ sau bàn giao và tài khoản dự phòng trước khi nhận quyền", () => {
  for (const page of ["business.html#crm-customers", "payroll.html", "people.html", "workflow.html"]) {
    assert.equal(visit(page, "AD", "AD").admin, true, page);
    assert.equal(visit(page, "AP", "AD").mount, false, page);
    assert.equal(visit(page, "AD", "AP").mount, false, page);
  }
  for (const page of ["chat.html", "hr.html"]) {
    assert.equal(visit(page, "AD", "AD").mount, false, page);
  }
});

test("V5 giới hạn nhập theo phòng cả khi mở đường dẫn trực tiếp, vẫn giữ thêm thủ công", () => {
  const customers = "business.html#crm-customers?tag=action-";
  assert.equal(visit(customers + "import", "NV01", "AD").mount, true);
  assert.equal(visit(customers + "import", "NV01", "AD", false).mount, false);
  assert.equal(visit(customers + "create", "NV01", "AD", false).mount, true);
  assert.equal(visit(customers + "import", "NV03", "AD", false).mount, true);
  assert.equal(visit(customers + "create", "AD", "AD").mount, false);
});

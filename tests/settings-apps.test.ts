import { test } from "node:test";
import assert from "node:assert/strict";
import { active, initialRegistry } from "../modules/settings/logic/registry";
import {
  assignUsers,
  newAccount,
  withOperator,
  root,
  saveRole,
  roleTemplate,
} from "../modules/settings/logic/levels";
import {
  appMatrix,
  changeTiers,
  roleAudience,
} from "../modules/settings/logic/app-rights";

const reg = withOperator(initialRegistry());
const ctx = {
  operatorId: root,
  version: reg.version,
  at: "2026-12-30T06:01:00Z",
};
const get = (id: string) => active(reg.rows, "role").find((r) => r.id === id)!;
test("Ứng dụng · không trộn cấp, giữ trần quyền và phạm vi của từng chức năng", () => {
  const rows = appMatrix(get("VT-SALE"));
  const sales = rows.find((r) => r.id === "sales")!;
  assert.deepEqual(
    sales.features.map((x) => x.id),
    ["contacts", "deals", "quote"],
  );
  assert.equal(sales.features[0].scope, "assigned");
  assert.equal(sales.features[0].actions.includes("x"), false);
  assert.equal(rows.find((x) => x.id === "payroll")!.enabled, false);
  assert.equal(
    appMatrix(get("VT-MANAGER")).find((x) => x.id === "sales")!.features[0]
      .scope,
    "team",
  );
  assert.equal(
    appMatrix(get("VT-VH")).find((x) => x.id === "payroll")!.enabled,
    true,
  );
  assert.equal(roleAudience(reg, "VT-SALE").length, 1);
});
test("Nhật ký · giữ cả cấp trước và sau khi phân bổ, phân loại theo lúc thay đổi", () => {
  const role = roleTemplate("finance", "employee");
  role.id = "VT-KTV";
  role.name = "Kế toán phụ trách";
  role.grants = ["debt.v"];
  const next = saveRole(reg, ctx, role, false);
  const moved = assignUsers(
    next,
    { ...ctx, version: next.version },
    ["TK-GD"],
    { role: role.id, tier: "employee", unit: "VP", head: "" },
  );
  const history = changeTiers(moved);
  assert.deepEqual(history[0].tiers.sort(), ["board", "employee"]);
  assert.deepEqual(history[1].tiers, ["employee"]);
  assert.equal(history[0].event.after.id, "TK-GD");
  assert.equal(history[1].event.after.id, role.id);
  assert.deepEqual(changeTiers(reg), []);
});

import { moveApp, saveApps } from "../modules/settings/logic/app-rights";
import {
  visibleUsage,
  profileOwner,
  type Usage,
} from "../modules/settings/logic/app-usage";
test("Kéo thả chỉ lập nháp. Gỡ cả thao tác con, thêm chỉ quyền xem, màn cũ không lưu đè", () => {
  const role = roleTemplate("sale", "employee");
  role.id = "VT-T";
  role.name = "Chăm sóc";
  role.grants = ["contacts.v", "contacts.a", "debt.v"];
  const start = saveRole(reg, ctx, role, false);
  const s = { ...ctx, version: start.version };
  const draft = moveApp(role, "sales", false);
  assert.deepEqual(draft.grants, ["debt.v"]);
  assert.equal(role.grants.length, 3);
  const added = moveApp(draft, "sales", true);
  assert.deepEqual(added.grants.sort(), [
    "contacts.v",
    "deals.v",
    "debt.v",
    "quote.v",
  ]);
  assert.throws(() => moveApp(role, "payroll", true));
  assert.throws(() =>
    saveApps(start, { ...s, operatorId: "TK-QT" }, role.id, { sales: false }),
  );
  assert.throws(() => saveApps(start, s, "VT-SALE", { sales: false }));
  const done = saveApps(start, s, role.id, { sales: false });
  assert.equal(done.history?.[0].operatorId, root);
  assert.deepEqual(done.history?.[0].after.grants, ["debt.v"]);
  assert.throws(() => saveApps(done, s, role.id, { sales: true }));
});
test("Lịch sử · đúng mã, đúng đội và chỉ tổng hợp cho BLĐ", () => {
  const people = [
    { id: "M", unit: "VP", head: "", base: "manager", tier: "department" },
    { id: "S", unit: "VP", head: "M", base: "sale", tier: "employee" },
    { id: "B", unit: "CT", head: "M", base: "sale", tier: "employee" },
    { id: "X", unit: "VP", head: "", base: "sale", tier: "employee" },
  ] as const;
  const rows = people.map((p) => ({
    ...p,
    app: "sales",
    op: "open",
    at: ctx.at,
  })) as Usage[];
  const list = visibleUsage(rows, people[0]);
  assert.deepEqual(
    visibleUsage(rows, { ...people[0], base: "hr" }).details.map((r) => r.id),
    ["M", "S"],
  );
  assert.deepEqual(
    visibleUsage(rows, { ...people[0], base: "sale" }).details.map((r) => r.id),
    ["M"],
  );
  assert.deepEqual(
    list.details.map((r) => r.id),
    ["M", "S"],
  );
  assert.deepEqual(
    visibleUsage(rows, people[1]).details.map((r) => r.id),
    ["S"],
  );
  assert.equal(visibleUsage(rows, null).details.length, 0);
  const board = visibleUsage(rows, {
    ...people[0],
    tier: "board",
    base: "director",
  });
  assert.deepEqual(board.details, []);
  assert.equal(
    board.totals.reduce((a, b) => a + b.count, 0),
    4,
  );
  assert.equal(
    visibleUsage(rows, {
      ...people[0],
      id: root,
      tier: "operator",
      base: "admin",
    }).details.length,
    4,
  );
  assert.equal(profileOwner(reg, "NV01", "sale"), null);
  const linked = structuredClone(reg);
  const user = linked.rows.find((r) => r.id === "TK-KD")!;
  user.data.profile = "NV01";
  user.data.tier = "employee";
  assert.equal(profileOwner(linked, "NV01", "sale")?.id, "TK-KD");
  assert.equal(profileOwner(linked, "NV01", "manager"), null);
  linked.rows.find((r) => r.id === "TK-KD")!.data.state = "Tạm ngưng";
  assert.equal(profileOwner(linked, "NV01", "sale"), null);
});

test("Ghép mã phiên duy nhất, gỡ khi đổi vai trò và không đếm trùng qua nhóm", () => {
  const role = "VT-SALE",
    tier = "employee",
    unit = "VP",
    head = "";
  const input = {
    role,
    tier,
    unit,
    head,
    id: "TK-KD",
    profile: "NV01",
    name: "Kinh doanh mẫu",
    email: "kd@example.test",
    person: "",
    state: "Hoạt động",
  } as const;
  const linked = newAccount(reg, ctx, input, [], true);
  assert.equal(profileOwner(linked, "NV01", "sale")?.id, input.id);
  const s = { ...ctx, version: linked.version };
  assert.throws(
    () =>
      newAccount(
        linked,
        s,
        { ...input, id: "TK-02", email: "other@example.test" },
        [],
      ),
    /đã ghép/,
  );
  assert.throws(
    () => newAccount(linked, s, { ...input, profile: "GD" }, [], true),
    /không khớp/,
  );
  const group = linked.rows.find((r) => r.kind === "group")!;
  group.roles = [role];
  group.members = [input.id, "TK-KT"];
  assert.equal(roleAudience(linked, role).length, 2);
  const updated = assignUsers(linked, s, [input.id], {
    role: "VT-FINANCE",
    tier: "department",
    unit,
    head,
  });
  assert.equal(profileOwner(updated, "NV01", "sale"), null);
  assert.equal(
    updated.rows.find((x) => x.id === input.id)!.data.profile,
    undefined,
  );
});

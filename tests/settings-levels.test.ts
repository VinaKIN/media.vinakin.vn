import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialRegistry,
  blank,
  submit,
  registry,
  active,
  ceiling,
} from "../modules/settings/logic/registry";
import {
  assignUsers,
  saveRole,
  accessFor,
  newAccount,
  roleTemplate,
  root,
  levels,
} from "../modules/settings/logic/levels";

const date = "2026-12-30T04:00:00.000Z";
const start = initialRegistry();
const ctx = { operatorId: root, version: 0, at: date };
const setup = {
  unit: "CT",
  head: "TK-GD",
  tier: "department",
  role: "VT-MANAGER",
} as const;
const staff = [{ id: "NV01", name: "Nhân viên mẫu" }];
const person = {
  id: "TK-NEW",
  name: "Mẫu",
  email: "new@example.test",
  person: "NV01",
  state: "Hoạt động",
  ...setup,
};
test("Bốn cấp · cấp tức thì trong bản thử, Q138 của quản trị cũ vẫn giữ nguyên", () => {
  assert.equal(Object.keys(levels).length, 4);
  const next = newAccount(start, ctx, person, staff);
  assert.equal(next.pending.length, 0);
  const u = next.rows.find((x) => x.id === person.id)!;
  assert.equal(u.name, staff[0].name);
  assert.equal(u.data.head, setup.head);
  assert.equal(next.history?.[0].operatorId, root);
  assert.equal(registry.parse(next).history?.[0].operatorId, root);
  assert.equal(submit(start, "admin", u, false, date).pending.length, 1);
  assert.throws(
    () =>
      newAccount(
        next,
        { ...ctx, version: next.version },
        { ...person, id: "TK-MORE", email: "more@example.test" },
        staff,
      ),
    /đã có/,
  );
  assert.throws(() => newAccount(start, ctx, person, []), /nhân sự/);
  assert.throws(() =>
    newAccount(start, { ...ctx, operatorId: "TK-QT" }, person, staff),
  );
  assert.throws(() => newAccount(next, ctx, person, staff), /đổi/);
});
test("Phân bổ hàng loạt · không tự cấp, không vòng lặp, một dòng sai giữ nguyên cả lô", () => {
  const snapshot = structuredClone(start);
  assert.throws(() => assignUsers(start, ctx, ["TK-KD", root], setup));
  assert.throws(() => assignUsers(start, ctx, ["TK-KD", "TK-GD"], setup));
  assert.throws(() =>
    assignUsers(start, ctx, ["TK-KD"], { ...setup, tier: "board" }),
  );
  assert.throws(() =>
    assignUsers(start, ctx, ["TK-KD"], { ...setup, unit: "BAD" }),
  );
  assert.deepEqual(start, snapshot);
  const next = assignUsers(start, ctx, ["TK-KD", "TK-KT"], setup);
  assert.equal(next.history?.length, 2);
  assert.equal(
    active(next.rows, "user").filter((x) => x.data.unit === "CT").length,
    2,
  );
  assert.equal(next.pending.length, 0);
  assert.equal(
    accessFor(next, "TK-KD", "VT-MANAGER", "contacts").scope,
    "team",
  );
  assert.equal(accessFor(next, "TK-KD", "VT-SALE", "contacts").allowed, false);
});
test("Q133 Q134 Q137 · chọn chỉ số, giới hạn phạm vi và không gộp vai trò", () => {
  const role = roleTemplate("sale", "employee");
  role.id = "VT-A";
  role.name = "Chăm sóc khách";
  role.grants = ["contacts.v"];
  role.data["metrics.contacts"] = "count";
  const reg = saveRole(start, ctx, role, false);
  assert.throws(() =>
    saveRole(
      start,
      ctx,
      { ...role, grants: ["contacts.v", "contacts.x"] },
      false,
    ),
  );
  assert.throws(() =>
    saveRole(
      start,
      ctx,
      { ...role, data: { ...role.data, "scope.contacts": "company" } },
      false,
    ),
  );
  assert.throws(() =>
    saveRole(
      start,
      ctx,
      { ...role, data: { ...role.data, "metrics.contacts": "payroll" } },
      false,
    ),
  );
  const next = assignUsers(reg, { ...ctx, version: reg.version }, ["TK-KD"], {
    ...setup,
    tier: "employee",
    role: "VT-A",
  });
  const v = accessFor(next, "TK-KD", "VT-A", "contacts");
  assert.deepEqual(v.metrics, ["count"]);
  assert.equal(v.scope, "assigned");
  assert.equal(accessFor(next, "TK-KD", "VT-A", "debt").allowed, false);
  assert.equal(accessFor(next, "TK-KD", "VT-SALE", "contacts").allowed, false);
  assert.throws(() =>
    saveRole(
      start,
      ctx,
      {
        ...blank("role", "VT-SALE", "Sale", { base: "sale" }),
        grants: ceiling("sale"),
      },
      true,
    ),
  );
});
test("Vận hành được tạo bộ quyền. Giữ tài khoản kỹ thuật tách biệt và chặn tự nâng quyền", () => {
  const next = assignUsers(start, ctx, ["TK-KD"], {
    ...setup,
    tier: "operator",
    role: "VT-VH",
  });
  assert.equal(accessFor(next, "TK-KD", "VT-VH", "payroll").scope, "company");
  assert.throws(() =>
    assignUsers(
      next,
      { ...ctx, operatorId: "TK-KD", version: next.version },
      ["TK-KD"],
      setup,
    ),
  );
  assert.throws(() =>
    assignUsers(start, ctx, ["TK-QT"], {
      ...setup,
      tier: "operator",
      role: "VT-VH",
    }),
  );
  assert.throws(() =>
    submit(
      next,
      "admin",
      { ...next.rows.find((u) => u.id === "TK-GD")!, roles: ["VT-VH"] },
      true,
      date,
    ),
  );
});

test("Cập nhật bộ quyền BLĐ có hiệu lực với người đã gán, tạm ngưng thì mất quyền", () => {
  const director = roleTemplate("director", "board");
  director.id = "VT-BLD";
  director.name = "Theo dõi công ty";
  director.grants = ["time.v"];
  const role = saveRole(start, ctx, director, false);
  const account = { ...person, tier: "board", role: director.id } as const;
  const added = newAccount(role, { ...ctx, version: 1 }, account, staff);
  const view = (book: typeof added) =>
    accessFor(book, person.id, director.id, "time");
  assert.equal(view(added).scope, "company");
  const narrow = saveRole(
    added,
    { ...ctx, version: 2 },
    {
      ...director,
      data: { ...director.data, "scope.time": "unit", "metrics.time": "m1" },
    },
    true,
  );
  assert.equal(view(narrow).scope, "unit");
  assert.deepEqual(view(narrow).metrics, ["m1"]);
  assert.equal(narrow.history[0].before?.name, director.name);
  const stopped = newAccount(
    narrow,
    { ...ctx, version: 3 },
    { ...account, state: "Tạm ngưng" },
    staff,
    true,
  );
  assert.equal(view(stopped).allowed, false);
  assert.equal(view(added).scope, "company");
});
test("Phòng ban chỉ trong đơn vị, bảo vệ mã Vận hành và tài khoản đang chờ duyệt", () => {
  const finance = roleTemplate("finance", "department");
  finance.id = "VT-KT";
  finance.name = "Kế toán đơn vị";
  finance.grants = ["debt.v"];
  assert.throws(() =>
    saveRole(
      start,
      ctx,
      { ...finance, data: { ...finance.data, "scope.debt": "company" } },
      false,
    ),
  );
  assert.throws(() => saveRole(start, ctx, { ...finance, id: "VT-VH" }, false));
  const req = submit(
    start,
    "admin",
    { ...start.rows.find((u) => u.id === "TK-KT")!, name: "Người đang chờ" },
    true,
    date,
  );
  assert.ok(req.pending.length);
  assert.throws(
    () => assignUsers(req, { ...ctx, version: req.version }, ["TK-KT"], setup),
    /đang chờ|phiếu chờ/,
  );
});

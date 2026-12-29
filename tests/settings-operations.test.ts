import test from "node:test";
import { customTables, operatorAllowed } from "../shared/shell/custom-tables";
import assert from "node:assert/strict";
import {
  defaults,
  publish,
  readStudio,
  layout,
  restore,
  menu,
} from "../shared/shell/layout";
import {
  emptyNetwork,
  saveSite,
  reviewSite,
  visibleSites,
  restoreSite,
} from "../modules/settings/logic/network";

const date = "2026-12-29T02:00:00Z";
test("Bảng riêng chỉ hiện khi đúng tài khoản, đúng ứng dụng và còn quyền đọc", () => {
  const role = { actor: "sale", id: "NV01" } as const;
  const data = {
    id: String(role.id),
    role: "sale",
    active: true,
    until: "",
    apps: ["Phiếu mẫu"],
    items: [{ ops: "01" }],
    features: [[0, "Phiếu"]],
    routes: [
      { code: "CHAM-CONG", order: 1, state: "active", tabs: [{ i: 0 }] },
    ],
  };
  const list = (
    config: Partial<typeof data>,
    locked = false,
    style = defaults,
  ) =>
    customTables(
      JSON.stringify({
        schema: 5,
        actor: role.id,
        account: { ...data, ...config },
        db: { acPeople: { NV01: { id: "NV01", locked } } },
      }),
      role,
      style,
      "2026-12-29",
    );
  assert.equal(list({})[0].code, "CHAM-CONG");
  assert.deepEqual(list({}, true), []);
  assert.deepEqual(list({}, false, draft), []);
  for (const patch of [
    { until: "2026-12-28" },
    { id: "NV02" },
    { role: "director" },
    { features: [[2]] },
    { items: [{ ops: "2" }] },
    { routes: [{ ...data.routes[0], state: "paused" }] },
    { routes: [{ ...data.routes[0], code: "../no" }] },
  ])
    assert.deepEqual(list(patch), []);
});
const admin = { actor: "admin", id: "AD" } as const;
test("Chặn quản trị đã khóa, đổi vai trò hoặc chưa kích hoạt", () => {
  const setup = (user: object) =>
    JSON.stringify({
      schema: 5,
      db: {
        acPeople: { AD: { id: "AD", role: "owner", ...user } },
        acRoles: { owner: { base: "admin" } },
      },
    });
  assert.equal(operatorAllowed(null, admin), true);
  assert.equal(operatorAllowed(setup({}), admin), true);
  for (const item of [
    { locked: true },
    { role: "sale" },
    { first: { verified: 0 } },
  ])
    assert.equal(operatorAllowed(setup(item), admin), false);
  assert.equal(operatorAllowed("{}", admin), false);
  assert.equal(operatorAllowed(null, { ...admin, id: "X" }), false);
});
const director = { actor: "director", id: "GD" } as const;
const draft = {
  ...defaults,
  apps: defaults.apps.map((a) =>
    a.id === "hr" ? { ...a, name: "Ca và công", hidden: true } : a,
  ),
};

test("F20 · Chỉ Admin sửa cách hiển thị, ghi phiên bản và khôi phục có lịch sử", () => {
  const original = readStudio(null);
  assert.throws(() => publish(original, draft, director, 0, date));
  const saved = publish(original, draft, admin, 0, date);
  assert.equal(menu(saved.current, "hr")?.hidden, true);
  assert.equal(saved.history.length, 1);
  assert.throws(() => publish(saved, defaults, admin, 0, date));
  assert.throws(() => publish(saved, draft, admin, 1, date));
  const back = restore(saved, 0, admin, 1, date);
  assert.deepEqual(back.current, defaults);
  assert.equal(back.version, 2);
  assert.equal(saved.version, 1);
});
test("F20 · Giữ cửa vào Thiết lập và đường dẫn cố định, chặn bản hỏng và tên trùng", () => {
  assert.throws(() => readStudio("{}"));
  for (const apps of [
    defaults.apps.slice(1),
    defaults.apps.map((a) =>
      a.id === "settings" ? { ...a, hidden: true } : a,
    ),
    defaults.apps.map((a) => ({ ...a, name: "Lặp" })),
    defaults.apps.map((a) => ({ ...a, href: "https://example.test" })),
  ])
    assert.equal(layout.safeParse({ ...defaults, apps }).success, false);
  assert.equal(
    layout.safeParse({ ...defaults, logo: "data:image/svg+xml,abc" }).success,
    false,
  );
});
test("Q04 · Sửa nhãn và vị trí từ sơ đồ, không đổi kho và không mất lịch sử", () => {
  const start = emptyNetwork();
  const city = { ...start.sites[1], name: "Đà Nẵng mới", x: 114 };
  assert.throws(() => saveSite(start, city, "sale", 0, date, []));
  assert.throws(() =>
    saveSite(start, { ...city, warehouse: true }, "admin", 0, date, []),
  );
  assert.throws(() =>
    saveSite(start, { ...city, x: 999 }, "admin", 0, date, []),
  );
  const saved = saveSite(start, city, "admin", 0, date, []);
  assert.equal(visibleSites(saved)[1].name, city.name);
  assert.equal(saved.sites.filter((s) => s.warehouse).length, 2);
  assert.throws(() => saveSite(saved, city, "admin", 0, date, []));
  assert.deepEqual(
    restoreSite(saved, 1, "admin", 1, date, []).sites,
    start.sites,
  );
});
test("Q04, Q134 · Điểm mới và đổi đầu mối cần người khác duyệt, không tự mở kho", () => {
  const start = emptyNetwork();
  const site = {
    ...start.sites[1],
    id: "",
    name: "Điểm Tây",
    x: 45,
    y: 65,
    unit: "VP",
    showroom: false,
  };
  const a = saveSite(start, site, "admin", 0, date, ["VP"]);
  assert.equal(a.sites.length, 3);
  assert.equal(a.pending.length, 1);
  assert.throws(() => reviewSite(a, 1, "admin", 1, true, date, ["VP"]));
  assert.throws(() => reviewSite(a, 1, "director", 1, true, date, []));
  const b = reviewSite(a, 1, "director", 1, true, date, ["VP"]);
  assert.equal(b.sites.length, 4);
  assert.equal(b.sites[3].warehouse, false);
  assert.throws(() => reviewSite(b, 1, "director", 2, true, date, ["VP"]));
  const c = saveSite(b, { ...b.sites[3], unit: "" }, "admin", 2, date, ["VP"]);
  assert.equal(c.sites[3].unit, "VP");
  assert.equal(
    reviewSite(c, 3, "director", 3, false, date, ["VP"]).sites[3].unit,
    "VP",
  );
});

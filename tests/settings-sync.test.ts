import test from "node:test";
import assert from "node:assert/strict";
import {
  active,
  allowed,
  blank,
  initialRegistry,
  registry,
  submit,
} from "../modules/settings/logic/registry";
import { previewSheet } from "../modules/settings/logic/directory";
import {
  accounts,
  canConnect,
  chosen,
  fromAccount,
  remember,
  verifyChoice,
} from "../modules/settings/logic/preview-identity";
import {
  companyFields,
  companySnapshot,
  commitCompany,
  fromLibrary,
} from "../modules/settings/logic/company-preview";
import type { Actor } from "../modules/settings/logic/control";

const now = "2026-12-29T04:00:00Z";
function memory() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

test("Q133 · Chuyển trang giữ vai trò, phân biệt nhân viên cùng vai trò, chặn tài khoản bị khóa", () => {
  const store = memory();
  for (const actor of Object.keys(accounts) as Actor[]) {
    remember(store, actor);
    const selection = chosen(store)!;
    assert.equal(selection.actor, actor);
    const [id, base] = accounts[actor];
    assert.deepEqual(fromAccount(id, base), selection);
    assert.equal(verifyChoice(selection, { id, locked: false }, base), id);
    assert.throws(() => verifyChoice(selection, { id, locked: true }, base));
    assert.throws(() =>
      verifyChoice(
        selection,
        { id, locked: false, first: { verified: false } },
        base,
      ),
    );
    assert.throws(() => verifyChoice(selection, undefined, base));
  }
  remember(store, "sale", "NV03");
  assert.equal(chosen(store)?.id, "NV03");
  assert.throws(() =>
    verifyChoice(chosen(store)!, { id: "NV03", locked: false }, "admin"),
  );
  store.setItem("vk.group.position", "manager");
  assert.deepEqual(chosen(store), { actor: "manager", id: "QL" });
  assert.equal(canConnect("sale"), false);
  assert.equal(canConnect("finance"), true);
  store.setItem("vk.group.position", "dealer");
  assert.throws(() => chosen(store));
});
test("Hồ sơ dùng chung giữ nguyên ngân hàng, khóa phiên bản cũ, lưu đúng logo theo lần phát hành", () => {
  const store = memory(),
    fields = {
      name: "Doanh nghiệp mẫu",
      registration: "DK-MAU",
      position: "Đại diện",
      contact: "mau@example.test",
    };
  assert.throws(() => commitCompany(store, 1, fields, false));
  const saved = commitCompany(store, 1, fields, true);
  const first = companySnapshot(store).company!;
  assert.equal(first.profile?.registration, "DK-MAU");
  assert.equal(companyFields(first).position, "Đại diện");
  assert.throws(
    () => commitCompany(store, 1, { ...fields, name: "Cửa sổ cũ" }, true),
    /thay đổi/,
  );
  assert.throws(() => fromLibrary({ ...fields, contact: "sai" }));
  const banked = fromLibrary(
    { ...fields, bank: "Ghi đè" },
    { ...first, bank: "Giữ nguyên" },
  );
  assert.equal(banked.bank, "Giữ nguyên");
  const uploaded = commitCompany(store, saved.version, fields, true, 2);
  const issued = companySnapshot(store).company!;
  assert.equal(issued.logoVersion, 2);
  const removed = commitCompany(store, uploaded.version, fields, true, 3, true);
  assert.equal(companySnapshot(store).company?.logo, false);
  assert.equal(issued.logo, true);
  removed.undo();
  assert.deepEqual(companySnapshot(store).company, issued);
});
test("Chỉ cho phép thao tác trên danh mục đúng phòng ban", () => {
  for (const [actor, kind] of [
    ["hr", "unit"],
    ["hr", "position"],
    ["technical", "materialGroup"],
    ["purchasing", "supplier"],
  ] as const) {
    assert.equal(allowed(actor, kind), true);
    assert.equal(allowed(actor, "user"), false);
    assert.equal(allowed(actor, "security"), false);
    assert.equal(allowed(actor, "warehouse"), false);
  }
});
test("Q04 · Kho sửa mô tả hai kho hiện hữu, không thể đổi địa điểm, tạo kho hay cấp quyền", () => {
  const start = initialRegistry();
  const [hn] = active(start.rows, "warehouse");
  const changed = { ...hn, data: { ...hn.data, address: "Địa chỉ mẫu" } };
  const next = registry.parse(submit(start, "warehouse", changed, true, now));
  assert.equal(next.history?.[0].by, "warehouse");
  assert.equal(active(next.rows, "warehouse")[0].data.address, "Địa chỉ mẫu");
  assert.throws(() =>
    submit(
      start,
      "warehouse",
      blank("warehouse", "KHO-DN", "Kho mới"),
      false,
      now,
    ),
  );
  assert.throws(() =>
    submit(
      start,
      "warehouse",
      { ...hn, data: { ...hn.data, site: "Đà Nẵng" } },
      true,
      now,
    ),
  );
  assert.throws(() =>
    submit(start, "warehouse", { ...hn, removed: true }, true, now),
  );
  assert.throws(() => submit(start, "sale", changed, true, now));
  assert.equal(allowed("warehouse", "role"), false);
  assert.equal(allowed("warehouse", "user"), false);
  assert.equal(allowed("warehouse", "supplier"), false);
});
test("Q04 · Excel của Kho chỉ được sửa hai mã cố định", async () => {
  const batch = await previewSheet(
    initialRegistry(),
    "warehouse",
    "warehouse",
    [
      ["KHO-DN", "Kho mới", "Mẫu"],
      ["KHO-HN", "Kho Hà Nội", "Mẫu"],
    ],
    ["id", "name", "address"],
    true,
    now,
  );
  assert.deepEqual(
    batch.rows.map((row) => row.state),
    ["Lỗi", "Sửa"],
  );
  assert.equal(active(batch.next.rows, "warehouse").length, 2);
});

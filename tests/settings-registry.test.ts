import test from "node:test";
import assert from "node:assert/strict";
import {
  active,
  blank,
  ceiling,
  initialRegistry,
  plan,
  resolveRequest,
  rolesOf,
  submit,
  type Registry,
  type Item,
} from "../modules/settings/logic/registry";
import { initialBook, ledger } from "../modules/settings/logic/control";
const now = "2026-12-28T02:00:00.000Z";
const start = initialRegistry();
const add = (x: Item, reg: Registry = start) =>
  submit(reg, "admin", x, false, now);
const user = (reg: Registry, id = "TK-KD") =>
  active(reg.rows, "user").find((r) => r.id === id)!;
const assign = {
  ...blank("group", "GROUP-1", "Kinh doanh 1"),
  members: ["TK-KD"],
  roles: ["VT-MANAGER"],
};
test("F20 · Sổ cũ đọc được, không ghi đè danh mục và phiếu đang chờ", () => {
  const old = initialBook();
  assert.deepEqual(ledger.parse(old), old);
  const next = add(assign);
  assert.deepEqual(ledger.parse({ ...old, registry: next }).registry, next);
  assert.equal(start.pending.length, 0);
});
test("Q133 · Tách tài khoản quản trị kể cả cấp gián tiếp và bảo vệ người quản trị cuối", () => {
  assert.throws(() => add({ ...assign, members: ["TK-QT"] }), /tách/);
  assert.throws(() => add({ ...assign, roles: ["VT-ADMIN"] }), /tách/);
  assert.throws(
    () =>
      submit(
        start,
        "admin",
        { ...user(start, "TK-QT"), removed: true },
        true,
        now,
      ),
    /Quản trị mẫu/,
  );
  assert.throws(
    () => submit(start, "sale", assign, false, now),
    /không được ghi/,
  );
  assert.throws(
    () => submit(start, "director", assign, false, now),
    /không được ghi/,
  );
});
test("Q138 · Gán qua nhóm chỉ được dùng sau khi Giám đốc xác nhận đúng một lần", () => {
  const queued = add(assign);
  assert.equal(queued.pending.length, 1);
  assert.equal(rolesOf(queued.rows, user(queued)).length, 1);
  assert.throws(() => add(assign, queued), /phiếu chờ/);
  assert.throws(() => resolveRequest(queued, "admin", 1, true), /Giám đốc/);
  const approved = resolveRequest(queued, "director", 1, true);
  assert.deepEqual(
    rolesOf(approved.rows, user(approved)).map((v) => v.id),
    ["VT-MANAGER", "VT-SALE"],
  );
  assert.throws(
    () => resolveRequest(approved, "director", 1, true),
    /phiếu chờ/,
  );
  const rejected = resolveRequest(queued, "director", 1, false);
  assert.deepEqual(rejected.rows, start.rows);
});
test("Q138 · Đổi email người nắm quyền cao phải duyệt, không nhận khi phiên bản đã đổi", () => {
  const current = user(start, "TK-KT");
  const queued = submit(
    start,
    "admin",
    { ...current, data: { ...current.data, email: "taichinh@example.test" } },
    true,
    now,
  );
  assert.equal(queued.pending.length, 1);
  const changed = add(
    blank("position", "VT-02", "Điều phối", { unit: "VP" }),
    queued,
  );
  assert.throws(() => resolveRequest(changed, "director", 1, true), /thay đổi/);
  assert.equal(user(changed, "TK-KT").data.email, current.data.email);
});
test("Q137 · Vai trò mới không mặc định có quyền, quyền con cần quyền xem, Sale không xuất", () => {
  const role = blank("role", "VT-NEW", "Tư vấn", { base: "sale" });
  assert.equal(add(role).rows.at(-1)?.grants.length, 0);
  assert.ok(!ceiling("sale").includes("contacts.x"));
  assert.throws(
    () => add({ ...role, grants: ["contacts.s"] }),
    /thiếu quyền xem/,
  );
  assert.throws(
    () => add({ ...role, grants: ["contacts.v", "contacts.x"] }),
    /vượt giới hạn/,
  );
  assert.deepEqual(
    add({ ...role, grants: ["contacts.v", "contacts.s"] }).rows.at(-1)?.grants,
    ["contacts.v", "contacts.s"],
  );
  assert.throws(
    () =>
      submit(start, "admin", { ...start.rows[0], name: "Thử sửa" }, true, now),
    /vai trò chuẩn/,
  );
});
test("F20 · Chặn mã trùng, đơn vị vòng, vị trí sai đội, tệp lưu trữ còn liên kết", () => {
  const a = blank("unit", "TEST-1", "Tổ khảo sát", {
      level: "Đội",
      parent: "VP",
    }),
    reg = add(a);
  assert.throws(() => add(a, reg), /Mã đã dùng/);
  assert.throws(
    () => plan(reg, "admin", { ...a, data: { ...a.data, parent: a.id } }, true),
    /vòng/,
  );
  const u = user(reg);
  assert.throws(
    () =>
      plan(reg, "admin", { ...u, data: { ...u.data, position: "LD" } }, true),
    /thuộc đơn vị/,
  );
  const position = blank("position", "TEST-2", "Khảo sát", { unit: a.id }),
    both = add(position, reg);
  assert.throws(
    () => submit(both, "admin", { ...a, removed: true }, true, now),
    /tham chiếu/,
  );
  const archived = submit(
    both,
    "admin",
    { ...position, removed: true },
    true,
    now,
  );
  assert.equal(active(archived.rows, "position").length, 2);
  const restored = submit(archived, "admin", position, true, now);
  assert.equal(active(restored.rows, "position").length, 3);
});
test("Q04 · Giữ đúng hai kho và ba showroom", () => {
  assert.equal(active(start.rows, "warehouse").length, 2);
  assert.throws(
    () =>
      submit(
        start,
        "director",
        blank("warehouse", "DN", "Kho mới", { site: "Đà Nẵng" }),
        false,
        now,
      ),
    /Chỉ dùng kho/,
  );
  assert.throws(
    () => add(blank("unit", "SR-04", "Điểm mới", { level: "Showroom" })),
    /ba showroom/,
  );
});
test("F20 · Thư và giới hạn truy cập chỉ nhận cấu hình thử hợp lệ", () => {
  const mail = blank("mail", "MAIL-01", "Gửi mẫu", {
    app: "Mặc định",
    host: "smtp.example.test",
    email: "hq@example.test",
    port: "465",
    tls: "TLS",
  });
  assert.equal(add(mail).rows.at(-1)?.id, "MAIL-01");
  assert.throws(
    () => add({ ...mail, data: { ...mail.data, port: "65536" } }),
    /65535/,
  );
  assert.throws(
    () => add({ ...mail, data: { ...mail.data, email: "a@other.test" } }),
    /example.test/,
  );
  assert.throws(
    () => add(blank("security", "SECURITY", "Thử", { ip: "999.12.3.4" })),
    /CIDR/,
  );
  assert.throws(
    () =>
      add(blank("security", "SECURITY", "Thử", { from: "18:00", to: "08:00" })),
    /khoảng giờ/,
  );
});

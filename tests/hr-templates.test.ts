import assert from "node:assert/strict";
import test from "node:test";
import { sample } from "../modules/hr/logic/sample";
import { names, visible } from "../modules/hr/logic/calendar";
import { matrix } from "../modules/hr/logic/role-matrix";
import type { Role, Command } from "../modules/hr/types";
import { transition } from "../modules/hr/logic/commands";
import { formMessage, projectColumns } from "../modules/hr/Templates";
import {
  defaultTemplates,
  fillTemplate,
  templateError,
  templateKey,
  formLabels,
  type Templates,
} from "../modules/hr/template-options";
import { migrateBook } from "../modules/hr/logic/ledger";
const d = "2026-12-21";
const ctx = { actor: names.hr, op: "tpl", rev: 0, at: d + "T09:00:00+07:00" };
const db = sample(d);
test("2F · năm vai trò kiểm tra trực tiếp quyền xem, duyệt đơn, sửa quy định, khóa và xuất", () => {
  const b = sample(d),
    pending = b.forms.find((f) => f.status === "Chờ duyệt")!;
  pending.stageAt = ctx.at; // Trước hạn chuyển cho Giám đốc theo Q22.
  b.periods["2026-11"] = { sent: ctx.at, locked: "", rows: [], confirmed: [], factors: [] };
  const cmd = (actor: string, c: Command, allow: boolean) => {
    const work = () => transition(b, c, { ...ctx, actor });
    if (allow) assert.doesNotThrow(work);
    else assert.throws(work);
  };
  for (const role of Object.keys(names) as Role[]) {
    const actor = names[role];
    const table = matrix(role);
    const isHr = role === "hr",
      exporter = isHr || role === "director";
    assert.equal(table["Bảng công"].includes("Khóa"), isHr);
    assert.equal(table["Bảng công"].includes("Xuất"), exporter);
    assert.equal(table["Quy định"].includes("Sửa"), isHr);
    assert.equal(visible(b, actor).length > 1, exporter || role === "manager");
    cmd(actor, { action: "approve", id: pending.id, note: "Đã kiểm tra" }, role === "manager");
    cmd(actor, { action: "lock", month: "2026-11" }, isHr);
    b.periods["2026-11"].locked = ctx.at;
    cmd(actor, { action: "export", month: "2026-11" }, exporter);
    cmd(actor, { action: "regulation", section: "requests", unit: "", from: d, policy: b.policy }, isHr);
    b.periods["2026-11"].locked = "";
  }
});
test("2F · tài khoản nghỉ việc không còn được ghi dù còn trạng thái hoạt động", () => {
  const b = sample(d);
  b.employees[0].left = d;
  assert.throws(
    () =>
      transition(
        b,
        { action: "reminder", key: "activity", enabled: true },
        { ...ctx, actor: names.employee },
      ),
    /quyền/,
  );
});
const update = (templates: Templates, actor = names.hr) =>
  transition(db, { action: "templates", templates }, { ...ctx, actor });
test("2F · biến tùy theo mẫu. Không cho đưa họ tên hoặc mã nhân viên vào nhắc tự động", () => {
  assert.equal(templateError("document.NGHI_PHEP", "{ho_ten} · {loai_don}"), "");
  assert.match(templateError("submit.NGHI_PHEP", "{ho_ten}"), /biến/);
  assert.match(templateError("missing", "{ma_nv}"), /biến/);
  assert.match(templateError("confirm", "{ky_cong"), /biến/);
  assert.equal(fillTemplate("Kỳ {ky_cong}", { ky_cong: "12/2026" }), "Kỳ 12/2026");
});
test("2F · Nhân sự lưu, Giám đốc chỉ xem. Dữ liệu cũ và thông báo từng loại tách riêng", () => {
  const t = defaultTemplates(),
    f = db.forms[0];
  t.messages[templateKey("document", f.kind)] = "{ma_don} · {ho_ten}";
  t.messages[templateKey("submit", f.kind)] = "Cần duyệt {ma_don}";
  assert.throws(() => update(t, names.director), /quyền/);
  assert.throws(() => update(t, names.employee), /quyền/);
  const saved = migrateBook(update(t), d);
  assert.equal(formMessage(f, saved.templates), "Cần duyệt " + f.id);
  assert.equal(formMessage(f, saved.templates, "Mẫu", true), f.id + " · Mẫu");
  assert.equal(formMessage(db.forms[1], saved.templates), "");
  assert.deepEqual(db.forms, saved.forms);
  assert.throws(() => update({ ...t, messages: { "document.SAI": "{ho_ten}" } }));
  assert.throws(() => update({ ...t, messages: { confirm: "{tu_ngay}" } }));
});
test("2F · chọn và sắp cột, không chấp nhận cột trùng, cột ngoài mẫu hay mẫu trống", () => {
  const t = defaultTemplates();
  assert.deepEqual(projectColumns([2, 0, 1], formLabels), ["Loại đơn", "Mã đơn", "Mã NV"]);
  for (const cols of [[], [0, 0], [0, 99]]) assert.throws(() => update({ ...t, forms: cols }));
});
test("2F · xuất danh sách đơn không lộ nháp của người khác", () => {
  const b = sample(d);
  b.forms[0].status = "Nháp";
  const row = { action: "exportRequests" as const, ids: [b.forms[0].id] };
  assert.throws(() => transition(b, row, ctx), /danh sách/);
  const out = { ...row, ids: [b.forms[1].id] };
  assert.throws(() => transition(b, out, { ...ctx, actor: names.employee }), /quyền/);
  assert.equal(transition(b, out, ctx).rev, 1);
});

import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LauncherMenu } from "../components/crm/Launcher";

test("Ba liên kết nhanh tách khỏi menu chính và ẩn trong phiên nội bộ", () => {
  for (const portable of [true, false]) {
    const html = renderToStaticMarkup(
      createElement(LauncherMenu, { portable, previews: true }),
    );
    const live = renderToStaticMarkup(
      createElement(LauncherMenu, { portable, previews: false }),
    );
    assert.ok(html.includes('role="group" aria-label="Trang nhân sự"'));
    for (const page of ["people", "workflow", "payroll"]) {
      const href = 'href="' + (portable ? page + ".html" : "/" + page) + '"';
      assert.ok(html.includes(href));
      assert.ok(!live.includes(href));
    }
  }
});
import {
  closePeriod,
  move,
  pay,
  schema,
  scores,
  seed,
  sources,
  type Book,
} from "../modules/teamspace/logic/model";
import {
  checkRows,
  fields,
  match,
  peopleOptions,
} from "../modules/teamspace/logic/inputs";

const day = "2026-12-26",
  period = day.slice(0, 7);
function complete(b: Book) {
  move(b, "BG-001", "next", day, "NV000001", "", 12.5);
  move(b, "BG-001", "next", day, "VNK01");
  move(b, "BG-001", "next", day, "VNK01");
}
test("Mọi người nhận nhiệm vụ và lương mẫu đều hoàn tất tiếp nhận", () => {
  const b = seed(day),
    active = peopleOptions(b);
  for (const t of b.tasks) {
    assert.ok(active[t.tech]);
    assert.ok(active[t.sales]);
  }
  for (const e of b.entries) assert.ok(active[e.person]);
  assert.deepEqual(schema.parse(b), b);
});
test("Ghép cột không dấu, từ chối nguyên lô có lỗi trùng mã, ngày và công thức", () => {
  const b = seed(day),
    list = fields("people", b, period, day);
  assert.deepEqual(
    match(list, ["Ho va ten", "Ma nhan vien"]).slice(0, 2),
    [1, 0],
  );
  const row = Object.fromEntries(list.map((f) => [f.key, f.example]));
  const r = checkRows("people", b, list, [
    row,
    { ...row, id: row.id.toLowerCase() },
    { ...row, id: "M2", joined: "31/02/2026", name: "=4+4" },
  ]);
  assert.equal(r.ok, false);
  assert.equal(r.next, b);
  assert.ok(r.issues[1].id && r.issues[2].joined && r.issues[2].name);
  const p = checkRows("people", b, list, [row]);
  assert.ok(p.ok);
  assert.equal(p.next.staff[0].phase, 0);
  assert.ok(!peopleOptions(p.next)[row.id]);
});
test("Bàn giao đúng người, không chuyển sai thẻ, bắt buộc diện tích", () => {
  const b = seed(day),
    before = structuredClone(b.tasks);
  assert.throws(() => move(b, "BG-001", "next", day, "NV000001"), /diện tích/);
  assert.throws(
    () => move(b, "BG-001", "next", day, "VNK01", "", 8),
    /phụ trách/,
  );
  assert.deepEqual(b.tasks, before);
  complete(b);
  assert.equal(b.tasks[0].stage, 3);
  assert.equal(b.tasks[0].area, 12.5);
  assert.deepEqual(b.tasks.slice(1), before.slice(1));
});
test("Làm lại không tăng điểm, chỉ cộng phát sinh sau duyệt một lần", () => {
  const b = seed(day),
    id = "NV000001",
    total = () => scores(b, id, period);
  const initial = total();
  complete(b);
  move(b, "BG-001", "back", day, "manager", "Kiểm tra bản vẽ");
  complete(b);
  assert.equal(total(), initial + 5);
  move(b, "BG-001", "extra", day, id, "Đo hạng mục phụ");
  assert.throws(() => move(b, "BG-001", "accept", day, id));
  assert.equal(total(), initial + 5);
  move(b, "BG-001", "accept", day, "manager");
  assert.equal(total(), initial + 6);
  assert.throws(() => move(b, "BG-001", "accept", day, "manager"));
  assert.equal(scores(b, id, "2027-01"), 0);
});
test("Duyệt hủy theo đúng một hoặc hai cấp, khóa bước khi đang chờ", () => {
  for (const mode of ["manager", "two"] as const) {
    const b = seed(day);
    b.config.approval = mode;
    move(b, "BG-001", "cancel", day, "NV000001", "Thay đổi yêu cầu");
    assert.throws(() => move(b, "BG-001", "next", day, "manager", "", 12));
    assert.throws(() => move(b, "BG-001", "approve", day, "director"));
    move(b, "BG-001", "approve", day, "manager");
    if (mode === "two") {
      assert.equal(b.tasks[0].cancel, 2);
      move(b, "BG-001", "approve", day, "director");
    }
    assert.equal(b.tasks[0].cancel, 3);
  }
});
test("Hiệu suất ưu tiên cá nhân rồi chức danh rồi bộ phận", () => {
  const b = seed(day),
    e = b.entries.find((e) => e.person === "NV000001")!,
    p = b.staff.find((p) => p.id === e.person)!;
  assert.equal(pay(b, e).bonus, 375000);
  b.config.rules.push({ scope: "title", value: p.title, rate: 0, point: 1000 });
  assert.equal(pay(b, e).bonus, 5000);
  b.config.rules.push({ scope: "person", value: p.id, rate: 0, point: 2000 });
  assert.equal(pay(b, e).bonus, 10000);
});
test("Chốt đủ bảy nguồn, điểm mới yêu cầu đối chiếu lại đúng kỳ, không đổi phiếu đã chốt", () => {
  const b = seed(day);
  assert.throws(() => closePeriod(b, period), /7 nguồn/);
  b.checks[period] = sources.map((_, i) => i);
  b.checks["2027-01"] = [1];
  complete(b);
  assert.ok(!b.checks[period].includes(1));
  assert.deepEqual(b.checks["2027-01"], [1]);
  b.checks[period].push(1);
  closePeriod(b, period);
  const e = b.entries.find((e) => e.person === "NV000001")!,
    s = pay(b, e);
  b.config.rules = [];
  b.config.standard = 1;
  assert.deepEqual(pay(b, e), s);
  const before = structuredClone(b);
  assert.throws(
    () => move(b, "BG-001", "extra", day, e.person, "Thử sau chốt"),
    /khóa/,
  );
  assert.deepEqual(b, before);
  const list = fields("payroll", b, period, day),
    row = Object.fromEntries(list.map((f) => [f.key, f.example]));
  assert.ok(checkRows("payroll", b, list, [row]).issues[0].period);
});
test("Không cho số tiền lẻ hoặc âm, trùng dòng lương và dùng sai mã nhiệm vụ", () => {
  const b = seed(day);
  for (const app of ["payroll", "workflow"] as const) {
    const list = fields(app, b, period, day),
      row = Object.fromEntries(list.map((f) => [f.key, f.example]));
    assert.ok(checkRows(app, b, list, [row]).ok);
    assert.ok(!checkRows(app, b, list, [row, row]).ok);
    if (app === "payroll")
      for (const base of ["-1", "0.02", "1e8", "9.000"])
        assert.ok(checkRows(app, b, list, [{ ...row, base }]).issues[0].base);
    else
      assert.ok(
        checkRows(app, b, list, [{ ...row, tech: "KHONGCO" }]).issues[0].tech,
      );
  }
});

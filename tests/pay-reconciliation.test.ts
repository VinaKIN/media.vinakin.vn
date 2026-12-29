import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { seedBook, apply, project } from "../modules/payroll/run/book";
import { initial } from "../modules/payroll/logic/catalog";
import {
  compare,
  comparisonSheet,
  parseComparison,
} from "../modules/payroll/run/comparison";
import type { Action, Role } from "../modules/payroll/run/model";
function make() {
  let b = seedBook(randomUUID);
  const period = b.periods[0].id,
    cat = initial();
  const run = (role: Role, a: Action) =>
    (b = apply(b, role, a, cat, "2026-12-28T03:00:00.000Z", randomUUID));
  for (const [role, op] of [
    ["hr", "seal"],
    ["finance", "calculate"],
    ["finance", "submit"],
    ["director", "approve"],
    ["finance", "lock"],
  ] as const)
    run(role, { op, period });
  return {
    get b() {
      return b;
    },
    get c() {
      return b.periods[0];
    },
    run,
    period,
  };
}
test("Đối chiếu từng đồng, không bù trừ sai khác giữa hai người", () => {
  const f = make(),
    rows = comparisonSheet(f.c);
  const a = parseComparison(rows, f.c);
  assert.equal(compare(f.c, a).length, 0);
  a[0].net++;
  a[1].net--;
  const diffs = compare(f.c, a);
  assert.deepEqual(
    diffs.map((v) => v.delta),
    [-1, 1],
  );
  const review: Action = {
    op: "compare",
    period: f.period,
    lines: a,
    source: "Đối chiếu mẫu",
    notes: [],
  };
  assert.throws(() => f.run("director", review));
  assert.throws(() => f.run("finance", review), /giải trình/);
  f.run("finance", {
    ...review,
    notes: diffs.map((d) => ({
      key: d.key,
      text: "Chênh một đồng do làm tròn",
    })),
  });
  assert.equal(f.c.reviews?.[0].notes.length, 2);
  assert.equal(project(f.b, "hr").periods[0].reviews, undefined);
  assert.equal(project(f.b, "employee").periods[0].reviews, undefined);
  assert.equal(f.c.rows[0].net, 34220000);
});
test("Đối chiếu từ chối khác kỳ, dòng trùng, thiếu người và công thức bảng tính", () => {
  const f = make(),
    rows = comparisonSheet(f.c);
  assert.throws(() => parseComparison(rows.slice(0, -1), f.c));
  assert.throws(() => parseComparison([...rows, rows[1]], f.c));
  const bad = structuredClone(rows);
  bad[1][0] = "2026-08";
  assert.throws(() => parseComparison(bad, f.c));
  rows[1][rows[0].indexOf("Thực lĩnh")] = "=10+20";
  assert.throws(() => parseComparison(rows, f.c));
});
test("Phiếu chụp tiêu đề và quyền in tại thời điểm phát hành, thư chỉ thay đúng trường", () => {
  const f = make(),
    { run, period } = f;
  run("finance", {
    op: "settings",
    data: {
      ...f.b.settings,
      allowPrint: false,
      title: "Tiêu đề ban đầu",
      emailBody: "Chào {{employee_name}} · kỳ {{period_name}}",
    },
  });
  run("finance", {
    op: "publish",
    period,
    people: ["NV01"],
    at: "",
    due: "2026-12-31",
  });
  run("finance", {
    op: "settings",
    data: { ...f.b.settings, title: "Tên mới", allowPrint: true },
  });
  const s = f.c.slips[0];
  assert.equal(s.presentation?.title, "Tiêu đề ban đầu");
  assert.equal(s.body, "Chào Minh An · kỳ 12/2026");
  run("employee", { op: "open", period, slip: s.id });
  assert.throws(
    () => run("employee", { op: "print", period, slip: s.id }),
    /in phiếu/,
  );
  run("finance", { op: "resend", period, person: "NV01" });
  assert.equal(f.c.slips[0].reminders, 0);
  assert.equal(f.c.slips[0].resends, 1);
});
test("Không làm lộ nội dung trao đổi khi chưa mở khóa, giữ các vòng phản hồi", () => {
  const f = make(),
    { run, period } = f;
  run("finance", {
    op: "publish",
    period,
    people: ["NV01"],
    at: "",
    due: "2026-12-31",
  });
  const slip = f.c.slips[0].id;
  run("employee", { op: "open", period, slip });
  run("employee", {
    op: "dispute",
    period,
    slip,
    reason: "Hỏi khoản tháng này",
  });
  run("finance", {
    op: "answer",
    period,
    person: "NV01",
    reason: "Đã kiểm tra lần đầu",
  });
  run("employee", { op: "dispute", period, slip, reason: "Hỏi thêm lần hai" });
  run("finance", { op: "settings", data: { ...f.b.settings, protect: true } });
  assert.equal(f.c.slips[0].thread?.length, 3);
  assert.ok(!JSON.stringify(project(f.b, "employee")).includes("Hỏi thêm"));
  assert.match(
    JSON.stringify(project(f.b, "employee", true)),
    /Đã kiểm tra lần đầu/,
  );
});
test("Phiếu từ kỳ cũ không được dùng để xác nhận thay bản điều chỉnh", () => {
  const f = make(),
    { run, period } = f;
  run("finance", {
    op: "publish",
    period,
    people: ["NV01"],
    at: "",
    due: "2026-12-31",
  });
  const slip = f.c.slips[0].id;
  run("employee", { op: "open", period, slip });
  run("finance", {
    op: "create",
    month: f.c.month,
    seq: 1,
    name: "Điều chỉnh",
    unit: "VinaKIN",
    kind: "Chi tiết",
    template: "T1",
    standard: 26,
    report: true,
    adjusts: period,
  });
  for (const [role, op] of [
    ["hr", "seal"],
    ["finance", "calculate"],
    ["finance", "submit"],
    ["director", "approve"],
    ["finance", "lock"],
  ] as const)
    run(role, { op, period: f.c.id });
  assert.throws(
    () => run("employee", { op: "accept", period, slip }),
    /điều chỉnh/,
  );
});

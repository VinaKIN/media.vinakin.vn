import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  apply,
  seedBook,
  reference,
  project,
} from "../modules/payroll/run/book";
import { closed, parseSheet, summary } from "../modules/payroll/run/ledger";
import { initial } from "../modules/payroll/logic/catalog";
import {
  progressive,
  compute,
  grossFromNet,
} from "../modules/payroll/run/calculator";
import type { Role, Action } from "../modules/payroll/run/model";
function fixture() {
  let book = seedBook(randomUUID);
  const catalog = initial(),
    period = book.periods[0].id;
  const send = (role: Role, a: Action, now = "2026-12-28T03:00:00.000Z") =>
    (book = apply(book, role, a, catalog, now, randomUUID));
  const calculate = () => {
    send("hr", { op: "seal", period });
    send("finance", { op: "calculate", period });
  };
  const lock = () => {
    calculate();
    send("finance", { op: "submit", period });
    send("director", { op: "approve", period });
    send("finance", { op: "lock", period });
  };
  return {
    period,
    catalog,
    send,
    calculate,
    lock,
    get b() {
      return book;
    },
    get c() {
      return book.periods[0];
    },
  };
}
test("Mẫu theo bậc và khoản ăn trưa · áp dụng từng người, chặn bậc chưa cấu hình", () => {
  const f = fixture(),
    t = structuredClone(f.b.templates[0]);
  t.format = 2;
  t.columns.unshift({
    code: "PHU_CAP_AN_TRUA",
    label: "Trưa",
    formula: "=LUONG_CO_BAN*0.01",
    show: true,
  });
  f.send("finance", { op: "template", data: t });
  f.calculate();
  assert.equal(f.c.rows[0].wage, 10000000);
  assert.equal(f.c.rows[1].wage, 15000000);
  assert.equal(f.c.rows[1].extras[0].amount, 150000);
  const invalid = compute(
    { ...f.c.staff[0], grade: 10 },
    f.c.inputs[0],
    26,
    reference,
    t,
    f.catalog.items,
  );
  assert.match(invalid.issue, /thang lương/);
});
test("Mẫu tính tay · lương 40 triệu, nộp 4,2 triệu, còn tính thuế 20,8 triệu", () => {
  const f = fixture();
  f.calculate();
  const r = f.c.rows[0];
  assert.equal(r.issue, "");
  assert.equal(r.gross, 40000000);
  assert.equal(r.insurance, 4200000);
  assert.equal(r.taxable, 20800000);
  assert.deepEqual(r.bands, [500000, 1080000, 0, 0, 0]);
  assert.equal(r.net, 34220000);
  assert.equal(r.company, 8600000);
  const t = summary(f.c.rows);
  assert.equal(t.gross - t.deduct - t.advance, t.net);
});
test("Biên bậc và quy đổi NET về mức nhỏ nhất", () => {
  for (const n of [
    0, 1, 9999999, 10000000, 10000001, 30000000, 60000000, 100000000, 120000000,
  ]) {
    const net = n - progressive(n, reference).tax;
    const gross = grossFromNet(net, reference);
    assert.ok(gross <= n);
    assert.equal(gross - progressive(gross, reference).tax, net);
    if (gross)
      assert.ok(gross - 1 - progressive(gross - 1, reference).tax < net);
  }
  assert.equal(progressive(120000000, reference).tax, 27500000);
});
test("Chặn sửa công, trùng dữ liệu, công vượt và giữ nguyên khi nhập hỏng", () => {
  const { send, c, period } = fixture(),
    x = c.inputs[0];
  assert.throws(() =>
    send("finance", { op: "inputs", period, lines: [{ ...x, days: 25 }] }),
  );
  assert.throws(() =>
    send("hr", { op: "attendance", period, lines: [{ id: x.id, days: 24.1 }] }),
  );
  assert.throws(() => send("finance", { op: "inputs", period, lines: [x, x] }));
  assert.throws(() => parseSheet("id;KPI\nNV01;1\nNV01;2", c, "finance"));
  assert.throws(() => parseSheet("id;Ngày công\nNV01;25", c, "finance"));
  assert.throws(() => parseSheet("id;KPI\nNV01;=2+2", c, "finance"));
  assert.equal(
    parseSheet("Mã nhân viên;Ngày công\nNV01;25,5", c, "hr")[0].days,
    25.5,
  );
  assert.equal(
    parseSheet("Mã nhân viên\tKPI\nNV01\t1500000", c, "finance")[0].kpi,
    1500000,
  );
  send("hr", { op: "attendance", period, lines: [{ id: x.id, days: 27 }] });
  assert.throws(() => send("hr", { op: "seal", period }));
});
test("Chặn kết quả lỗi, công thức vòng, căn cứ thay đổi và tự duyệt", () => {
  const f = fixture(),
    { period, send } = f;
  const t = f.b.templates[0];
  assert.throws(() =>
    send("finance", {
      op: "template",
      data: {
        ...t,
        columns: [
          ...t.columns,
          {
            code: "PHU_CAP_AN_TRUA",
            label: "Trưa",
            formula: "=PHU_CAP_AN_TRUA",
            show: true,
          },
        ],
      },
    }),
  );
  send("finance", {
    op: "inputs",
    period,
    lines: [{ ...f.c.inputs[0], advance: 99999999 }],
  });
  f.calculate();
  assert.match(f.c.rows[0].issue, /âm/);
  assert.throws(() => send("finance", { op: "submit", period }));
  send("finance", {
    op: "inputs",
    period,
    lines: [{ ...f.c.inputs[0], advance: 0 }],
  });
  assert.equal(f.c.status, 1);
  assert.equal(f.c.rows.length, 0);
  send("finance", { op: "calculate", period });
  send("finance", { op: "policy", data: { ...reference, self: 12000000 } });
  assert.throws(() => send("finance", { op: "submit", period }));
  send("finance", { op: "calculate", period });
  send("finance", { op: "submit", period });
  assert.throws(() => send("finance", { op: "approve", period }));
  send("director", { op: "return", period, reason: "Kiểm tra lại" });
  assert.equal(f.c.status, 1);
});
test("Tỷ lệ cố định, trần riêng và nghỉ 14 ngày", () => {
  const f = fixture(),
    e = f.c.staff[0],
    x = f.c.inputs[0];
  const r = compute(
    { ...e, tax: "Cố định", base: 80000000 },
    x,
    26,
    reference,
    f.b.templates[0],
    f.catalog.items,
  );
  assert.equal(r.tax, 4000000);
  assert.equal(r.insurance, 5313000);
  assert.equal(
    compute(
      e,
      { ...x, days: 12 },
      26,
      reference,
      f.b.templates[0],
      f.catalog.items,
    ).insurance,
    0,
  );
});
test("Kỳ khóa không sửa, phiên bản điều chỉnh thay thế một lần, không chi trùng", () => {
  const f = fixture(),
    { send, period } = f;
  f.lock();
  const frozen = structuredClone(f.c.rows);
  assert.throws(() => send("finance", { op: "calculate", period }));
  send("finance", {
    op: "create",
    month: f.c.month,
    seq: 1,
    name: "Bù",
    unit: "VinaKIN",
    kind: "Chi tiết",
    template: "T1",
    standard: 26,
    report: true,
    adjusts: period,
  });
  const id = f.c.id;
  assert.equal(closed(f.b).length, 4);
  send("hr", { op: "seal", period: id });
  send("finance", { op: "calculate", period: id });
  send("finance", { op: "submit", period: id });
  send("director", { op: "approve", period: id });
  send("finance", { op: "lock", period: id });
  assert.equal(closed(f.b).length, 4);
  assert.ok(!closed(f.b).some((x) => x.id === period));
  assert.deepEqual(f.b.periods[1].rows, frozen);
  assert.throws(() => send("finance", { op: "pay", period: id }));
});
test("Hẹn giờ, phiếu riêng, khiếu nại, trả lời và xác nhận đúng người", () => {
  const f = fixture(),
    { send, period } = f;
  f.lock();
  const publish = {
    op: "publish" as const,
    period,
    people: ["NV01", "NV02"],
    due: "2026-12-30",
    at: "2026-12-28T04:00:00.000Z",
  };
  send("finance", publish);
  assert.throws(() => send("finance", publish));
  assert.throws(() => send("finance", { op: "dispatch", period }));
  assert.equal(project(f.b, "employee").periods.length, 3);
  send("finance", { op: "dispatch", period }, "2026-12-28T05:00:00.000Z");
  const v = project(f.b, "employee").periods[0];
  assert.equal(v.rows.length, 1);
  assert.equal(v.staff.length, 1);
  assert.equal(v.slips.length, 1);
  assert.equal(project(f.b, "hr").periods[0].rows.length, 0);
  const slip = v.slips[0].id;
  assert.throws(() =>
    send("employee", { op: "open", period, slip: f.c.slips[1].id }),
  );
  send("employee", { op: "open", period, slip });
  send("employee", { op: "dispute", period, slip, reason: "Đối chiếu công" });
  assert.throws(() => send("finance", { op: "pay", period }));
  send("finance", {
    op: "answer",
    period,
    person: "NV01",
    reason: "Đã kiểm tra",
  });
  send("employee", { op: "accept", period, slip });
  assert.throws(() => send("employee", { op: "accept", period, slip }));
});

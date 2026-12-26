import assert from "node:assert/strict";
import test from "node:test";
import { sample } from "../modules/hr/logic/sample";
import { transition, evidence } from "../modules/hr/logic/commands";
import { names, totals, workday, rulesOn } from "../modules/hr/logic/calendar";
import { migrateBook } from "../modules/hr/logic/ledger";
import { effective } from "../modules/hr/logic/rules";
import { alertsFor } from "../modules/hr/logic/settings";
import { projected, impactOf, matchCode, scheduleIssues } from "../modules/hr/logic/regulations";
import { columnsFor, computeCells, validateLayout } from "../modules/hr/logic/columns";
import type { Book, Command, Punch } from "../modules/hr/types";
const day = "2026-12-25",
  at = day + "T10:00:00+07:00";
function run(db: Book, c: Command, actor = names.hr) {
  return transition(db, c, { actor, rev: db.rev, at, op: "test" + db.rev });
}
function setting(db: Book, unit = "", from = day) {
  const { policy, options } = effective(db, unit, from);
  return {
    action: "regulation",
    section: "attendance",
    unit,
    from,
    policy: structuredClone(policy),
    options: structuredClone(options),
  } as const;
}
function data() {
  const db = sample(day);
  db.punches = [];
  db.forms = [];
  return db;
}
function add(db: Book, d = day, start = "08:00", end = "15:30", id = names.employee) {
  for (const kind of ["in", "out"] as const)
    db.punches.push({
      id: id + d + kind,
      day: d,
      employee: id,
      time: kind === "in" ? start : end,
      kind,
      site: "VP",
      project: "",
      method: "GPS",
      photo: true,
      distance: 5,
      accuracy: 5,
      offline: false,
      issues: [],
      created: at,
    });
}
test("6/8 giờ đổi từ 0,75 sang 0,5 từ ngày áp dụng, giữ bản chốt và mốc gốc", () => {
  const db = data(),
    p = db.employees[0];
  add(db);
  add(db, "2026-12-24");
  const rows = totals(db, "2026-11", day);
  db.periods["2026-11"] = { rows, locked: at, confirmed: [], factors: [150, 200, 300], sent: at };
  const c = setting(db);
  c.options.partialShift = "half";
  const next = run(db, c);
  assert.equal(workday(db, p, day, day).credit, 0.75);
  assert.equal(workday(next, p, day, day).credit, 0.5);
  assert.equal(workday(next, p, "2026-12-24", day).credit, 0.75);
  assert.deepEqual(next.punches, db.punches);
  assert.deepEqual(totals(next, "2026-11", day), rows);
  assert.deepEqual(migrateBook(next, day), next);
  assert.throws(() => run(db, c, names.director));
});
test("Kho con kế thừa, có thể đặt riêng, trả về cha và không ảnh hưởng văn phòng", () => {
  const db = data(),
    kho = db.employees.find((p) => p.org === "KHO")!;
  db.units!.push({ id: "X", name: "Xưởng", parent: "KHO" });
  kho.unit = "X";
  const c = setting(db, "KHO");
  c.options.partialShift = "half";
  const n = run(db, c);
  assert.equal(rulesOn(n, kho, day).calculation.partialShift, "half");
  assert.notEqual(rulesOn(n, db.employees[0], day).calculation.partialShift, "half");
  const child = setting(n, "X");
  child.options.partialShift = "minutes";
  const own = run(n, child);
  assert.equal(rulesOn(own, kho, day).calculation.partialShift, "minutes");
  assert.equal(impactOf(n, child, day).people, 1);
  assert.equal(rulesOn(run(own, { ...child, inherit: true }), kho, day).calculation.partialShift, "half");
});
test("12 tháng và tổng hợp dùng chung lịch, chuẩn riêng ưu tiên nhân viên", () => {
  const db = data(),
    p = db.employees[0];
  assert.equal(projected(db, p, 2026).at(-1)?.standard, 25);
  assert.equal(totals(db, "2026-12", day)[0].standard, 25);
  const c = setting(db);
  c.options.targets = [
    { by: "unit", key: p.org, days: 22 },
    { by: "employee", key: p.id, days: 23 },
  ];
  const next = run(db, c);
  assert.equal(totals(next, "2026-12", day)[0].standard, 23);
  assert.equal(projected(next, p, 2026)[11].standard, 23);
});
test("Cột công thức chỉ nhận toán học, không vòng lặp hoặc chia 0", () => {
  const base = columnsFor("summary");
  const cols = [...base, { id: "X1", label: "Kiểm tra", visible: true, formula: "(credit + 2) × 3 ÷ 2" }];
  validateLayout("summary", cols);
  assert.equal(computeCells(cols, { credit: 2 }).X1, 6);
  for (const formula of ["1/0", "X1 + 3", "constructor", "x()", "credit;1", "(3", "1 2"]) {
    const bad = [...base, { ...cols.at(-1)!, formula }];
    assert.throws(() => validateLayout("summary", bad));
  }
  assert.throws(
    () => computeCells([...base, { ...cols.at(-1)!, formula: "1/credit" }], { credit: 0 }),
    /chia cho 0/i,
  );
});
test("Ca linh hoạt chỉ miễn muộn khi đã làm bù, không sửa giờ gốc", () => {
  const db = data(),
    p = db.employees[0];
  add(db, day, "08:20", "17:50");
  const c = setting(db);
  c.options.flex = true;
  const n = run(db, c),
    r = workday(n, p, day, day);
  assert.equal(r.late, 0);
  assert.equal(r.minutes, 480);
  assert.equal(r.arrive, "08:20");
  n.punches[1].time = "17:30";
  assert.equal(workday(n, p, day, day).late, 20);
});
test("Ngày lễ, nghỉ hưởng công và tính theo hệ số tách khỏi ngày phép", () => {
  const db = data(),
    p = db.employees[0];
  db.policy.holidays = [day];
  const c = setting(db);
  c.options.paidHoliday = true;
  c.options.workedHoliday = "remaining";
  const n = run(db, c);
  assert.equal(workday(n, p, day, day).credit, 1);
  assert.equal(totals(n, "2026-12", day)[0].leave, 0);
  add(n);
  assert.equal(workday(n, p, day, day).credit, 2.5);
  c.options.workedHoliday = "both";
  c.options.excludeHolidays = false;
  const b = run(n, c);
  assert.equal(workday(b, p, day, day).credit, 3.25);
  assert.equal(totals(b, "2026-12", day)[0].standard, 25);
});
test("Công tác chỉ theo đơn đã duyệt, không biến thành mốc thực tế", () => {
  const db = data(),
    p = db.employees[0];
  db.forms.push({
    id: "CT",
    employee: p.id,
    kind: "CONG_TAC",
    from: day,
    to: day,
    half: "Cả ngày",
    reason: "Kiểm tra lắp đặt",
    days: 1,
    amount: 0,
    advance: 0,
    shift: "",
    start: "",
    end: "",
    project: "CT-028",
    at,
    stageAt: at,
    steps: ["manager"],
    step: 1,
    status: "Đã duyệt",
    notes: [],
  });
  const c = setting(db);
  c.options.trip = "request";
  assert.equal(workday(db, p, day, day).credit, 0);
  const n = run(db, c);
  assert.equal(workday(n, p, day, day).trip, 1);
  assert.equal(workday(n, p, day, day).arrive, "");
  n.forms[0].status = "Chờ duyệt";
  assert.equal(workday(n, p, day, day).credit, 0);
});
test("Phân ca kiểm tra nghỉ tối thiểu, cảnh báo vượt chuẩn và chặn theo cấu hình", () => {
  const db = data(),
    p = db.employees[0];
  const c = setting(db);
  c.options.minRest = true;
  c.options.restHours = 16;
  c.options.standard = "manual";
  c.policy.standard = 18;
  const n = run(db, c);
  assert.equal(scheduleIssues(n, p, [day]).length, 2);
  c.options.restMode = "block";
  const b = run(n, c);
  assert.throws(
    () => run(b, { action: "assign", from: day, to: day, people: [p.id], shift: p.shift }),
    /Nghỉ giữa ca/,
  );
});
test("Mã phụ chỉ dùng với máy đang hoạt động, không ghép trùng danh tính", () => {
  const db = data(),
    p = db.employees[0];
  const c = setting(db);
  c.options.machines = [
    {
      id: "M1",
      brand: "Mẫu",
      name: "Máy cổng",
      site: "VP-01",
      active: true,
      codes: [
        { code: "XA", employee: p.id },
        { code: "XB", employee: "" },
      ],
    },
  ];
  const n = run(db, c);
  assert.ok(matchCode(n, p, "XA", day));
  assert.ok(!matchCode(n, p, "XB", day));
  c.options.machines[0].active = false;
  assert.ok(!matchCode(run(n, c), p, "XA", day));
  c.options.machines[0].active = true;
  c.options.machines[0].codes[0].code = db.employees[1].code;
  assert.throws(() => run(n, c), /Mã máy/);
});
test("QR bổ sung không bỏ GPS, máy và ảnh. Mã hết hạn, thu hồi, chặn kênh và gửi bù", () => {
  const db = data(),
    p = db.employees[0];
  add(db);
  const v: Punch = { ...db.punches[0], project: "VP-01", method: "QR tĩnh", qrToken: "Q1", channel: "phone" };
  db.punches = [];
  const c = setting(db);
  c.options.methods = { qr: { units: ["VP"], people: [] }, document: { units: [], people: [] } };
  c.options.qrCodes = [{ site: "VP-01", token: "Q1", expires: day, revoked: false }];
  let n = run(db, c);
  assert.ok(evidence(n, v).includes("Cần xác minh bổ sung"));
  c.options.combine = "any";
  n = run(db, c);
  assert.ok(!evidence(n, v).includes("Cần xác minh bổ sung"));
  assert.ok(evidence(n, { ...v, distance: 900, photo: false }).includes("Thiếu ảnh trực tiếp"));
  assert.ok(evidence(n, { ...v, distance: 900 }).includes("Ngoài bán kính GPS"));
  for (const opt of [{ revoked: true }, { expires: "2026-12-24" }]) {
    Object.assign(c.options.qrCodes[0], { revoked: false }, opt);
    assert.ok(evidence(run(db, c), v).some((s) => s.includes("thu hồi")));
  }
  c.options.phone = false;
  assert.throws(() => run(run(db, c), { action: "punch", punch: v }, p.id), /Kênh/);
  c.options.phone = true;
  c.options.failure = "block";
  n = run(db, c);
  assert.throws(() => run(n, { action: "punch", punch: v }, p.id), /QR/);
  assert.ok(
    run(n, { action: "punch", punch: { ...v, offline: true } }, p.id).punches[0].issues.includes(
      "Ghi khi mất mạng",
    ),
  );
});
test("Quy định theo ngày và đơn vị độc lập giữa các nhóm, không sửa kỳ khóa", () => {
  const db = data(),
    p = db.employees[0];
  const c = setting(db, "VP");
  c.options.partialShift = "half";
  const n = run(db, c);
  const next = run(n, {
    action: "regulation",
    section: "punctuality",
    from: day,
    unit: "",
    policy: { ...db.policy, tolerance: 10 },
  });
  assert.equal(rulesOn(next, p, day).policy.tolerance, 10);
  assert.equal(rulesOn(next, p, day).calculation.partialShift, "half");
  assert.equal(rulesOn(next, p, "2026-12-24").policy.tolerance, 0);
  assert.throws(() => run(next, { ...c, unit: "Sai" }));
  next.periods["2026-12"] = { sent: at, locked: at, confirmed: [], rows: [], factors: [] };
  assert.throws(() => run(next, c), /khóa/);
});
test("Nhắc trước giờ vào theo đồng hồ Việt Nam, chưa có kết nối gửi tin", () => {
  const db = data(),
    c = setting(db);
  c.options.remind = true;
  c.options.channel = "chat";
  const n = run(db, c);
  assert.equal(alertsFor(n, names.employee, day + "T07:44:00+07:00").reminders.length, 0);
  assert.match(alertsFor(n, names.employee, day + "T07:45:00+07:00").reminders[0], /Mô phỏng/);
});
test("Nhập rồi hoàn tác Excel giữ đúng quy định cũ, ngày hiệu lực và phạm vi", () => {
  const db = data(),
    p = db.employees[0],
    k = db.employees.find((e) => e.org === "KHO")!;
  const c = setting(db, "KHO", "2026-12-20");
  c.policy.accuracy = 35;
  const n = run(db, c);
  const imported = run(n, {
    action: "upload",
    input: {
      rows: [{ sheet: "QUY_DINH", line: 2, values: { accuracy: "42" } }],
      version: n.rev,
      mode: "both",
    },
  });
  assert.equal(rulesOn(imported, p, day).policy.accuracy, 42);
  assert.equal(rulesOn(imported, p, "2026-12-24").policy.accuracy, 60);
  assert.equal(rulesOn(imported, k, day).policy.accuracy, 35);
  const after = run(imported, { action: "undoUpload", id: imported.batches![0].id });
  assert.equal(rulesOn(after, p, day).policy.accuracy, 60);
  assert.equal(rulesOn(after, k, day).policy.accuracy, 35);
});
test("Không tạo chu kỳ tham chiếu gián tiếp, không ghi đè cột gốc", () => {
  const base = columnsFor("detail");
  assert.throws(
    () =>
      validateLayout("detail", [
        ...base,
        { id: "X1", label: "A", formula: "X2", visible: true },
        { id: "X2", label: "B", formula: "X1", visible: true },
      ]),
    /vòng/,
  );
  assert.throws(() =>
    validateLayout(
      "detail",
      base.map((x) => (x.id === "credit" ? { ...x, formula: "9" } : x)),
    ),
  );
});

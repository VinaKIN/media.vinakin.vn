import test from "node:test";
import assert from "node:assert/strict";
import type { Book, Command, Form } from "../modules/hr/types";
import { sample } from "../modules/hr/logic/sample";
import { transition } from "../modules/hr/logic/commands";
import { names, workday, totals, rulesOn } from "../modules/hr/logic/calendar";
import { migrateBook } from "../modules/hr/logic/ledger";
import { checkOvertime, compFund } from "../modules/hr/logic/overtime-account";
import { validateOvertime } from "../modules/hr/overtime-options";
const day = "2026-12-25",
  at = day + "T23:30:00+07:00",
  employee = names.employee;
function data() {
  const db = sample(day);
  db.forms = [];
  db.punches = [];
  return db;
}
function run(db: Book, c: Command, actor = names.hr, op = "ot" + db.rev) {
  return transition(db, c, { rev: db.rev, at, op, actor });
}
function setting(db: Book, from = day, unit = "") {
  const { policy, overtime } = rulesOn(db, db.employees[0], from);
  return {
    action: "regulation" as const,
    section: "overtime" as const,
    from,
    unit,
    policy: structuredClone(policy),
    overtime: structuredClone(overtime),
  };
}
function form(start = "17:30", end = "23:00", from = day): Form {
  return {
    id: "L" + from + start,
    employee,
    kind: "LAM_THEM",
    from,
    to: from,
    half: "Cả ngày",
    reason: "Lắp đặt mẫu",
    days: 1,
    amount: 0,
    advance: 0,
    shift: "",
    start,
    end,
    project: "",
    at,
    stageAt: at,
    steps: ["manager"],
    step: 1,
    status: "Đã duyệt",
    notes: [],
  };
}
function pair(db: Book, start = "08:00", end = "23:00", d = day) {
  for (const kind of ["in", "out"] as const)
    db.punches.push({
      id: kind + d,
      employee,
      kind,
      day: d,
      time: kind === "in" ? start : end,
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
const get = (db: Book, d = day) => workday(db, db.employees[0], d, "2027-01-02");
test("17:30–23:00 = 270 + 60, để trống hệ số đêm, không đổi bản cũ", () => {
  const db = data();
  pair(db);
  db.forms = [form()];
  const before = get(db);
  assert.deepEqual(
    before.otParts.map((x) => [x.minutes, x.factor]),
    [
      [270, 150],
      [60, null],
    ],
  );
  assert.ok(before.warnings.includes("Cần xác nhận hệ số ban đêm"));
  const c = setting(db, "2026-12-26");
  c.overtime.bands[1].rates[0] = 230;
  const n = run(db, c);
  assert.equal(get(n).otParts[1].factor, null);
  pair(n, "08:00", "23:00", "2026-12-28");
  n.forms.push(form("17:30", "23:00", "2026-12-28"));
  assert.equal(get(n, "2026-12-28").otParts[1].factor, 230);
  assert.deepEqual(migrateBook(migrateBook(n, day), day), n);
  assert.throws(() => run(db, c, employee));
});
test("Khung qua đêm không được chồng lấn kể cả ở đầu ngày", () => {
  const c = setting(data());
  validateOvertime(c.overtime);
  c.overtime.bands.push({ from: "07:00", to: "09:00", rates: [150, 200, 300], benefit: "pay" });
  assert.throws(() => validateOvertime(c.overtime), /chồng/);
  c.overtime.bands[2].from = "08:00";
  validateOvertime(c.overtime);
  c.overtime.bands[2].from = "09:00";
  assert.throws(() => validateOvertime(c.overtime));
});
test("Tháng đủ 40 giờ được gửi, 41 giờ cảnh báo hoặc chặn dù gọi lệnh trực tiếp", () => {
  const db = data();
  for (const d of ["01", "02", "03", "04", "07", "08", "09", "10", "11", "14"])
    db.forms.push(form("18:00", "22:00", "2026-12-" + d));
  const f = form("18:00", "19:00");
  const n = run(db, { action: "request", form: f }, employee);
  assert.match(n.forms[0].otWarnings![0], /tháng/);
  assert.equal(n.forms[0].status, "Chờ duyệt");
  const c = setting(db);
  c.overtime.excess = "block";
  const b = run(db, c);
  assert.throws(() => run(b, { action: "request", form: f }, employee), /tháng/);
  assert.equal(b.forms.length, 10);
  b.forms[0].end = "21:00";
  assert.equal(run(b, { action: "request", form: f }, employee).forms[0].status, "Chờ duyệt");
  c.overtime.limits.month = null;
  assert.equal(checkOvertime(run(db, c), db.employees[0], f, day).warnings.length, 0);
});
test("Mỗi loại giờ có căn cứ riêng, giữa ca khác giờ làm chính", () => {
  const db = data();
  pair(db, "07:00", "19:00");
  const c = setting(db);
  c.overtime.basis.before = "actual";
  c.overtime.basis.after = "none";
  const n = run(db, c);
  assert.equal(get(n).ot[0], 60);
  const m = run(n, { action: "request", form: form("12:00", "13:00") }, employee);
  assert.equal(get(m).ot[0], 60);
  assert.throws(() => run(m, { action: "approve", id: m.forms[0].id, note: "" }, employee));
  const a = run(m, { action: "approve", id: m.forms[0].id, note: "" }, names.manager);
  assert.equal(get(a).ot[0], 120);
  assert.throws(
    () => run(a, { action: "request", form: form("11:30", "12:00") }, employee),
    /trùng giờ làm chính/,
  );
  assert.throws(() => run(a, { action: "request", form: form("12:15", "12:45") }, employee), /Trùng giờ/);
  assert.equal(
    run(a, { action: "request", form: form("13:00", "13:15") }, employee).forms[0].status,
    "Chờ duyệt",
  );
});
test("Tối thiểu trước làm tròn, không làm tròn hai lần khi qua khung 22 giờ", () => {
  const db = data();
  pair(db);
  db.forms = [form("21:44", "22:13")];
  const c = setting(db);
  c.overtime.minimum = 30;
  c.overtime.rounding = "nearest";
  assert.equal(get(run(db, c)).ot[0], 0);
  c.overtime.minimum = 15;
  assert.deepEqual(
    get(run(db, c)).otParts.map((x) => x.minutes),
    [16, 14],
  );
  c.overtime.rounding = "floor";
  assert.equal(get(run(db, c)).ot[0], 15);
  c.overtime.step = 30;
  assert.equal(get(run(db, c)).ot[0], 0);
});
test("Chủ nhật giới hạn giờ, trừ nghỉ trưa, một suất ăn và không ảnh hưởng ngày khác", () => {
  const db = data(),
    sun = "2026-12-27";
  pair(db, "07:00", "18:00", sun);
  db.forms = [form("07:00", "18:00", sun)];
  const c = setting(db);
  c.overtime.restWindow = { from: "08:00", to: "17:30" };
  c.overtime.deductBreak = true;
  c.overtime.restMeal = true;
  const n = run(db, c),
    r = get(n, sun);
  assert.deepEqual(r.ot, [0, 480, 0]);
  assert.equal(r.otMeals, 1);
  assert.equal(r.meals, 1);
  const row = totals(n, "2026-12", sun)[0];
  assert.equal(row.otMeals, 1);
  assert.equal(
    row.overtimeRows?.reduce((s, x) => s + x.minutes, 0),
    480,
  );
  assert.equal(get(db, sun).ot[1], 660);
});
test("Quỹ nghỉ bù chỉ cộng một lần khi có đơn và mốc hợp lệ, không tự duyệt", () => {
  const db = data();
  const f = form("18:00", "19:00");
  f.otChoice = "comp";
  assert.throws(() => run(db, { action: "request", form: f }, employee));
  const c = setting(db);
  c.overtime.choose = true;
  c.overtime.basis.after = "approved";
  const b = run(db, c),
    n = run(b, { action: "request", form: f }, employee);
  const a = run(n, { action: "approve", id: f.id, note: "" }, names.manager);
  const balance = (b: Book) => compFund(b, b.employees[0], day).earned;
  assert.equal(balance(a), 0);
  pair(a, "08:00", "19:00");
  a.punches[1].issues = ["GPS yếu"];
  assert.equal(balance(a), 0);
  const command = { action: "review" as const, id: a.punches[1].id, accept: true, why: "Đã đối chiếu" };
  const result = run(a, command, names.manager);
  assert.equal(balance(result), 60);
  assert.equal(balance(migrateBook(result, day)), 60);
  assert.equal(result.employees[0].balance, db.employees[0].balance);
  assert.equal(get(result).otParts[0].benefit, "comp");
});
test("Đơn chờ giữ giờ, từ chối giải phóng, không đếm kép với giờ đã ghi", () => {
  const db = data();
  pair(db, "08:00", "19:00");
  db.forms = [form("18:00", "19:00")];
  const f = form("19:00", "20:00");
  const calc = () =>
    checkOvertime(db, db.employees[0], f, day).checks.find((x) => x.key === "month")!.minutes;
  assert.equal(calc(), 120);
  db.forms[0].status = "Chờ duyệt";
  assert.equal(calc(), 120);
  db.forms[0].status = "Từ chối";
  assert.equal(calc(), 60);
});
test("Hạn mức ngày, tuần, tháng, năm và kỳ giáp năm theo ngày hiệu lực", () => {
  const db = data();
  const c = setting(db);
  c.overtime.limits = { weekday: 60, rest: 120, week: 180, month: 2400, year: 12000 };
  const n = run(db, c);
  n.policy.holidays = ["2027-01-01"];
  const holiday = run(n, {
    action: "regulation",
    section: "leave",
    unit: "",
    from: "2027-01-01",
    policy: { ...n.policy, holidays: ["2027-01-01"] },
  });
  const f = form("22:00", "03:00", "2026-12-31");
  const x = checkOvertime(holiday, db.employees[0], f, day);
  assert.deepEqual(
    x.checks.filter((c) => c.key === "year").map((c) => c.minutes),
    [120, 180],
  );
  assert.equal(x.checks.find((c) => c.key === "week")!.minutes, 300);
  assert.equal(x.warnings.length, 3);
  c.overtime.split = false;
  const y = checkOvertime(run(holiday, c), db.employees[0], f, day);
  assert.deepEqual(
    y.checks.filter((c) => c.key === "year").map((c) => c.minutes),
    [300],
  );
});
test("Phiên bản riêng của kho không đổi Văn phòng, bảng chốt không tính lại hệ số", () => {
  const db = data(),
    p = db.employees[0],
    k = db.employees.find((x) => x.org === "KHO")!;
  pair(db);
  db.forms = [form()];
  const c = setting(db, day, "KHO");
  c.overtime.bands[0].rates[0] = 180;
  const n = run(db, c);
  assert.equal(rulesOn(n, k, day).overtime.bands[0].rates[0], 180);
  assert.equal(rulesOn(n, p, day).overtime.bands[0].rates[0], 150);
  const days: NonNullable<Book["periods"][string]["days"]> = {};
  const rows = totals(n, "2026-12", day, {}, days);
  n.periods["2026-12"] = { rows, days, locked: at, sent: at, confirmed: [], factors: [150, 200, 300] };
  assert.throws(() => run(n, c), /khóa/);
  const next = setting(n, "2026-11-01");
  next.overtime.bands[0].rates[0] = 250;
  const updated = run(n, next);
  assert.equal(get(updated).otParts[0].factor, 150);
  assert.deepEqual(totals(updated, "2026-12", day), rows);
});
test("Đổi hệ số tại nửa đêm, hạn mức đúng từng ngày, không gán hệ số khi bỏ khung đêm", () => {
  const db = data();
  const d = "2026-12-26";
  db.forms = [{ ...form("22:00", "03:00", d), to: "2026-12-27" }];
  pair(db, "22:00", "03:00", d);
  const c = setting(db, "2026-12-27");
  c.overtime.bands[1].rates[1] = 270;
  const n = run(db, c);
  assert.deepEqual(
    get(n, d).otParts.map((x) => [x.day, x.factor, x.minutes]),
    [
      [d, null, 120],
      ["2026-12-27", 270, 180],
    ],
  );
  c.overtime.bands.pop();
  assert.equal(get(run(n, c), d).otParts[1].factor, null);
  c.overtime.bands[0].rates[1] = 199;
  assert.throws(() => run(n, c), /tối thiểu 200/);
});
test("Chế độ theo đơn, cờ cho chọn, mốc chờ và các đơn vị độc lập", () => {
  const db = data();
  db.forms = [form("18:00", "19:00")];
  const c = setting(db);
  c.overtime.basis.after = "approved";
  assert.equal(get(db).ot[0], 0);
  const n = run(db, c);
  assert.equal(get(n).ot[0], 60);
  const disabled = setting(n);
  disabled.overtime.basis.after = "none";
  assert.equal(get(run(n, disabled)).ot[0], 0);
  c.overtime.bands[0].benefit = "comp";
  const b = run(db, c);
  assert.equal(get(b).ot[0], 0);
  pair(b, "08:00", "18:30");
  b.punches[1].issues = ["Thiếu ảnh trực tiếp"];
  assert.equal(compFund(b, b.employees[0], day).earned, 0);
  const reviewed = run(
    b,
    { action: "review", id: b.punches[1].id, why: "Đã xác minh", accept: true },
    names.manager,
  );
  assert.equal(compFund(reviewed, b.employees[0], day).earned, 30);
});

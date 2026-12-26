import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Book, Command, Form, Punch } from "../modules/hr/types";
import { leaveBalance, migrateBook } from "../modules/hr/logic/ledger";
import { sample } from "../modules/hr/logic/sample";
import { transition } from "../modules/hr/logic/commands";
import {
  attendance,
  available,
  names,
  punchDay,
  totals,
  visible,
  workday,
} from "../modules/hr/logic/calendar";
import { Context, type Model } from "../modules/hr/ui";
import { Home } from "../modules/hr/Dashboard";
import { AttendanceInsights } from "../modules/hr/AttendanceInsights";
import { filterDay } from "../modules/hr/TimesheetSummaryTable";

const date = "2026-12-25";
const at = date + "T10:00:00+07:00";
const employee = names.employee;
function act(db: Book, cmd: Command, actor = employee, time = at) {
  return transition(db, cmd, { actor, at: time, op: "engine-" + db.rev, rev: db.rev });
}
function data() {
  const db = sample(date);
  db.punches = [];
  db.forms = [];
  return db;
}
function punch(kind: Punch["kind"], time: string, day = date): Punch {
  return {
    id: day + kind,
    day,
    employee,
    time,
    kind,
    site: "VP",
    project: "",
    method: "GPS",
    photo: true,
    distance: 10,
    accuracy: 10,
    offline: false,
    issues: [],
    created: at,
  };
}
function pair(db: Book, start: string, end: string, day = date) {
  db.punches.push(punch("in", start, day), punch("out", end, day));
}
function form(kind: Form["kind"], start = "", end = "", day = date): Form {
  return {
    id: "TEST-" + kind,
    employee,
    kind,
    from: day,
    to: day,
    half: "Cả ngày",
    reason: "Mẫu kiểm tra",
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
const dayOf = (db: Book, day = date) => workday(db, db.employees[0], day, date);

test("Q70 · Tỷ lệ trong Tổng quan, Báo cáo và bộ lọc khớp khi chờ, từ chối, duyệt", () => {
  const original = sample(date);
  const v = original.punches.find((x) => x.day === date && x.kind === "in" && x.issues.length)!;
  function verify(db: Book, expected: number, percent: number, waiting: number) {
    const selected = visible(db, names.hr);
    const rows = selected.map((p) => workday(db, p, date, date));
    const model = {
      db,
      rows,
      selected,
      me: selected.find((p) => p.id === names.hr),
      from: date,
      to: date,
      forms: db.forms,
      today: date,
      filter: {},
      role: "hr",
      hr: true,
      leader: true,
      label: (id: string) => id,
    } as unknown as Model;
    const render = (component: typeof Home) =>
      renderToStaticMarkup(createElement(Context.Provider, { value: model }, createElement(component)))
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ");
    assert.ok(render(Home).includes(expected + "/11 đã vào · " + percent + "%"));
    assert.ok(render(AttendanceInsights).includes(percent + "% " + expected + "/11 lượt"));
    assert.equal(rows.filter((r) => filterDay(r, "Có mốc vào")).length, expected);
    assert.equal(attendance(rows).waiting.length, waiting);
  }
  verify(original, 6, 55, 1);
  for (const accept of [false, true]) {
    const db = act(original, { action: "review", id: v.id, accept, why: "Đã kiểm tra" }, names.manager);
    verify(db, accept ? 7 : 6, accept ? 64 : 55, 0);
    assert.deepEqual(db.punches, original.punches);
  }
});

test("Q70 · Ca chuẩn, đơn đi trễ, thiếu mốc và thứ Bảy", () => {
  const db = data();
  pair(db, "08:13", "17:30");
  const d = dayOf(db);
  assert.equal(d.expected, 480);
  assert.equal(d.minutes, 467);
  assert.equal(d.late, 13);
  assert.equal(d.credit, 0.9729);
  db.forms.push(form("DI_TRE", "08:00", "08:15"));
  assert.equal(dayOf(db).late, 0);
  assert.equal(dayOf(db).rawLate, 13);
  const sat = "2026-12-26";
  pair(db, "08:00", "12:00", sat);
  assert.equal(dayOf(db, sat).credit, 0.5);
  const past = "2026-12-24";
  db.punches.push(punch("in", "08:00", past));
  assert.equal(dayOf(db, past).credit, 0);
  assert.equal(dayOf(db, past).status, "Thiếu mốc");
});

test("Q70 · Phần giao OT, tách ngày và không tự tính mốc đang chờ", () => {
  const db = data();
  pair(db, "08:00", "20:15");
  db.forms.push(form("LAM_THEM", "18:00", "21:00"));
  assert.deepEqual(dayOf(db).ot, [135, 0, 0]);
  db.punches[1].issues = ["GPS yếu"];
  assert.equal(dayOf(db).credit, 0);
  assert.deepEqual(dayOf(db).ot, [0, 0, 0]);
  const accepted = act(
    db,
    { action: "review", id: db.punches[1].id, accept: true, why: "Đối chiếu" },
    names.manager,
  );
  assert.equal(dayOf(accepted).credit, 1);
  const night = data();
  const sat = "2026-12-26";
  pair(night, "22:00", "03:00", sat);
  night.forms.push({ ...form("LAM_THEM", "22:00", "03:00", sat), to: "2026-12-27" });
  assert.deepEqual(dayOf(night, sat).ot, [120, 180, 0]);
});

test("Q70 · Ưu tiên nguồn ca, ngày hiệu lực, ngày lễ và thời hạn làm việc", () => {
  const db = data(),
    p = db.employees[0];
  const key = p.id + "/" + date;
  assert.equal(dayOf(db).source, "default");
  db.rosters = [
    {
      id: "R",
      name: "Ca kho",
      from: date,
      to: date,
      shift: "CA_KHO",
      employees: [],
      units: [p.org],
      weekdays: [5],
    },
  ];
  assert.equal(dayOf(db).shift.id, "CA_KHO");
  db.forms.push({ ...form("DANG_KY"), shift: "CA_CT" });
  assert.equal(dayOf(db).source, "registration");
  db.assign[key] = "HC";
  assert.equal(dayOf(db).source, "manual");
  db.forms.push({ ...form("DOI_CA"), shift: "CA_KHO" });
  assert.equal(dayOf(db).source, "exchange");
  db.policyVersions = [{ version: 7, from: date, policy: { ...db.policy, holidays: [date] } }];
  assert.equal(dayOf(db, "2026-12-24").policyVersion, 1);
  assert.equal(dayOf(db).policyVersion, 7);
  assert.equal(dayOf(db).dayType, "holiday");
  assert.equal(dayOf(db).scheduled, 0);
  db.policyVersions = [];
  p.joined = "2026-12-26";
  assert.equal(dayOf(db).scheduled, 0);
  p.joined = "2026-12-01";
  p.left = date;
  assert.equal(dayOf(db).scheduled, 0);
  assert.equal(dayOf(db, "2026-12-24").scheduled, 1);
});

test("Q73 · Cảnh báo trùng đơn và mốc, giữ chỗ, chuyển bút toán đúng một lần", () => {
  const db = data();
  pair(db, "08:00", "17:30");
  const pending = act(db, { action: "request", form: form("NGHI_PHEP") });
  assert.equal(dayOf(pending).credit, 1);
  assert.deepEqual(dayOf(pending).warnings, ["Có đơn nghỉ và có mốc chấm"]);
  assert.equal(available(pending, db.employees[0]), 11);
  assert.equal(leaveBalance(pending, employee, 2026).held, 1);
  const id = pending.forms[0].id;
  const step = { action: "approve", id, note: "Đồng ý" } as const;
  assert.throws(() => act(pending, step));
  const done = act(pending, step, names.manager);
  const result = dayOf(done);
  assert.equal(result.credit, 1);
  assert.equal(result.worked, 0);
  assert.equal(result.paidByKind.NGHI_PHEP, 1);
  assert.deepEqual(result.warnings, ["Có đơn nghỉ và có mốc chấm"]);
  assert.deepEqual(leaveBalance(done, employee, 2026), { opening: 12, used: 1, held: 0, remaining: 11 });
  assert.equal(leaveBalance(done, employee, 2027).remaining, 0);
  assert.throws(() => act(done, step, names.manager));
  assert.equal(attendance([result]).percent, null);
  assert.equal(available(act(pending, { action: "withdraw", id, note: "" }), db.employees[0]), 12);
  assert.deepEqual(done.punches, db.punches);
});

test("Q70 · 25 công theo lịch, hai cách cộng tháng, không làm tròn sớm và giới hạn theo đơn vị", () => {
  const db = data();
  pair(db, "08:00", "15:30", "2026-12-01");
  pair(db, "08:13", "17:30", "2026-12-02");
  pair(db, "08:13", "17:30", "2026-12-03");
  db.forms.push(form("NGHI_KHONG_LUONG", "", "", "2026-12-04"));
  const sum = () => totals(db, "2026-12", "2027-01-01", { employees: [employee] })[0];
  const s = sum();
  assert.equal(s.standard, 25);
  assert.equal(s.unpaid, 1);
  assert.equal(s.absent, 21);
  assert.equal(s.credit, 2.6958);
  assert.ok(Math.abs(s.actual! - (360 + 467 + 467) / 480) < 1e-10);
  assert.equal(dayOf(db, "2026-12-01").credit, 0.75);
  db.calculation = { standard: "manual", method: "fixed", partialShift: "half" };
  assert.equal(dayOf(db, "2026-12-01").credit, 0.5);
  assert.equal(sum().standard, 26);
  assert.equal(sum().credit, 2.5);
  db.employees[0].joined = "2026-12-02";
  assert.equal(sum().method, "actual");
  assert.equal(sum().credit, 1);
  db.employees[0].joined = "2026-11-01";
  db.employees[0].left = "2026-12-05";
  assert.equal(sum().method, "actual");
  assert.equal(sum().credit, 1.5);
  assert.equal(totals(db, "2026-12", date, { unit: "CT", employees: [employee] }).length, 0);
});

test("Q71 · Cập nhật công theo đơn giữ mốc gốc, ghi giờ trước và sau", () => {
  const db = data();
  pair(db, "08:30", "17:00");
  const f = form("CAP_NHAT_CONG", "08:00", "17:30");
  const pending = act(db, { action: "request", form: f });
  assert.equal(dayOf(pending).minutes, 420);
  const result = act(pending, { action: "approve", id: f.id, note: "" }, names.manager);
  assert.equal(dayOf(result).minutes, 480);
  assert.deepEqual(result.punches, db.punches);
  assert.deepEqual(result.adjustments, [
    {
      request: f.id,
      employee,
      day: date,
      oldIn: "08:30",
      oldOut: "17:00",
      start: "08:00",
      end: "17:30",
      at,
    },
  ]);
  assert.equal(result.forms[0].decisions?.[0].by, names.manager);
});

test("Q70 · Ca qua đêm và làm thêm qua giao năm không cộng hai lần", () => {
  const db = data();
  const dec = "2026-12-31";
  db.shifts.push({
    ...db.shifts[0],
    id: "DEM",
    start: "22:00",
    end: "06:00",
    lunch: "02:00",
    resume: "02:30",
    sat: "06:00",
  });
  db.assign[employee + "/" + date] = "DEM";
  pair(db, "22:00", "06:00");
  assert.equal(dayOf(db).minutes, 450);
  assert.equal(dayOf(db).credit, 1);
  const next = "2027-01-01";
  db.policy.holidays.push(next);
  const request = form("LAM_THEM", "22:00", "03:00", dec);
  const pending = act(db, { action: "request", form: request });
  const approved = act(pending, { action: "approve", id: request.id, note: "" }, names.manager);
  const start = act(
    approved,
    { action: "punch", punch: punch("in", "08:00", dec) },
    employee,
    dec + "T08:00:00+07:00",
  );
  const final = act(
    start,
    { action: "punch", punch: punch("out", "03:00", dec) },
    employee,
    next + "T03:01:00+07:00",
  );
  assert.deepEqual(dayOf(final, dec).otNight, [120, 0, 180]);
  assert.deepEqual(totals(final, "2026-12", next)[0].ot, [120, 0, 0]);
  assert.deepEqual(totals(final, "2027-01", next)[0].ot, [0, 0, 180]);
  final.calculation = { splitOvernight: false };
  assert.deepEqual(dayOf(final, dec).ot, [300, 0, 0]);
});

test("Q77 · Chuyển phiên bản hai lần không mất dữ liệu và kỳ đã khóa giữ cả chi tiết", () => {
  const month = "2026-11";
  const old = sample(date);
  delete old.version;
  delete old.leaveYear;
  delete old.ledger;
  delete old.calculation;
  delete old.adjustments;
  const before = structuredClone(old);
  const current = migrateBook(old, date);
  assert.deepEqual(before, old);
  assert.equal(current.version, 2);
  assert.deepEqual(current.punches, old.punches);
  assert.deepEqual(current.forms, old.forms);
  assert.deepEqual(migrateBook(current, date), current);
  for (const p of old.employees) assert.equal(available(old, p), available(current, p));
  let db = act(current, { action: "send", month }, names.hr);
  for (const p of db.employees) db = act(db, { action: "confirm", month }, p.id);
  db = act(db, { action: "lock", month }, names.hr);
  const snapshot = structuredClone(db.periods[month]);
  const past = "2026-11-02";
  assert.equal(snapshot.status, "locked");
  const prior = dayOf(db, past);
  assert.equal(prior.credit, 1);
  assert.throws(() => act(db, { action: "punch", punch: punch("in", "09:00", past) }));
  assert.throws(() => act(db, { action: "request", form: form("NGHI_PHEP", "", "", past) }));
  db.forms.push({ ...form("NGHI_PHEP", "", "", past), status: "Chờ duyệt", step: 0 });
  assert.throws(() => act(db, { action: "approve", id: "TEST-NGHI_PHEP", note: "" }, names.manager));
  db.policy.holidays = [past];
  db.calculation = { method: "fixed", standard: "manual" };
  assert.equal(dayOf(db, past).credit, prior.credit);
  assert.deepEqual(totals(db, month, date), snapshot.rows);
  assert.deepEqual(db.periods[month], snapshot);
  assert.deepEqual(migrateBook(db, date).periods[month], snapshot);
});

test("Q70 · Chế độ dung sai, hưởng công theo loại, trợ cấp và công tác không cộng trùng", () => {
  const db = data();
  pair(db, "08:13", "17:30");
  db.shifts[0].meals = [{ from: 0.75, to: 1, value: 1 }];
  db.shifts[0].dispatch = [{ from: 0.5, to: 1, value: 0.5 }];
  db.calculation = { lateGrace: 10, graceMode: "excess" };
  assert.equal(dayOf(db).late, 3);
  assert.equal(dayOf(db).meals, 1);
  assert.equal(dayOf(db).dispatch, 0.5);
  db.calculation.graceMode = "all";
  assert.equal(dayOf(db).late, 13);
  db.forms.push(form("CONG_TAC"));
  assert.equal(dayOf(db).meals, 0);
  assert.equal(dayOf(db).trip, 467 / 480);
  assert.equal(dayOf(db).credit, 0.9729);
  db.forms = [form("TU_XA")];
  assert.equal(dayOf(db).remote, 467 / 480);
  db.forms = [form("OM")];
  db.leaveTypes = [{ kind: "OM", name: "Nghỉ mẫu", paid: 0.5, version: 2, from: date }];
  assert.equal(dayOf(db).paid, 0.5);
  assert.equal(dayOf(db).unpaid, 0.5);
  assert.equal(dayOf(db).credit, 0.5);
});

test("Q70 · Lấy ngày bắt đầu ca cho mốc Ra sau 0 giờ, trả về hôm nay khi đã chấm", () => {
  const db = data();
  db.shifts[0] = {
    ...db.shifts[0],
    start: "22:00",
    end: "06:00",
    lunch: "02:00",
    resume: "02:30",
    sat: "06:00",
  };
  db.punches.push(punch("in", "22:00"));
  const tomorrow = "2026-12-26";
  assert.equal(punchDay(db, db.employees[0], tomorrow, "06:00", []), date);
  assert.equal(punchDay(db, db.employees[0], tomorrow, "06:00", [punch("out", "06:00")]), tomorrow);
  const next = act(
    db,
    { action: "punch", punch: punch("out", "06:00") },
    employee,
    tomorrow + "T06:00:00+07:00",
  );
  assert.equal(dayOf(next).credit, 1);
  assert.equal(punchDay(next, next.employees[0], tomorrow, "06:00", []), tomorrow);
});

test("Q73 · Phép giao năm giữ riêng từng năm, rút và nộp lại không nhân đôi", () => {
  const db = data();
  const next = "2027-01-01";
  const f = { ...form("NGHI_PHEP", "", "", "2026-12-31"), to: next };
  assert.throws(() => act(db, { action: "request", form: f }), /2027/);
  db.ledger!.push({ employee, kind: "NGHI_PHEP", year: 2027, delta: 2, reason: "opening", at });
  const first = act(db, { action: "request", form: f });
  assert.equal(available(first, db.employees[0], 2026), 11);
  assert.equal(available(first, db.employees[0], 2027), 1);
  const back = act(first, { action: "return", id: f.id, note: "Bổ sung" }, names.manager);
  assert.equal(available(back, db.employees[0], 2027), 2);
  const again = act(back, { action: "request", form: f });
  const approved = act(again, { action: "approve", id: f.id, note: "" }, names.manager);
  assert.deepEqual(leaveBalance(approved, employee, 2026), { opening: 12, held: 0, used: 1, remaining: 11 });
  assert.deepEqual(leaveBalance(approved, employee, 2027), { opening: 2, held: 0, used: 1, remaining: 1 });
});

test("Q77 · Dữ liệu cũ có kỳ khóa, không ghi đè khi gặp phiên bản lạ", () => {
  const db = sample(date);
  db.periods["2026-11"] = {
    locked: at,
    sent: at,
    confirmed: [employee],
    rows: totals(db, "2026-11", date),
    factors: [150, 200, 300],
  };
  const old = { ...db, version: 1, ledger: undefined, leaveYear: undefined };
  const migrated = migrateBook(old, date);
  assert.deepEqual(migrated.periods, db.periods);
  assert.deepEqual(migrateBook(migrated, "2027-01-01"), migrated);
  assert.throws(() => migrateBook({ ...old, version: 3 }, date));
  assert.throws(() => migrateBook({ ...old, version: 2 }, date));
});

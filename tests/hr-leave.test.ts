import test from "node:test";
import assert from "node:assert/strict";
import type { Book, Command, Form } from "../modules/hr/types";
import { sample } from "../modules/hr/logic/sample";
import { transition } from "../modules/hr/logic/commands";
import { names, workday, rulesOn, summary } from "../modules/hr/logic/calendar";
import { migrateBook } from "../modules/hr/logic/ledger";
import { compFund } from "../modules/hr/logic/overtime-account";
import { annualAccount } from "../modules/hr/logic/ledger";
import { holidayWarning, todayOff } from "../modules/hr/logic/leave";
import { scheduleOn, scheduledDuration } from "../modules/hr/logic/schedule";
import { holidayHeaders, readHolidays, copyHolidays } from "../modules/hr/logic/holiday-import";
import { initialLeave, holidayFrame, defaultWeek } from "../modules/hr/leave-options";
const day = "2026-12-25",
  at = day + "T23:30:00+07:00",
  employee = names.employee;
function data() {
  const db = sample(day);
  db.forms = [];
  db.punches = [];
  return db;
}
function run(db: Book, c: Command, actor = names.hr, op = "leave" + db.rev) {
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
function config(db: Book, from = day, unit = "") {
  const r = rulesOn(db, db.employees[0], from);
  return {
    action: "regulation" as const,
    section: "leave" as const,
    unit,
    from,
    policy: structuredClone(r.policy),
    leave: structuredClone(r.leave ?? initialLeave(r.policy.holidays)),
  };
}
function ask(db: Book, kind: Form["kind"], from = day, to = from, half: Form["half"] = "Cả ngày") {
  return run(
    db,
    { action: "request", form: { ...form("", "", from), id: "ask", kind, from, to, half } },
    employee,
  );
}
function sign(
  db: Book,
  action: "approve" | "reject" | "withdraw" | "return" = "approve",
  actor = names.manager,
) {
  return run(db, { action, id: "ask", note: "Đối chiếu" }, actor);
}
test("Số dư cũ giữ nguyên. Không cộng trước hiệu lực hoặc nhân đôi khi mở lại", () => {
  const db = data(),
    p = db.employees[0],
    c = config(db);
  assert.equal(annualAccount(db, p, day).remaining, 12);
  Object.assign(c.leave, { enabled: true, creditDay: 25 });
  const next = run(db, c);
  assert.equal(annualAccount(next, p, "2026-12-24").earned, 0);
  assert.equal(annualAccount(migrateBook(next, day), p, day).remaining, 13);
  const wait = ask(next, "NGHI_PHEP");
  assert.equal(annualAccount(wait, p, day).held, 1);
  assert.equal(annualAccount(sign(wait), p, day).used, 1);
  assert.equal(annualAccount(sign(wait, "withdraw", employee), p, day).remaining, 13);
  assert.throws(() => run(db, c, names.director));
});
test("Giới hạn kết hôn và đơn BHXH thiếu thiết lập", () => {
  const db = data();
  assert.throws(() => ask(db, "KET_HON", "2026-12-14", "2026-12-17"), /tối đa 3/);
  const pending = ask(db, "BHXH"),
    done = sign(pending);
  assert.equal(get(pending).leave, 0);
  assert.equal(get(done).pending, true);
  assert.equal(get(done).paid, 0);
  assert.match(get(done).warnings.join(" "), /Nhân sự/);
  const c = config(done);
  Object.assign(
    c.leave.types.find((t) => t.code === "BHXH")!,
    { pay: 50, max: 5, proof: "no" },
  );
  assert.equal(get(run(done, c)).paid, 0.5);
});
test("Khung lễ chỉ đổi ngày công và OT sau xác nhận, kỳ mở giữ phép đã duyệt", () => {
  const db = data(),
    c = config(db);
  db.forms.push(form());
  pair(db);
  const rows = holidayFrame(2026);
  assert.equal(rows.length, 7);
  const h = { ...rows[0], from: day, to: day };
  c.leave.holidays = [h];
  assert.ok(holidayWarning(run(db, c), db.employees, day));
  assert.equal(get(run(db, c)).dayType, "weekday");
  h.confirmed = true;
  const next = run(db, c);
  assert.equal(get(next).dayType, "holiday");
  assert.ok(get(next).ot[2] > 0);
  const old = sign(ask(data(), "NGHI_PHEP"));
  const changed = run(old, c);
  assert.equal(annualAccount(changed, old.employees[0], day).used, 1);
  assert.match(get(changed).warnings.join(" "), /trùng lịch/);
});
test("Quỹ bù theo ca, giữ phút sắp hết hạn trước, rút hoặc trả đơn thì hoàn, đủ cấp mới trừ", () => {
  const db = data(),
    ot = setting(db, "2026-12-01");
  ot.overtime.choose = true;
  const setup = run(db, ot),
    c = config(setup, "2026-12-01");
  Object.assign(c.leave, { expireComp: true, compDays: 10 });
  const book = run(setup, c),
    p = book.employees[0];
  for (const d of [day, "2026-12-24"]) {
    pair(book, "08:00", "21:30", d);
    book.forms.push({ ...form("17:30", "21:30", d), otChoice: "comp" });
  }
  const check = (b: Book) => compFund(b, p, day);
  assert.equal(check(book).earned, 480);
  const sat = "2026-12-26";
  const waiting = ask(book, "BU", sat);
  assert.equal(waiting.forms[0].compUse![0].key.includes("2026-12-24"), true);
  assert.equal(check(waiting).held, 240);
  assert.equal(check(waiting).remaining, 240);
  for (const a of ["withdraw", "return", "reject"] as const)
    assert.equal(check(sign(waiting, a, a === "withdraw" ? employee : names.manager)).remaining, 480);
  const done = sign(waiting);
  assert.equal(check(done).held, 0);
  assert.equal(check(done).used, 240);
  assert.equal(check(done).remaining, 240);
  assert.equal(annualAccount(done, p, day).remaining, 12);
  assert.throws(() => ask(book, "BU", "2027-01-05"), /không đủ/);
  assert.equal(compFund(done, p, "2027-01-05").expired, 240);
  assert.equal(compFund(done, p, "2027-01-05").remaining, 0);
  assert.throws(() => ask(data(), "BU", sat), /không đủ/);
});
test("Tuần A nghỉ sáng, tuần B nghỉ cả ngày, theo chức danh và đơn vị, bù sau lễ trùng nghỉ tuần", () => {
  const db = data(),
    p = db.employees[0],
    c = config(db, day, "VP");
  const w = defaultWeek(day);
  w.title = p.title;
  w.alternate = true;
  w.first[5] = "am";
  w.second[5] = "off";
  c.leave.weeks.push(w);
  c.leave.holidays.push({
    ...holidayFrame(2026)[0],
    from: "2026-12-27",
    to: "2026-12-27",
    substitute: "2026-12-28",
    confirmed: true,
  });
  const b = run(db, c);
  assert.equal(scheduledDuration(b, p, day, day, "Sáng"), 0);
  assert.equal(scheduledDuration(b, p, day, day, "Chiều"), 0.5);
  assert.equal(scheduleOn(b, p, day).shift.start, "13:30");
  assert.equal(scheduleOn(b, p, "2027-01-01").scheduled, 0);
  assert.equal(scheduleOn(b, db.employees[1], day).scheduled, 1);
  assert.equal(scheduleOn(b, p, "2026-12-28").dayType, "holiday");
  assert.equal(scheduleOn(b, db.employees[6], "2026-12-28").dayType, "weekday");
});
test("Chỉ chia sẻ tên và ngày sau duyệt, mặc định tắt", () => {
  const db = data(),
    viewer = db.employees[1],
    pending = ask(db, "NGHI_PHEP");
  assert.deepEqual(todayOff(sign(pending), viewer, day), []);
  const c = config(db);
  c.leave.showToday = true;
  const open = run(pending, c);
  assert.deepEqual(todayOff(open, viewer, day), []);
  assert.deepEqual(todayOff(sign(open), viewer, day), [{ name: db.employees[0].name, day }]);
});
test("Công hưởng lương, mốc chính thức, thâm niên và thời hạn", () => {
  const db = data(),
    p = db.employees[0],
    c = config(db);
  p.joined = "2021-01-01";
  Object.assign(c.leave, {
    enabled: true,
    trigger: "paid",
    threshold: 1,
    officialOnly: true,
    seniority: true,
    years: 5,
    extra: 6,
    expire: true,
    expireDays: 2,
  });
  const b = run(db, c);
  assert.equal(annualAccount(b, p, day).earned, 0);
  pair(b, "08:00", "17:30");
  assert.equal(annualAccount(b, p, day).earned, 1.5);
  assert.throws(() => ask(b, "NGHI_PHEP"), /chính thức/);
  assert.equal(annualAccount(b, p, "2026-12-28").expired, 1.5);
  c.leave.years = null;
  assert.throws(() => run(db, c), /nhập đủ/);
});
test("Ứng có giới hạn, dự tính theo tháng đơn, chuyển năm rồi hết hạn", () => {
  const db = data(),
    p = db.employees[0],
    c = config(db);
  const future = "2027-01-04";
  Object.assign(c.leave, { enabled: true, creditDay: 1 });
  assert.throws(() => ask(run(db, c), "NGHI_PHEP", future), /không đủ/);
  c.leave.advance = true;
  c.leave.advanceDays = 1;
  assert.equal(ask(run(db, c), "NGHI_PHEP", future).forms[0].days, 1);
  assert.throws(() => ask(run(db, c), "NGHI_PHEP", future, "2027-01-05"), /không đủ/);
  Object.assign(c.leave, {
    advance: false,
    forecast: true,
    split: "first",
    carry: true,
    carryMax: 3,
    carryDays: 7,
  });
  c.policy.annual = 14;
  const b = run(db, c);
  assert.equal(annualAccount(b, p, future).earned, 3);
  assert.equal(annualAccount(b, p, future).carried, 3);
  assert.equal(annualAccount(b, p, "2027-01-08").remaining, 3);
  assert.equal(annualAccount(ask(b, "NGHI_PHEP", future), p, "2027-01-08").remaining, 3);
});
test("Nhập Excel và sao chép lễ phải xác nhận lại, kiểm tra ngày sai và trùng", () => {
  const rows = [holidayHeaders, ["Lễ mẫu", "25/12/2026", "25/12/2026", "", "", "Mẫu"]];
  const list = readHolidays(rows, 2026, [], []);
  assert.equal(list[0].confirmed, false);
  assert.equal(list[0].from, day);
  assert.throws(() => readHolidays(rows, 2026, list, []), /Trùng/);
  assert.throws(() => readHolidays([holidayHeaders, ["Sai", "31/02/2026", day]], 2026, [], []), /Dòng 2/);
  list[0].confirmed = true;
  const copied = copyHolidays(list, 2027);
  assert.equal(copied[0].from, "2027-12-25");
  assert.equal(copied[0].confirmed, false);
});
test("Không dùng phép tháng hết hạn trước ngày nghỉ dù hôm nay còn số dư", () => {
  const db = data(),
    p = db.employees[0],
    c = config(db);
  db.ledger = db.ledger!.filter((e) => e.employee !== p.id);
  p.balance = 0;
  Object.assign(c.leave, { enabled: true, creditDay: 25, expire: true, expireDays: 2 });
  const b = run(db, c);
  assert.equal(annualAccount(b, p, day).remaining, 1);
  assert.throws(() => ask(b, "NGHI_PHEP", "2026-12-28"), /không đủ/);
  assert.equal(ask(b, "NGHI_PHEP", "2026-12-26").forms[0].days, 0.5);
});
test("Mức theo năm tính cả đơn chờ, chứng từ và trừ quỹ riêng theo loại", () => {
  const b = data(),
    c = config(b),
    t = c.leave.types.find((x) => x.code === "RIENG")!;
  Object.assign(t, { deduct: true, min: 1, yearMax: 1, pay: 75, proof: "yes" });
  const db = run(b, c);
  assert.throws(() => ask(db, "RIENG"), /chứng từ/);
  assert.throws(() => ask(db, "RIENG", day, day, "Sáng"), /tối thiểu/);
  const f: Form = { ...form("", ""), kind: "RIENG", id: "ask", proof: "Mẫu" };
  const waiting = run(db, { action: "request", form: f }, employee);
  assert.equal(annualAccount(waiting, db.employees[0], day).held, 1);
  assert.throws(() => ask(waiting, "RIENG", "2026-12-28"), /được gửi/);
  const second = { ...f, id: "second", from: "2026-12-28", to: "2026-12-28" };
  assert.throws(() => run(waiting, { action: "request", form: second }, employee), /tối đa 1/);
  const approved = sign(waiting);
  assert.equal(get(approved).paid, 0.75);
  assert.equal(annualAccount(approved, db.employees[0], day).used, 1);
  const stop = config(approved);
  stop.leave.types.find((x) => x.code === "RIENG")!.active = false;
  const closed = run(approved, stop);
  assert.throws(() => run(closed, { action: "request", form: second }, employee), /ngừng/);
  assert.equal(get(closed).paid, 0.75);
  stop.leave.types = stop.leave.types.filter((x) => x.code !== "RIENG");
  assert.throws(() => run(approved, stop), /bảo toàn/);
});
test("Ngày chính thức, tháng đầu và đưa vào sau N tháng", () => {
  const b = data(),
    p = b.employees[0],
    c = config(b, "2026-12-01");
  p.joined = "2026-11-10";
  p.official = "2026-12-16";
  Object.assign(c.leave, { enabled: true, creditDay: 25, start: "official", cutoff: 16 });
  assert.equal(annualAccount(run(b, c), p, day).earned, 0);
  c.leave.cutoff = 17;
  assert.equal(annualAccount(run(b, c), p, day).earned, 1);
  c.leave.start = "after";
  c.leave.months = 2;
  assert.equal(annualAccount(run(b, c), p, day).earned, 0);
  c.leave.months = 1;
  assert.equal(annualAccount(run(b, c), p, day).earned, 1);
});
test("Lịch từ quy định cũ và tệp nhập mới có trạng thái độc lập", () => {
  const b = data(),
    p = b.employees[0];
  b.policy.holidays = ["2026-12-28"];
  const n = run(b, {
    action: "policy",
    policy: { ...b.policy, holidays: [...b.policy.holidays, "2026-12-29"] },
  });
  assert.equal(scheduleOn(n, p, "2026-12-28").dayType, "holiday");
  assert.equal(scheduleOn(n, p, "2026-12-29").dayType, "weekday");
  const c = config(n);
  c.leave.holidays[1].confirmed = true;
  assert.equal(scheduleOn(run(n, c), p, "2026-12-29").dayType, "holiday");
});
test("Không tính công cố định cho phần nghỉ đang chờ Nhân sự", () => {
  const db = data();
  db.calculation = { standard: "calendar", method: "fixed" };
  const done = sign(ask(db, "BHXH"));
  const row = get(done);
  assert.equal(row.pending, true);
  assert.equal(summary(done.employees[0], [row], done).credit, 0);
  assert.equal(row.unpaid, 0);
});
test("Vào sau ngày cộng nhưng trước mốc tháng đầu thì cộng tại ngày đủ điều kiện", () => {
  const db = data(),
    p = db.employees[0],
    c = config(db, "2026-12-01");
  p.joined = "2026-12-05";
  Object.assign(c.leave, { enabled: true, creditDay: 1, cutoff: 15 });
  const b = run(db, c);
  assert.equal(annualAccount(b, p, "2026-12-04").earned, 0);
  assert.equal(annualAccount(b, p, "2026-12-05").earned, 1);
});

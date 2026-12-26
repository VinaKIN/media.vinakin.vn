import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../modules/hr/logic/sample";
import { type Book, type Command } from "../modules/hr/types";
import { transition } from "../modules/hr/logic/commands";
import { names, rulesOn } from "../modules/hr/logic/calendar";
import { annualAccount } from "../modules/hr/logic/ledger";
import { initialLeave } from "../modules/hr/leave-options";
import { checkOvertime, compFund } from "../modules/hr/logic/overtime-account";
import { otYear } from "../modules/hr/logic/annual";
import { plannedDays, reminderDue } from "../modules/hr/logic/vacations";
const today = "2026-12-25",
  day = "2026-12-29",
  next = "2027-01-02",
  { hr, manager, employee } = names;
const run = (db: Book, c: Command, actor = hr, d = today) =>
  transition(db, c, { at: d + "T08:00:00+07:00", actor, rev: db.rev, op: "annual-" + db.rev });
test("6C · giữ số dư ban đầu, chốt sau năm khi hết đơn, chuyển đúng một lần", () => {
  const db = sample(today),
    p = db.employees[0],
    balance = annualAccount(db, p, today).remaining;
  const credit: Command = {
    action: "leaveCredit",
    year: 2026,
    employee,
    delta: 1,
    note: "Điều chỉnh tồn phép",
  };
  assert.throws(() => run(db, credit, manager));
  assert.throws(() => run(db, { ...credit, note: " " }));
  assert.throws(() => run(db, { ...credit, initial: true }));
  const b = run(db, credit);
  assert.equal(annualAccount(b, p, today).remaining, balance + 1);
  assert.equal(b.employees[0].balance, p.balance);
  const close: Command = { action: "closeLeave", year: 2026 };
  assert.throws(() => run(b, close), /hết năm/);
  assert.throws(() => run(b, close, hr, next), /đơn chờ/);
  const c = sample(today);
  c.forms = [];
  c.ledger = c.ledger?.filter((x) => !x.request);
  const policy = rulesOn(c, p, today).policy;
  const saved = run(c, {
    action: "regulation",
    from: today,
    unit: "",
    section: "leave",
    policy,
    leave: { ...initialLeave(policy.holidays), enabled: true, carry: true, carryMax: 3, carryDays: 7 },
  });
  const closed = run(saved, close, hr, next);
  assert.equal(annualAccount(closed, p, next).carried, 3);
  assert.equal(annualAccount(closed, p, "2027-01-12").expired, 3);
  assert.throws(() => run(closed, close, hr, next), /đã chốt/);
  assert.throws(() => run(closed, credit, hr, next));
});
test("6D · giờ cũ chỉ cộng hạn mức tháng và năm, không sinh mốc hay nghỉ bù", () => {
  const db = sample(today),
    p = db.employees[0];
  const cmd: Command = {
    action: "openingOT",
    employee,
    month: "2026-11",
    minutes: 150,
    note: "Bàn giao tháng 11",
  };
  const b = run(db, cmd);
  assert.throws(() => run(b, cmd), /đã có/);
  assert.throws(() => run(db, { ...cmd, month: "2026-12" }));
  const former = structuredClone(db);
  former.employees[0].left = "2026-11-01";
  assert.throws(() => run(former, cmd), /thời gian làm việc/);
  former.employees[0].left = "2026-11-16";
  assert.equal(run(former, cmd).priorOT?.at(-1)?.minutes, 150);
  assert.deepEqual(db.punches, b.punches);
  assert.deepEqual(compFund(b, p, today), compFund(db, p, today));
  assert.equal(otYear(b, p, 2026, today).prior, 150);
  const f = { id: "ot-test", from: "2026-11-10", start: "17:30", end: "19:00" };
  const compare = (d: Book) => checkOvertime(d, p, f, today).checks;
  const rows = compare(b);
  assert.ok(rows.some((r) => r.key === "year"));
  rows.forEach((r, i) =>
    assert.equal(r.minutes - compare(db)[i].minutes, ["month", "year"].includes(r.key) ? 150 : 0),
  );
  db.forms.push({ ...db.forms[0], ...f, employee, to: f.from, kind: "LAM_THEM" });
  assert.throws(() => run(db, cmd), /đã có/);
});
test("6E · hạn ngày, quản lý sửa, duyệt không trừ phép và không đếm hai lần", () => {
  const db = sample(today),
    p = db.employees[0],
    id = "P",
    before = annualAccount(db, p, today);
  let b = run(db, {
    action: "newPlan",
    id,
    unit: "VP",
    year: 2026,
    title: "",
    capacity: 1,
    deadline: "2026-12-26T12:00",
  });
  const pick: Command = { action: "pickPlan", id, employee, days: [day] };
  b = run(b, pick, employee);
  assert.throws(() => run(b, { ...pick, employee: hr }, hr), /đủ số/);
  b = run(b, { action: "managePlan", id, op: "close" });
  const approve: Command = { action: "managePlan", id, op: "approve", employee };
  assert.throws(() => run(b, approve, employee));
  b = run(b, { ...pick, days: ["2026-12-30"] }, manager);
  b = run(b, approve, manager);
  assert.deepEqual(annualAccount(b, p, today), before);
  assert.equal(reminderDue(b, p, "2026-12-30", "2026-12-28"), true);
  assert.equal(reminderDue(b, p, "2026-12-30", "2026-12-26"), false);
  b.forms.push({
    ...b.forms[0],
    employee,
    kind: "NGHI_PHEP",
    from: "2026-12-30",
    to: "2026-12-30",
    status: "Đã duyệt",
  });
  assert.deepEqual(plannedDays(b, p, today, "2026-12-31"), [
    { day: "2026-12-30", planned: true, actual: true },
  ]);
});

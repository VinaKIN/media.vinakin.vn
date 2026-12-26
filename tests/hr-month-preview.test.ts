import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../modules/hr/logic/sample";
import { type Book, type Command, type Form } from "../modules/hr/types";
import { transition } from "../modules/hr/logic/commands";
import { names, range, weekDay, workday, totals } from "../modules/hr/logic/calendar";
import { handoffFile, compareHandoff } from "../modules/hr/logic/handoff";
const { hr, manager, accountant } = names,
  month = "2026-11",
  today = "2026-12-01";
const run = (b: Book, c: Command, actor = hr, d = today) =>
  transition(b, c, { actor, rev: b.rev, op: "journey" + b.rev, at: d + "T18:00:00+07:00" });
// November 2026: 21 weekdays x 480 + 4 Saturdays x 240 = 11,040 minutes.
// Starting on the 16th gives 11 x 480 + 2 x 240 = 5,760 minutes.
// 1 day off: 10,560 minutes. A single 13-minute delay: 11,027 minutes.
test("11 · ba người từ phân ca đến tệp công đã chốt và đối chiếu sau khóa", () => {
  let b = sample(today);
  const shift = { ...b.shifts[0], id: "HC_MAU", name: "Ca thử tháng 11" };
  b = run(b, { action: "shift", shift }, hr, "2026-11-01");
  const people = ["M01", "M02", "M03"].map((id, i) => ({
    ...b.employees[0],
    id,
    name: "Mẫu " + id,
    code: "00" + id,
    shift: shift.id,
    joined: i === 2 ? "2026-11-16" : "2026-11-01",
  }));
  b = run(b, { action: "employees", rows: people }, hr, "2026-11-01");
  for (const p of people) {
    b = run(b, { action: "device", employee: p.id, op: "register" }, p.id, p.joined);
    b = run(b, { action: "device", employee: p.id, op: "approve" }, hr, p.joined);
  }
  const day = "2026-11-10";
  const form: Form = {
    id: "MONTH-L",
    kind: "NGHI_PHEP",
    employee: "M01",
    from: day,
    to: day,
    half: "Cả ngày",
    days: 1,
    reason: "Đã sắp xếp công việc",
    amount: 0,
    advance: 0,
    shift: "",
    start: "",
    end: "",
    project: "",
    at: day,
    stageAt: day,
    status: "Nháp",
    step: 0,
    steps: [],
    notes: [],
  };
  b = run(b, { action: "request", form }, "M01", "2026-11-02");
  b = run(b, { action: "approve", id: form.id, note: "Đã bố trí người thay" }, manager, "2026-11-02");
  for (const p of people)
    for (const d of range(p.joined, "2026-11-30")) {
      if (!weekDay(d) || (p.id === "M01" && d === day)) continue;
      for (const kind of ["in", "out"] as const) {
        const time =
          kind === "out"
            ? weekDay(d) === 6
              ? "12:00"
              : "17:30"
            : p.id === "M02" && d === day
              ? "08:13"
              : "08:00";
        const punch = {
          id: p.id + d + kind,
          employee: p.id,
          day: d,
          time,
          kind,
          site: p.org,
          method: "GPS" as const,
          project: "",
          photo: true,
          distance: 20,
          accuracy: 5,
          offline: false,
          issues: [],
          created: d + "T" + time + ":00+07:00",
        };
        b = run(b, { action: "punch", punch }, p.id, d);
      }
    }
  const expected = [10560, 11027, 5760];
  const snapshot = totals(b, month, today);
  assert.deepEqual(
    people.map((p) => snapshot.find((r) => r.id === p.id)?.minutes),
    expected,
  );
  assert.equal(workday(b, people[0], day, today).paid, 1);
  assert.equal(workday(b, people[1], day, today).rawLate, 13);
  b = run(b, { action: "send", month, deadline: today });
  b = run(b, { action: "inquiry", month, day, text: "Kiểm tra số phút muộn" }, "M02");
  assert.throws(() => run(b, { action: "confirm", month }, "M02"));
  b = run(b, { action: "inquiry", month, day, text: "Đã rà lại 13 phút.", reply: b.periodMessages![0].id });
  for (const p of b.employees) b = run(b, { action: "confirm", month }, p.id);
  b = run(b, { action: "lock", month });
  const locked = structuredClone(b.periods[month]);
  b = run(b, {
    action: "staffLink",
    entries: b.employees.map((p) => ({ employee: p.id, code: "NS-" + p.id, checked: true })),
    note: "Mã thử",
  });
  b = run(b, { action: "handoff", month });
  const file = handoffFile(b, month, hr, today),
    id = b.handoffs![0].id;
  compareHandoff(b, accountant, today, month, id, file);
  b = run(b, { action: "receipt", month, id, rows: file }, accountant);
  b = run(b, { action: "inquiry", month, day, text: "Phát sinh sau chốt", target: "2026-12" }, "M02");
  assert.deepEqual(b.periods[month], locked);
  assert.ok(b.handoffs![0].receipt);
  assert.ok(b.periodMessages!.at(-1)!.after);
});

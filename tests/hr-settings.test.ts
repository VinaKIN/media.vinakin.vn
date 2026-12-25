import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../modules/hr/logic/sample";
import { transition } from "../modules/hr/logic/commands";
import { alertsFor, impact, sections } from "../modules/hr/logic/settings";
import { exportRecords, fields, heading, mapHeaders } from "../modules/hr/logic/workbook";
import { available } from "../modules/hr/logic/calendar";
import { BookSchema, type Book, type Command } from "../modules/hr/types";

const day = "2026-12-21",
  at = day + "T19:00:00+07:00",
  hr = "VNK03",
  director = "VNK05",
  emp = "VNK01";
const run = (db: Book, c: Command, actor = hr, rev = db.rev) =>
  transition(db, c, { actor, at, rev, op: "settings-" + db.rev });
const upload = (db: Book, values: Record<string, string>, actor = hr) =>
  run(
    db,
    {
      action: "upload",
      input: {
        rows: [{ sheet: "QUY_DINH", line: 2, values }],
        version: db.rev,
        mode: "both",
      },
    },
    actor,
  );
test("F20 · 12 mục, cấu hình giữ lịch sử và chặn đổi sai vai trò, xung đột hoặc đang xác nhận", () => {
  const db = sample(day);
  assert.equal(Object.keys(sections).length, 12);
  const policy = { ...db.policy, tolerance: 11 };
  const c = { action: "policy", policy } as const;
  for (const id of [emp, "VNK02", director, "VNK04"]) assert.throws(() => run(db, c, id));
  const next = run(db, c);
  assert.deepEqual(next.policyHistory, [
    { at, actor: hr, source: "policy", before: db.policy, after: policy },
  ]);
  assert.throws(() => run(next, c, hr, db.rev));
  const open = {
    ...db,
    periods: {
      "2026-12": { locked: "", sent: at, confirmed: [], rows: [], factors: [] },
    },
  };
  assert.throws(() => run(open, c), /xác nhận/);
  open.periods["2026-12"].locked = at;
  assert.throws(() => run(open, { action: "policy", policy: { ...policy, holidays: [day] } }), /khóa/);
  assert.deepEqual(run(open, c).periods, open.periods);
});
test("F20 · Excel phân biệt ngày lễ và hệ số, có thể nhập và hoàn tác trong một phiên bản", () => {
  const db = sample(day);
  const data = {
    weekday: "175",
    holidayRate: "350",
    khoRadius: "82",
    remote: "Không",
    outside: "Có",
    holiday: "2027-02-01",
  };
  assert.throws(() => upload(db, data, director));
  assert.throws(() => upload(db, { outside: "X" }));
  assert.throws(() => upload(db, { khoRadius: "0" }));
  const next = upload(db, data);
  assert.equal(next.policy.weekday, 175);
  assert.equal(next.policy.holiday, 350);
  assert.equal(next.policy.radius.KHO, 82);
  assert.equal(next.policy.outside, true);
  assert.equal(next.policy.remote, false);
  assert.ok(next.policy.holidays.includes(data.holiday));
  assert.equal(next.policyHistory?.length, 1);
  const records = exportRecords("QUY_DINH", next, [], hr, "hr");
  const headers = mapHeaders("QUY_DINH", records[0]);
  for (const field of fields("QUY_DINH"))
    assert.equal(records[0][headers[field]], heading("QUY_DINH", field));
  assert.ok(
    records.slice(1).some((r) => r[headers.holiday] === data.holiday && r[headers.holidayRate] === "350"),
  );
  const restored = run(next, { action: "undoUpload", id: next.batches![0].id });
  assert.deepEqual(restored.policy, db.policy);
  assert.equal(restored.policyHistory?.at(-1)?.source, "undoUpload");
});
test("Thùng rác chỉ chứa nháp của người tạo, giữ nội dung, không trừ phép, không trùng mã", () => {
  const db = sample(day);
  const form = {
    ...db.forms[0],
    id: "MA-NHAP",
    employee: emp,
    kind: "NGHI_PHEP" as const,
    from: day,
    to: day,
  };
  const current = run(db, { action: "draft", form }, emp);
  const c = { action: "binDraft", id: form.id } as const;
  const restore = { action: "restoreDraft", id: form.id } as const;
  assert.throws(() => run(current, c, hr));
  assert.throws(() => run(db, { ...c, id: db.forms[0].id }, db.forms[0].employee));
  const b = run(current, c, emp);
  assert.throws(() => run(b, c, emp));
  assert.throws(() => run(b, restore, hr));
  assert.throws(() => run(b, { action: "draft", form }, emp));
  assert.equal(b.forms.length, db.forms.length);
  const restored = run(b, restore, emp);
  assert.deepEqual(restored.forms, current.forms);
  assert.equal(
    available(
      restored,
      db.employees.find((p) => p.id === emp)!,
    ),
    available(
      db,
      db.employees.find((p) => p.id === emp)!,
    ),
  );
  restored.forms[0].notes.push({ by: "VNK02", at, text: "Cần bổ sung" });
  assert.throws(() => run(restored, c, emp));
  assert.throws(() => run(restored, restore, emp));
});
test("Nhắc nhật ký chỉ hiện cho người có phân công đã ra ca, đổi tùy chọn không tắt duyệt", () => {
  const b = sample(day);
  b.jobs = [
    {
      employee: emp,
      id: "JOB",
      day,
      project: "CT_1",
      item: "Lắp kính",
      planned: 480,
    },
  ];
  b.segments = [];
  b.forms = [];
  b.punches = [];
  assert.equal(alertsFor(b, emp, at).journal.length, 0);
  b.punches = [
    {
      ...sample(day).punches[0],
      employee: emp,
      day,
      kind: "out",
      issues: [],
      time: "17:50",
    },
  ];
  assert.equal(alertsFor(b, emp, at).journal.length, 1);
  assert.equal(alertsFor(b, hr, at).journal.length, 0);
  const mute = { action: "reminder", key: "journal", enabled: false } as const;
  const muted = run(b, mute, emp);
  assert.equal(alertsFor(muted, emp, at).journal.length, 0);
  assert.equal(alertsFor(run(muted, { ...mute, enabled: true }, emp), emp, at).journal.length, 1);
  assert.equal(alertsFor(b, "unknown", at).count, 0);
  assert.ok(BookSchema.safeParse(muted).success);
  const pending = sample(day);
  const own = alertsFor(pending, "VNK02", at).waiting.filter((f) => f.employee !== "VNK02");
  assert.deepEqual(
    alertsFor(run(pending, { ...mute, key: "activity" }, "VNK02"), "VNK02", at).waiting.filter(
      (f) => f.employee !== "VNK02",
    ),
    own,
  );
});
test("Đếm tác động dung sai một lần mỗi người mỗi ngày và loại kỳ đã khóa", () => {
  const b = sample(day);
  b.policy.tolerance = 0;
  b.forms = [];
  b.policy.holidays = [];
  b.assign = {};
  const p = b.employees.find((x) => x.id === emp)!;
  p.joined = day;
  const s = b.shifts.find((x) => x.id === p.shift)!;
  s.start = "08:00";
  s.end = "17:00";
  const v = { ...b.punches[0], employee: emp, day, issues: [] };
  b.punches = [
    { ...v, id: "in", kind: "in", time: "08:03" },
    { ...v, id: "out", kind: "out", time: "16:58" },
  ];
  assert.equal(impact(b, { ...b.policy, tolerance: 5 }, day).days, 1);
  b.periods["2026-12"] = {
    locked: at,
    sent: at,
    confirmed: [],
    rows: [],
    factors: [],
  };
  assert.equal(impact(b, { ...b.policy, tolerance: 5 }, day).days, 0);
});

import assert from "node:assert/strict";
import test from "node:test";
import { sample } from "../modules/hr/logic/sample";
import { transition } from "../modules/hr/logic/commands";
import { names, workday, summary } from "../modules/hr/logic/calendar";
import { migrateBook } from "../modules/hr/logic/ledger";
import { rulesOn } from "../modules/hr/logic/rules";
import { alertsFor } from "../modules/hr/logic/settings";
import { assessMinutes, trial } from "../modules/hr/logic/punctuality";
import { initialPunctuality, validatePunctuality, type Punctuality } from "../modules/hr/punctuality-options";
import type { Book, Command, Form } from "../modules/hr/types";

const day = "2026-12-25",
  at = day + "T18:01:00+07:00";
const { employee, manager, hr } = names;
const act = (b: Book, c: Command, actor = hr) => transition(b, c, { actor, op: "p" + b.rev, at, rev: b.rev });
function data(start = "08:13", end = "17:30") {
  const db = sample(day);
  const base = db.punches[0];
  db.forms = [];
  db.punches = [
    { ...base, id: "M1", day, employee, kind: "in", time: start, issues: [] },
    { ...base, id: "M2", day, employee, kind: "out", time: end, issues: [] },
  ];
  return db;
}
const get = (db: Book) => workday(db, db.employees[0], day, day);
const edit = (db: Book, o: Punctuality, unit = "", tolerance = 0): Command => ({
  action: "regulation",
  section: "punctuality",
  from: day,
  policy: { ...db.policy, tolerance },
  unit,
  punctuality: o,
});
const form = (fields: Partial<Form> = {}): Form => ({
  ...sample(day).forms[0],
  id: "LATE",
  employee,
  kind: "DI_TRE",
  from: day,
  to: day,
  half: "Cả ngày",
  reason: "Thử",
  start: "08:00",
  end: "09:00",
  reasonGroup: "business",
  ...fields,
});
test("2D · 8, 10 và 13 phút, dung sai 10. Ô thử khớp mốc chấm và giữ 467/480 công", () => {
  for (const mode of ["all", "excess"] as const)
    for (const raw of [8, 10, 13]) {
      const db = data("08:" + String(raw).padStart(2, "0"));
      const o = { ...initialPunctuality(), mode };
      const r = get(act(db, edit(db, o, "", 10)));
      const expected = raw <= 10 ? 0 : mode === "all" ? 13 : 3;
      assert.equal(r.late, expected);
      assert.equal(r.worked, (480 - raw) / 480);
      const preview = trial(o, 10, r.shift, false, r.arrive, r.depart)!;
      assert.equal(preview.late.value, expected);
      assert.equal(preview.worked, r.worked);
    }
});
test("2D · ca ưu tiên hơn đơn vị và công ty. Số 0 không bị ghi đè, ngày trước hiệu lực không đổi", () => {
  const db = data("08:13", "17:20");
  const company = act(db, edit(db, initialPunctuality(), "", 10));
  const o = { ...initialPunctuality(), late: 7, early: 2 };
  const branch = act(company, edit(company, o, "VP"));
  assert.equal(get(company).late, 3);
  assert.deepEqual([get(branch).late, get(branch).early], [6, 8]);
  const n = act(branch, edit(branch, { ...o, shifts: [{ id: "HC", late: 0, early: 9 }] }, "VP"));
  assert.deepEqual([get(n).late, get(n).early], [13, 1]);
  assert.equal(rulesOn(n, n.employees[0], "2026-12-24").policy.tolerance, 0);
  assert.equal(
    rulesOn(
      n,
      n.employees.find((x) => x.org === "KHO")!,
      day,
    ).policy.tolerance,
    10,
  );
  assert.deepEqual(migrateBook(JSON.parse(JSON.stringify(n)), day).regulations, n.regulations);
});
test("2D · làm tròn sau dung sai, kể cả khoảng nhỏ hơn một bước", () => {
  const o = initialPunctuality();
  o.step = 5;
  for (const [round, n] of [
    ["off", 3],
    ["down", 0],
    ["nearest", 5],
    ["up", 5],
  ] as const) {
    o.round = round;
    assert.equal(assessMinutes(13, 10, o), n);
    assert.equal(assessMinutes(10, 10, o), 0);
  }
});
test("2D · đơn 1 giờ chỉ tính sau quản lý duyệt, không tự duyệt. Ba cách xử lý nhóm công việc", () => {
  for (const [mode, credit, late] of [
    ["excuse", 0.875, 0],
    ["paid", 1, 0],
    ["count", 0.875, 60],
  ] as const) {
    const db = data("09:00"),
      o = initialPunctuality();
    o.permits.business = mode;
    const n = act(act(db, edit(db, o)), { action: "request", form: form() }, employee);
    assert.equal(get(n).late, 60);
    const approve: Command = { action: "approve", id: "LATE", note: "Đồng ý" };
    assert.throws(() => act(n, approve, employee));
    const r = get(act(n, approve, manager));
    assert.equal(r.worked, credit);
    assert.equal(r.late, late);
    assert.equal(r.minutes, 420);
    assert.equal(trial(o, 0, r.shift, false, "09:00", "17:30", "business")!.worked, credit);
  }
});
test("2D · trễ quá thời gian duyệt, trả phần được phép đúng một lần", () => {
  const db = data("09:13");
  db.forms = [form({ status: "Đã duyệt" })];
  const o = initialPunctuality();
  o.permits.business = "paid";
  o.bands = [{ from: 1, to: null, outcome: "minutes", days: null }];
  const r = get(act(db, edit(db, o, "", 10)));
  assert.equal(r.late, 3);
  assert.equal(r.worked, 477 / 480);
  assert.equal(r.minutes, 407);
});
test("2D · mức liền nhau từ phút 1, không chồng, không thiếu, không nhận ca lạ", () => {
  const o = initialPunctuality();
  o.bands = [
    { from: 1, to: 10, outcome: "count", days: null },
    { from: 11, to: null, outcome: "fixed", days: 0.25 },
  ];
  assert.doesNotThrow(() => validatePunctuality(o, []));
  for (const n of [10, 12]) {
    o.bands[1].from = n;
    assert.throws(() => validatePunctuality(o, []), /liền kề/);
  }
  o.bands[1].from = 11;
  o.bands[1].days = null;
  assert.throws(() => validatePunctuality(o, []), /lớn hơn/);
  assert.throws(
    () => validatePunctuality({ ...o, shifts: [{ id: "ZZ", late: 0, early: 0 }] }, []),
    /danh mục/,
  );
});
test("2D · bốn mức thay thế thời gian thiếu, không trừ kép hoặc sinh công nếu thiếu mốc", () => {
  for (const [outcome, credit, hits] of [
    ["record", 1, 0],
    ["count", 1, 1],
    ["minutes", 467 / 480, 1],
    ["fixed", 0.75, 1],
  ] as const) {
    const db = data(),
      o = initialPunctuality();
    o.bands = [{ from: 1, to: null, outcome, days: outcome === "fixed" ? 0.25 : null }];
    const b = act(db, edit(db, o));
    const r = get(b);
    assert.equal(r.worked, credit);
    assert.equal(summary(b.employees[0], [r]).late, hits);
    b.punches.pop();
    assert.equal(get(b).worked, 0);
  }
});
test("2D · thử thứ Bảy, ca qua đêm, trễ và sớm cùng ngày", () => {
  const db = data(),
    o = initialPunctuality(),
    s = db.shifts[0];
  assert.equal(trial(o, 0, s, true, "08:00", "12:00")!.worked, 0.5);
  const night = { ...s, start: "22:00", end: "06:00", breakEnabled: false, saturday: "full" as const };
  const r = trial(o, 0, night, false, "22:10", "05:45")!;
  assert.deepEqual([r.late.value, r.early.value, r.worked], [10, 15, 455 / 480]);
  db.shifts[0] = night;
  const b = act(db, { action: "request", form: form({ start: "22:00", end: "00:30" }) }, employee);
  assert.equal(b.forms[0].to, day);
  assert.throws(
    () =>
      act(
        b,
        { action: "request", form: form({ id: "B", kind: "VE_SOM", start: "00:15", end: "06:00" }) },
        employee,
      ),
    /Trùng/,
  );
});
test("2D · nhắc đúng nhân viên, không dùng mốc chưa duyệt và không gửi CHAT thật", () => {
  const db = data(),
    o = initialPunctuality();
  o.notify = true;
  o.channel = "chat";
  const b = act(db, edit(db, o));
  assert.deepEqual(alertsFor(b, employee, at).reminders, ["VINAKIN CHAT · Mô phỏng · Đi trễ 13 phút"]);
  assert.deepEqual(alertsFor(b, manager, at).reminders, []);
  b.punches[0].issues = ["Chờ xác minh"];
  assert.deepEqual(alertsFor(b, employee, at).reminders, []);
});
test("2D · chỉ Nhân sự sửa, chống gửi lặp, kỳ khóa giữ nguyên và đọc chính sách cũ", () => {
  const db = data();
  db.calculation = { lateGrace: 10, graceMode: "all" };
  const cmd = edit(db, initialPunctuality());
  assert.equal(get(migrateBook(db, day)).late, 13);
  assert.throws(() => act(db, cmd, manager), /quyền/);
  const n = act(db, cmd);
  // Storage appends the operation only after the transaction succeeds.
  assert.throws(() => transition(n, cmd, { actor: hr, op: "second", rev: db.rev, at }), /đã thay đổi/);
  n.log.push({
    actor_id: hr,
    action: "regulation",
    entity_type: "regulation",
    entity_id: "p" + db.rev,
    created_at: at,
    payload_hash: "fixture",
    op: "p" + db.rev,
  });
  assert.equal(transition(n, cmd, { actor: hr, op: "p" + db.rev, rev: db.rev, at }), n);
  db.periods["2026-12"] = { sent: at, locked: at, confirmed: [], rows: [], factors: [] };
  assert.throws(() => act(db, cmd), /khóa/);
});

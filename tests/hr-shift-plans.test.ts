import assert from "node:assert/strict";
import test from "node:test";
import { type Book, type Command, type Shift, type Punch } from "../modules/hr/types";
import { transition, evidence } from "../modules/hr/logic/commands";
import { names, punchDay, chosen, workday } from "../modules/hr/logic/calendar";
import { checkShift, punchWindow, netMinutes, around, containsTime } from "../modules/hr/logic/shift-plans";
import { sample } from "../modules/hr/logic/sample";
const day = "2026-12-25",
  tomorrow = "2026-12-26";
const at = day + "T22:00:00+07:00";
const { employee, hr, manager, director } = names;
const night: Shift = {
  id: "DEM",
  name: "Lắp đặt ban đêm",
  site: "VP",
  start: "22:00",
  end: "06:00",
  lunch: "02:00",
  resume: "02:30",
  sat: "06:00",
  saturday: "full",
  inWindow: around("22:00"),
  outWindow: around("06:00"),
};
function send(b: Book, c: Command, actor = hr, time = at) {
  return transition(b, c, { at: time, actor, rev: b.rev, op: "s" + b.rev });
}
function base() {
  const b = sample(day);
  b.forms = [];
  b.punches = [];
  return b;
}
const point = (kind: "in" | "out", time: string): Punch => ({
  kind,
  time,
  day,
  id: "n" + kind,
  employee,
  site: "VP",
  project: "",
  method: "GPS",
  photo: true,
  distance: 1,
  accuracy: 1,
  offline: false,
  issues: [],
  created: at,
});

test("4D · tranh chỗ cuối, chỉnh trước hạn, chặn tự duyệt, duyệt xong mới sinh lịch", () => {
  const from = "2026-12-28",
    id = "DK1";
  const b = send(base(), {
    action: "newRound",
    round: {
      version: 1,
      by: hr,
      id,
      unit: "VP",
      from,
      to: from,
      state: "draft",
      name: "Ca tuần mới",
      minimum: 1,
      capacity: 1,
      deadline: "2026-12-27T17:00",
      shifts: ["CA_KHO", "CA_CT"],
      requests: [],
      reminded: [],
    },
  });
  const open = send(b, { action: "changeRound", op: "open", id });
  const c: Command = { action: "chooseRound", id, selections: [{ shift: "CA_KHO", day: from }] };
  const n = send(open, c, employee);
  assert.throws(() => send(n, c, manager), /hết chỗ/);
  assert.throws(() => send(n, { ...c, selections: [...c.selections, ...c.selections] }, employee));
  const updated = send(n, { ...c, selections: [{ day: from, shift: "CA_CT" }] }, employee);
  assert.equal(chosen(updated, updated.employees[0], from).id, "HC");
  const x = updated.forms[0].id;
  assert.throws(() => send(updated, { action: "approve", id: x, note: "" }, manager), /Đóng đợt/);
  const after = "2026-12-27T17:00:00+07:00";
  assert.throws(() => send(updated, c, employee, after), /Hết hạn/);
  assert.throws(() => send(updated, { action: "approve", id: x, note: "" }, employee, after));
  const ok = send(updated, { action: "changeRound", id, op: "approve", ids: [x] }, manager, after);
  assert.equal(chosen(ok, ok.employees[0], from).id, "CA_CT");
});
test("4B · xoay ca theo đơn vị, nhận người vào giữa kỳ, dừng không đổi ngày trước", () => {
  const b = base(),
    p = b.employees[0];
  const cmd: Command = {
    action: "roster",
    row: {
      id: "RB",
      name: "Xoay VP",
      shift: "CA_KHO",
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      interval: 1,
      cycle: "rotate",
      rotation: ["CA_KHO", "CA_CT", "HC"],
      employees: [],
      units: ["VP"],
      from: "2026-12-28",
      to: "2026-12-31",
    },
  };
  assert.throws(() => send(b, cmd, employee));
  let next = send(b, cmd);
  assert.deepEqual(
    ["28", "29", "30", "31"].map((d) => chosen(next, p, "2026-12-" + d).id),
    ["CA_KHO", "CA_CT", "HC", "CA_KHO"],
  );
  const entry = { ...p, id: "VNTEST", code: "CC900", joined: "2026-12-29" };
  next = send(next, { action: "employees", rows: [entry] });
  assert.equal(workday(next, entry, "2026-12-28", day).scheduled, 0);
  assert.equal(chosen(next, entry, "2026-12-29").id, "CA_CT");
  next = send(next, { action: "stopRoster", id: "RB", from: "2026-12-30", reason: "Kết thúc lắp đặt" });
  assert.equal(chosen(next, p, "2026-12-29").id, "CA_CT");
  assert.equal(chosen(next, p, "2026-12-31").id, "HC");
});
test("4C · khóa cần lý do, không gán hoặc chép đè, quản lý duyệt đổi ca và không đổi khi có mốc", () => {
  const b = base(),
    p = b.employees[0],
    from = "2026-12-28";
  const lock: Command = {
    action: "calendar",
    op: "lock",
    people: [employee],
    from,
    to: from,
    reason: "Chốt lịch tuần",
  };
  assert.throws(() => send(b, lock, manager));
  assert.throws(() => send(b, { ...lock, reason: " " }));
  const next = send(b, lock);
  assert.throws(() => send(next, { action: "assign", from, to: from, people: [employee], shift: "CA_KHO" }));
  assert.throws(() => send(next, { ...lock, op: "copy", source: day }));
  assert.throws(() => send(next, { ...lock, op: "unlock" }, manager));
  assert.equal(send(next, { ...lock, op: "unlock" }).scheduleLocks?.length, 0);
  const f = {
    id: "DX",
    employee,
    kind: "DOI_CA" as const,
    from,
    to: from,
    half: "Cả ngày" as const,
    amount: 0,
    advance: 0,
    shift: "CA_KHO",
    reason: "Đi lắp đặt",
    project: "",
    start: "",
    end: "",
    days: 0,
    at,
    stageAt: at,
    status: "Chờ duyệt" as const,
    step: 0,
    steps: [],
    notes: [],
  };
  const pending = send(next, { action: "request", form: f }, employee);
  assert.equal(chosen(pending, p, from).id, p.shift);
  const ok = send(pending, { action: "approve", id: "DX", note: "Đồng ý" }, manager);
  assert.equal(chosen(ok, p, from).id, "CA_KHO");
  assert.equal(ok.scheduleLocks?.[0].source, "exchange");
  ok.punches.push({ ...point("in", "07:30"), day: from });
  assert.throws(() => send(ok, { ...lock, op: "unlock" }));
});
test("4C · sao chép bỏ qua ngày có mốc, chặn trùng ca liền kề", () => {
  const b = base(),
    from = "2026-12-28",
    to = "2026-12-29";
  b.assign[employee + "/2026-12-21"] = "CA_KHO";
  b.assign[employee + "/2026-12-22"] = "CA_CT";
  b.punches.push({ ...point("in", "08:00"), day: to });
  const next = send(b, {
    action: "calendar",
    op: "copy",
    source: "2026-12-21",
    from,
    to,
    reason: "Theo tuần trước",
    people: [employee],
  });
  assert.equal(next.assign[employee + "/" + from], "CA_KHO");
  assert.equal(next.assign[employee + "/" + to], undefined);
  const n = send(base(), { action: "shift", shift: { ...night, end: "09:00", outWindow: around("09:00") } });
  assert.throws(
    () => send(n, { action: "assign", from, to: from, people: [employee], shift: "DEM" }),
    /Trùng giờ/,
  );
});
test("4A · hệ số riêng, suất ăn và điều động được thống kê độc lập", () => {
  const b = base(),
    p = b.employees[0],
    s = b.shifts[0];
  b.punches.push(point("in", s.start), point("out", s.end));
  const original = workday(b, p, day, day);
  assert.equal(original.credit, 1);
  s.rates = [1.25, 2, 3];
  s.meals = [{ from: 1, to: 1, value: 1 }];
  s.dispatch = [{ from: 1, to: 1, value: 0.5 }];
  const changed = workday(b, p, day, day);
  assert.equal(changed.meals, 1);
  assert.equal(changed.dispatch, 0.5);
  assert.equal(changed.credit, 1.25);
  assert.equal(changed.minutes, original.minutes);
});
test("4A · ca đêm 450 phút và Ra lúc 06:05 hôm sau thuộc ngày bắt đầu", () => {
  const b = send(base(), { action: "shift", shift: night }),
    p = b.employees[0];
  b.assign[p.id + "/" + day] = night.id;
  assert.equal(netMinutes(chosen(b, p, day)), 450);
  const next = send(b, { action: "punch", punch: point("in", "22:00") }, employee);
  assert.equal(punchDay(next, p, tomorrow, "06:05", []), day);
  assert.equal(punchDay(next, p, tomorrow, "07:01", []), tomorrow);
  assert.ok(evidence(next, point("out", "07:01")).includes("Ngoài khung giờ"));
  const done = send(
    next,
    { action: "punch", punch: point("out", "06:05") },
    employee,
    tomorrow + "T06:05:00+07:00",
  );
  assert.equal(workday(done, p, day, tomorrow).minutes, 450);
  assert.equal(punchDay(done, p, tomorrow, "06:06", []), tomorrow);
});
test("4A · khung qua nửa đêm, giờ nghỉ, mã trùng và khung lệch", () => {
  assert.ok(containsTime(around("00:15"), "23:50"));
  assert.throws(() => checkShift({ ...night, lunch: "07:00" }), /giờ nghỉ/);
  assert.throws(() => checkShift({ ...night, inWindow: ["21:00", "21:30"] }), /Vào/);
  assert.throws(() => checkShift({ ...night, outWindow: ["09:00", "11:00"] }), /Ra/);
  const b = base();
  assert.throws(() => send(b, { action: "shift", shift: b.shifts[0] }), /Mã ca/);
  assert.deepEqual(
    punchWindow({ ...b.shifts[0], end: "17:00", outWindow: around("17:00"), sat: "12:00" }, true, "out"),
    ["11:00", "13:00"],
  );
});
test("4A · phiên bản ca chỉ áp dụng từ ngày hiệu lực, bảo vệ mốc gốc và khóa lịch", () => {
  const b = base(),
    p = b.employees[0],
    s = chosen(b, p, day);
  const c: Command = { action: "reviseShift", shift: { ...s, name: "Ca mới" }, from: tomorrow };
  for (const u of [manager, director, employee]) assert.throws(() => send(b, c, u));
  assert.throws(() => send(b, { ...c, from: "2026-12-24" }));
  const v = send(b, c);
  assert.deepEqual(chosen(v, p, day), s);
  assert.equal(chosen(v, p, tomorrow).name, "Ca mới");
  assert.throws(() => send(v, c), /gần nhất/);
  b.scheduleLocks = [{ employee, day: tomorrow, shift: s.id, source: "default" }];
  assert.throws(() => send(b, c), /khóa lịch/);
  b.scheduleLocks = [];
  b.punches.push(point("in", "08:00"));
  assert.throws(() => send(b, { ...c, from: day }), /mốc/);
});

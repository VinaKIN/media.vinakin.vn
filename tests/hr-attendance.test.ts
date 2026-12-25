import assert from "node:assert/strict";
import test from "node:test";
import { sample } from "../modules/hr/logic/sample";
import { transition, evidence } from "../modules/hr/logic/commands";
import { available, workday, noticeBy } from "../modules/hr/logic/calendar";
import type { Book, Command, Form, Punch } from "../modules/hr/types";
const day = "2026-12-21",
  at = day + "T10:00:00+07:00",
  who = "VNK01",
  manager = "VNK02",
  director = "VNK05";
function doIt(b: Book, c: Command, actor = who) {
  return transition(b, c, { actor, at, op: "test-" + b.rev, rev: b.rev });
}
function ask(b: Book, f: Partial<Form>, employee = who) {
  return doIt(
    b,
    {
      action: "request",
      form: {
        ...sample(day).forms[0],
        employee,
        id: "NEW",
        kind: "KET_HON",
        from: day,
        to: "2026-12-23",
        half: "Cả ngày",
        reason: "Lịch cá nhân",
        ...f,
      },
    },
    employee,
  );
}
const approve: Command = { action: "approve", id: "NEW", note: "Đã đối chiếu" };
test("Q73, Q74 · Kết hôn giữ nguyên phép năm và chỉ ghi công sau hai cấp", () => {
  const a = sample(day),
    p = a.employees[0],
    b = ask(a, {}),
    c = doIt(b, approve, manager),
    d = doIt(c, approve, director);
  for (const v of [b, c]) assert.equal(workday(v, p, day, day).leave, 0);
  assert.equal(workday(d, p, day, day).credit, 1);
  assert.equal(available(d, p), 12);
  assert.equal(d.forms[0].handover, manager);
  assert.throws(() => ask(a, { handover: "", tasks: "" }));
  assert.throws(() => ask(a, { to: "2026-12-24" }));
  assert.throws(() => doIt(b, approve, who));
  assert.deepEqual(ask(a, {}, manager).forms[0].steps, ["director"]);
  assert.equal(noticeBy("2026-12-23", []), "2026-12-21");
  assert.equal(noticeBy("2026-12-23", ["2026-12-22"]), "2026-12-18");
});
test("Q73 · Chỉ miễn đúng số phút đã duyệt, không bỏ qua về sớm", () => {
  const a = sample(day),
    p = a.employees[0];
  const v: Punch = {
    id: "P",
    employee: who,
    day,
    time: "08:45",
    kind: "in",
    site: "VP",
    project: "",
    method: "GPS",
    photo: true,
    distance: 15,
    accuracy: 8,
    issues: [],
    offline: false,
    created: at,
  };
  a.punches.push(v, { ...v, kind: "out", time: "17:10", id: "P2" });
  const b = ask(a, { kind: "DI_TRE", to: day, start: "08:00", end: "08:30" });
  assert.equal(workday(b, p, day, day).late, 45);
  const r = workday(doIt(b, approve, manager), p, day, day);
  assert.equal(r.late, 15);
  assert.equal(r.early, 20);
  assert.throws(() => ask(a, { kind: "VE_SOM", to: day, start: "08:00", end: "08:30" }));
  assert.throws(() => doIt(b, approve, "VNK03"));
  const c = doIt(b, { action: "return", id: "NEW", note: "Cần giờ chính xác" }, manager);
  assert.equal(c.forms[0].status, "Nháp");
  assert.equal(workday(c, p, day, day).late, 45);
  assert.equal(ask(c, { kind: "VE_SOM", to: day, start: "17:10", end: "17:30" }).forms[0].notes.length, 1);
});
test("Q22 · Ủy quyền có ngày kết thúc, cấm tự duyệt và giữ hai quyết định độc lập", () => {
  const a = sample(day),
    cover: Command = { action: "cover", period: { from: day, to: "2026-12-22" } };
  assert.throws(() => doIt(a, cover));
  const b = doIt(a, cover, manager);
  const c = ask(b, { kind: "NGHI_KHONG_LUONG", to: day });
  assert.throws(() => doIt(c, approve, manager));
  assert.equal(doIt(c, approve, director).forms[0].status, "Đã duyệt");
  const after = doIt(c, { action: "cover" }, manager);
  assert.equal(doIt(after, approve, manager).forms[0].status, "Đã duyệt");
  const longer = ask(b, {});
  assert.throws(() => doIt(longer, approve, director));
  assert.throws(() => doIt(longer, { action: "reject", id: "NEW", note: "Trễ" }, manager));
});
test("Q71 · Công tác phát sinh phải đối chiếu, công ty và công trình cùng một ngày", () => {
  const b = sample(day),
    v: Punch = {
      id: "P",
      employee: who,
      day,
      time: "08:00",
      kind: "in",
      site: "VP",
      project: "VP-01",
      method: "GPS",
      photo: true,
      distance: 24,
      accuracy: 8,
      issues: [],
      offline: false,
      created: at,
      mode: "office",
    };
  const c = doIt(b, { action: "punch", punch: v });
  const exit: Punch = {
    ...v,
    id: "OUT",
    kind: "out",
    mode: "trip",
    site: "CT",
    project: "CT-028",
    time: "17:30",
  };
  assert.ok(evidence(c, exit).length);
  assert.throws(() => doIt(c, { action: "punch", punch: exit }));
  const d = doIt(c, {
    action: "punch",
    punch: { ...exit, explanation: "Khảo sát phát sinh" },
  });
  assert.equal(workday(d, d.employees[0], day, day).depart, "");
  c.jobs!.push({
    id: "extra",
    employee: who,
    day,
    project: "CT-028",
    planned: 120,
    item: "Cửa trượt",
  });
  const e = doIt(c, { action: "punch", punch: exit });
  assert.equal(workday(e, e.employees[0], day, day).depart, "17:30");
  assert.throws(() => doIt(e, { action: "punch", punch: { ...exit, id: "extra" } }));
});

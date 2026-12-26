import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../modules/hr/logic/sample";
import { names, reviewState, workday } from "../modules/hr/logic/calendar";
import { transition } from "../modules/hr/logic/commands";
import { proofUntil } from "../modules/hr/logic/punch-proof";
import { type Book, type Command, type Punch } from "../modules/hr/types";
const day = "2026-12-25",
  at = day + "T18:00:00+07:00",
  { hr, employee, manager } = names;
function run(b: Book, c: Command, actor = manager) {
  return transition(b, c, { actor, rev: b.rev, at, op: "proof-" + b.rev });
}
const v: Punch = {
  id: "in",
  day,
  employee,
  time: "08:00",
  kind: "in",
  site: "VP",
  project: "",
  method: "GPS",
  photo: true,
  distance: 400,
  accuracy: 10,
  offline: false,
  issues: ["Ngoài bán kính GPS"],
  created: at,
};
test("5D · hết hạn vẫn chờ, Nhân sự trả lời, xác nhận lại và ghi riêng sai lệch sau chốt", () => {
  const month = "2026-11",
    d = "2026-11-03";
  let b = run(sample(day), { action: "send", month, deadline: day }, hr);
  const delayed = { at: "2026-12-26T09:00:00+07:00", actor: hr, op: "lock", rev: b.rev };
  assert.throws(() => transition(b, { action: "lock", month }, delayed), /đủ xác nhận/);
  b = run(b, { action: "confirm", month }, employee);
  const ask: Command = { action: "inquiry", month, day: d, text: "Đối chiếu 1 giờ công" };
  b = run(b, ask, employee);
  assert.ok(!b.periods[month].confirmed.includes(employee));
  assert.throws(() => run(b, { action: "confirm", month }, employee), /thắc mắc/);
  const reply = { ...ask, reply: b.periodMessages![0].id, text: "Đã kiểm tra giờ trả hàng" };
  assert.throws(() => run(b, reply, manager));
  b = run(b, reply, hr);
  for (const p of b.employees) b = run(b, { action: "confirm", month }, p.id);
  b = run(b, { action: "lock", month }, hr);
  const next = run(b, { ...ask, target: "2026-12" }, employee);
  assert.equal(next.periodMessages!.at(-1)?.after, true);
  assert.deepEqual(next.periods, b.periods);
  assert.deepEqual(next.punches, b.punches);
});
test("5B · chênh lệch Excel đi qua đơn và quản lý, không sửa mốc", () => {
  const b = sample(day);
  b.forms = [];
  b.comparisons = [{ id: "C1", day, employee, start: "08:00", end: "17:30", note: "Ca văn phòng" }];
  b.punches = [{ ...v, issues: [], time: "08:15" }];
  const form = {
    id: "DC",
    excelId: "C1",
    employee,
    from: day,
    to: day,
    kind: "CAP_NHAT_CONG" as const,
    half: "Cả ngày" as const,
    amount: 0,
    advance: 0,
    reason: "Đối chiếu máy",
    project: "",
    start: "08:00",
    end: "17:30",
    shift: "",
    days: 0,
    at,
    stageAt: at,
    status: "Chờ duyệt" as const,
    steps: [],
    step: 0,
    notes: [],
  };
  assert.throws(() => run(b, { action: "request", form: { ...form, excelId: "C2" } }, employee));
  const sent = run(b, { action: "request", form }, employee);
  assert.equal(workday(sent, b.employees[0], day, day).arrive, "08:15");
  const approved = run(sent, { action: "approve", id: "DC", note: "Đã kiểm tra" });
  assert.equal(workday(approved, b.employees[0], day, day).arrive, "08:00");
  assert.deepEqual(approved.punches, b.punches);
});
test("5B · đối soát cả lô giữ nguyên mốc, cần bổ sung thì chưa tính, không được tự duyệt", () => {
  const b = sample(day);
  b.forms = [];
  b.punches = [v, { ...v, kind: "out", time: "17:30", id: "out" }];
  const c: Command = { action: "reviewMany", ids: ["in", "out"], why: "Đã đối chiếu", accept: true };
  for (const id of [hr, employee]) assert.throws(() => run(b, c, id));
  const ask = run(b, { action: "proofNote", id: "out", text: "Giải thích điểm ra" });
  assert.throws(() => run(ask, c), /bổ sung/);
  assert.equal(ask.reviews.length, 0);
  assert.equal(reviewState(ask, v), "Chờ duyệt");
  assert.equal(workday(ask, b.employees[0], day, day).minutes, 0);
  const replied = run(ask, { action: "proofNote", id: "out", text: "Đi nghiệm thu" }, employee);
  const approved = run(replied, c);
  assert.deepEqual(approved.punches, b.punches);
  assert.equal(approved.reviews.length, 2);
  assert.ok(workday(approved, b.employees[0], day, day).minutes > 0);
  assert.throws(() => run(approved, c));
  assert.equal(proofUntil({ ...v, day: "2024-02-29" }), "2025-02-28");
});

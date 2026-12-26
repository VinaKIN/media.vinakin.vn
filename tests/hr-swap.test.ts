import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../modules/hr/logic/sample";
import { canSign, chosen, names, lateApproval, waitingFor } from "../modules/hr/logic/calendar";
import { transition } from "../modules/hr/logic/commands";
import { type Book, type Command, type Form } from "../modules/hr/types";
const { employee, manager, director, hr } = names,
  peer = "NV000002",
  today = "2026-12-25",
  day = "2026-12-28",
  at = today + "T07:00:00+07:00",
  id = "SWAP";
const form: Form = {
  id,
  kind: "DOI_CA",
  employee,
  peer,
  from: day,
  to: day,
  at,
  stageAt: at,
  half: "Cả ngày",
  days: 1,
  amount: 0,
  advance: 0,
  shift: "CA_KHO",
  start: "",
  end: "",
  project: "",
  reason: "Nhận hàng tại kho",
  steps: [],
  status: "Chờ duyệt",
  step: 0,
  notes: [],
  exchange: { version: 1, own: "HC", peerShift: "CA_KHO", acceptedAt: at, managers: [manager] },
};
const approve: Command = { action: "approve", id, note: "Đã kiểm tra" };
const response: Command = { action: "peerDecision", id, note: "Đã kiểm tra", accept: true };
function run(b: Book, c: Command, actor: string) {
  return transition(b, c, { actor, at, op: "swap-" + b.rev, rev: b.rev });
}
function start(cross = true) {
  const db = sample(today);
  db.forms = [];
  db.employees.find((p) => p.id === peer)!.manager = cross ? director : manager;
  db.scheduleLocks = [
    { employee: peer, day, shift: "CA_KHO", source: "manual" },
    { employee, day, shift: "HC", source: "manual" },
  ];
  return db;
}
const submit = (b: Book) => run(b, { action: "request", form }, employee);
const shifts = (b: Book) =>
  [employee, peer].map(
    (x) =>
      chosen(
        b,
        b.employees.find((p) => p.id === x)!,
        day,
      ).id,
  );
test("6A · bỏ chữ ký giả, chờ đồng nghiệp, đủ cả hai quản lý, cập nhật hai lịch khóa đồng thời", () => {
  let b = submit(start());
  assert.equal(b.forms[0].exchange?.acceptedAt, undefined);
  assert.equal(waitingFor(b.forms[0], at), undefined);
  assert.equal(lateApproval(b.forms[0], "2027-01-01"), false);
  assert.throws(() => run(b, approve, manager));
  assert.throws(() => run(b, response, hr));
  b = run(b, response, peer);
  assert.throws(() => run(b, response, peer));
  assert.ok(!canSign(b.forms[0], director, at, { from: today, to: day }));
  assert.throws(() => run(b, approve, director));
  b = run(b, approve, manager);
  assert.equal(b.forms[0].status, "Chờ duyệt");
  assert.deepEqual(shifts(b), ["HC", "CA_KHO"]);
  b = run(b, approve, director);
  assert.equal(b.forms[0].status, "Đã duyệt");
  assert.deepEqual(shifts(b), ["CA_KHO", "HC"]);
  delete b.scheduleLocks;
  assert.deepEqual(shifts(b), ["CA_KHO", "HC"]);
});
test("6B · duyệt nhóm hợp lệ, hủy cả lượt nếu có cảnh báo và ngăn ghi đè từ tab cũ", () => {
  const b = sample(today);
  const pending = b.forms.filter((f) => f.status === "Chờ duyệt");
  for (const f of pending) {
    f.at = at;
    f.stageAt = at;
    f.kind = "CONG_TAC";
    f.from = f.to = day;
    f.project = "CT-028";
  }
  const cmd: Command = { action: "approveMany", ids: pending.map((f) => f.id) };
  const next = run(b, cmd, manager);
  assert.ok(next.forms.every((f) => f.status === "Đã duyệt"));
  assert.throws(() => transition(next, cmd, { at, op: "stale", rev: b.rev, actor: manager }), /thay đổi/);
  pending[1].warnings = ["Cần xem lại"];
  assert.throws(() => run(b, cmd, manager), /hợp lệ/);
  assert.equal(b.forms[0].status, "Chờ duyệt");
  assert.throws(() => run(b, cmd, employee));
});
test("6A · từ chối có lý do và rút khi chưa có phản hồi đều giữ nguyên ca", () => {
  const b = submit(start());
  assert.throws(() => run(b, { ...response, accept: false, note: "" }, peer));
  const n = run(b, { ...response, accept: false }, peer);
  assert.equal(n.forms[0].status, "Từ chối");
  assert.deepEqual(shifts(n), shifts(b));
  assert.throws(() => run(run(b, { action: "withdraw", id, note: "" }, employee), response, peer));
});
test("6A · cùng quản lý chỉ duyệt một lần, thay quản lý, có mốc hay đổi ca giữa chừng thì dừng", () => {
  const b = run(submit(start(false)), response, peer);
  assert.equal(b.forms[0].steps.length, 1);
  assert.deepEqual(shifts(run(b, approve, manager)), ["CA_KHO", "HC"]);
  const d = structuredClone(b);
  d.employees.find((p) => p.id === peer)!.manager = director;
  assert.throws(() => run(d, approve, manager), /quản lý/);
  const n = structuredClone(b);
  n.scheduleLocks![0].shift = "CA_CT";
  assert.throws(() => run(n, approve, manager), /Ca đề nghị/);
  b.punches.push({ ...b.punches[0], employee: peer, day });
  assert.throws(() => run(b, approve, manager), /mốc/);
  assert.deepEqual(shifts(b), ["HC", "CA_KHO"]);
});

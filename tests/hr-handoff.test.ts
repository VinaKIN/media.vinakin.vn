import assert from "node:assert/strict";
import { test } from "node:test";
import { sample } from "../modules/hr/logic/sample";
import { transition } from "../modules/hr/logic/commands";
import { names } from "../modules/hr/logic/calendar";
import { migrateBook } from "../modules/hr/logic/ledger";
import { lastLink, activeLot, handoffFile, compareHandoff, handoffStatus } from "../modules/hr/logic/handoff";
import { type Book, type Command } from "../modules/hr/types";
import { sheetLabels } from "../modules/hr/template-options";

const day = "2026-12-25",
  month = "2026-11",
  at = day + "T12:30:00+07:00";
const { hr, employee, manager, accountant, director } = names;
const run = (b: Book, c: Command, actor = hr) =>
  transition(b, c, { at, actor, op: "cc" + b.rev, rev: b.rev });
const link = (employee: string, code: string) => ({ employee, code, checked: true });
const send: Command = { action: "handoff", month };
function period() {
  let b = run(sample(day), { action: "send", month });
  for (const e of b.employees) b = run(b, { action: "confirm", month }, e.id);
  return b;
}
function linked() {
  const closed = run(period(), { action: "lock", month });
  return run(closed, {
    action: "staffLink",
    entries: closed.employees.map((e) => link(e.id, "ns" + e.id)),
    note: "",
  });
}
test("3 · ngày vào giữa kỳ, giữ hồ sơ đã ghép và chặn vòng quản lý", () => {
  const b = sample(day),
    p = b.employees[0],
    q = b.employees[1];
  const c: Command = {
    action: "employees",
    rows: [{ ...p, id: "NV333", code: "NV333", joined: "2026-12-15" }],
  };
  assert.equal(run(b, c).employees.at(-1)?.joined, "2026-12-15");
  assert.throws(
    () =>
      run(b, {
        ...c,
        rows: [
          { ...p, manager: q.id },
          { ...q, manager: p.id },
        ],
      }),
    /vòng/,
  );
  assert.throws(() => run(b, { ...c, rows: [{ ...p, official: "2020-01-01" }] }), /ngày vào/);
  const verified = run(b, { action: "staffLink", entries: [link(p.id, "NS01")], note: "" });
  assert.throws(() => run(verified, { ...c, rows: [{ ...p, name: "Đổi họ tên" }] }), /Hồ sơ đã ghép/);
  assert.equal(run(verified, { ...c, rows: [{ ...p, standard: 25 }] }).employees[0].standard, 25);
});
test("3 · ghép mã thủ công, ngăn trùng và thiếu xác minh, giữ hồ sơ gốc", () => {
  const b = sample(day);
  const c: Command = { action: "staffLink", entries: [link(employee, " nS 01 ")], note: "" };
  for (const p of [employee, manager, accountant, director]) assert.throws(() => run(b, c, p));
  assert.throws(() => run(b, { ...c, entries: [{ ...c.entries[0], checked: false }] }));
  const next = run(b, c);
  assert.equal(lastLink(next, employee)?.code, "NS01");
  assert.throws(() => run(next, { ...c, entries: [link(manager, "Ns01")] }), /Trùng/);
  assert.throws(() => run(next, { ...c, entries: [link(employee, "NS02")] }), /lý do/);
  assert.deepEqual(next.employees, b.employees);
  assert.deepEqual(migrateBook(next, day), next);
  assert.equal(migrateBook(b, day).staffLinks, undefined);
});
test("5D · đủ xác nhận vẫn phải khóa, đủ mã, đúng quyền, xuất đúng lô, không thay bản chốt", () => {
  const pending = period();
  assert.throws(() => run(pending, send), /khóa/);
  assert.throws(() => run(run(pending, { action: "lock", month }), send), /xác minh/);
  const start = linked();
  for (const p of [director, accountant, manager, employee]) assert.throws(() => run(start, send, p));
  const b = run(start, send),
    lot = activeLot(b, month)!;
  assert.equal(handoffStatus(lot), "Đã xuất cho Kế toán");
  assert.throws(() => run(b, send));
  const rows = handoffFile(b, month, hr, day);
  assert.deepEqual(rows[0], ["Mã lô", "Mã kỳ", ...sheetLabels]);
  assert.equal(rows.length, b.periods[month].rows.length + 1);
  assert.deepEqual(rows[1].slice(0, 3), [lot.id, month, "NS" + b.periods[month].rows[0].id]);
  assert.equal(rows[1][6], String(b.periods[month].rows[0].credit));
  const altered = run(
    run(b, { action: "staffLink", entries: [link(employee, "NS99")], note: "Sửa mã mẫu" }),
    { action: "payColumns", columns: ["Mã mới", ...sheetLabels.slice(1)] },
  );
  assert.deepEqual(handoffFile(altered, month, hr, day), rows);
  assert.throws(() => handoffFile(altered, month, accountant, day));
  assert.throws(() => compareHandoff(altered, accountant, day, month, lot.id, rows.slice(1)));
  const fake = structuredClone(rows);
  fake[1][6] = "100";
  const receipt: Command = { action: "receipt", id: lot.id, month, rows };
  assert.throws(() => run(altered, { ...receipt, rows: fake }, accountant), /Dòng 2/);
  for (const p of [director, manager, employee, hr]) assert.throws(() => run(altered, receipt, p));
  const ok = run(altered, receipt, accountant);
  assert.equal(handoffStatus(activeLot(ok, month)!), "Kế toán đã đối chiếu");
  assert.throws(() => run(ok, receipt, accountant));
  const revoke: Command = { action: "revokeHandoff", id: lot.id, month, reason: "Nhầm mã" };
  assert.throws(() => run(ok, revoke));
  assert.throws(() => run(altered, { ...revoke, reason: "" }));
  const again = run(run(altered, revoke), send);
  assert.notEqual(activeLot(again, month)?.id, lot.id);
  assert.throws(() => run(again, receipt, accountant));
  assert.deepEqual(ok.periods, start.periods);
  assert.deepEqual(again.periods, start.periods);
  assert.deepEqual(migrateBook(ok, day), ok);
});

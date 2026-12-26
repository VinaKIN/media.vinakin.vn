import { defaults, displayNumber, validateSystem } from "../modules/hr/system-options";
import { smartAlerts } from "../modules/hr/logic/smart-alerts";
import { chosen } from "../modules/hr/logic/calendar";
import { test } from "node:test";
import assert from "node:assert/strict";
import { sample } from "../modules/hr/logic/sample";
import { transition, evidence } from "../modules/hr/logic/commands";
import { names } from "../modules/hr/logic/calendar";
import { deviceId, waitingChange, loadTrial, checkMapping } from "../modules/hr/logic/operations";
import { sheetLabels } from "../modules/hr/template-options";
import type { Book, Command } from "../modules/hr/types";
const day = "2026-12-24",
  at = day + "T09:00:00+07:00";
const { employee, manager, hr, director, accountant } = names;
function run(b: Book, c: Command, actor = hr) {
  return transition(b, c, { actor, rev: b.rev, op: "device" + b.rev, at });
}
test("2G · khôi phục đúng thứ tự bảng ca, xung đột mã không ghi đè và không nhận bản quá hạn", () => {
  const b = sample(day),
    p = b.employees[0],
    shift = b.shifts.find((s) => s.id !== p.shift)!;
  const from = "2026-12-28";
  const row = {
    id: "R1",
    name: "Lắp đặt",
    from,
    to: "2026-12-30",
    employees: [employee],
    units: [],
    weekdays: [1, 2, 3],
    shift: shift.id,
  };
  b.rosters = [row];
  assert.equal(chosen(b, p, from).id, shift.id);
  const cmd: Command = { action: "archive", kind: "roster", id: "R1" };
  assert.throws(() => run(b, cmd, manager));
  const n = run(b, cmd);
  assert.equal(chosen(n, p, from).id, p.shift);
  const recover: Command = { action: "recover", id: n.archive![0].key };
  const ok = run(n, recover);
  assert.deepEqual(ok.rosters, b.rosters);
  assert.equal(chosen(ok, p, from).id, shift.id);
  assert.throws(() => run(n, { action: "archive", kind: "shift", id: p.shift }));
  const clash = structuredClone(n);
  clash.rosters = [{ ...row, employees: [] }];
  assert.throws(() => run(clash, recover), /Trùng mã/);
  assert.equal(run(clash, { ...recover, alternate: "R2" }).rosters?.length, 2);
  assert.throws(
    () =>
      transition(n, recover, {
        actor: hr,
        at: "2027-01-24T10:00:00+07:00",
        rev: n.rev,
        op: "expired",
      }),
    /30 ngày/,
  );
});

test("2G · cấu hình hiển thị, nhắc theo người nhận, không nhắc lặp và giữ Thiết lập", () => {
  const b = sample(day),
    config = defaults();
  assert.equal(smartAlerts(b, hr, at).length, 0);
  assert.equal(displayNumber(1234.567, { digits: 2, decimal: "," }), "1.234,57");
  assert.equal(displayNumber(1234.567, { digits: 2, decimal: "." }), "1,234.57");
  const holiday = config.notices.find((x) => x.code === "holiday")!;
  holiday.on = true;
  const cmd: Command = { action: "systemOptions", config };
  assert.throws(() => run(b, cmd, manager));
  const enabled = run(b, cmd);
  assert.equal(smartAlerts(enabled, employee, at).length, 0);
  assert.equal(smartAlerts(enabled, hr, at).length, 1);
  assert.throws(() => validateSystem({ ...config, hidden: ["settings"] }));
  assert.throws(() => validateSystem({ ...config, notices: [...config.notices, holiday] }));
  const ot = config.notices.find((x) => x.code === "ot")!;
  ot.on = true;
  ot.threshold = 101;
  assert.throws(() => run(b, cmd));
});
test("2G · Q71 đổi máy cần đúng quản lý, máy cũ chỉ thu hồi khi duyệt", () => {
  const b = sample(day),
    p = b.employees[0];
  const request: Command = {
    action: "changeDevice",
    op: "request",
    employee,
    note: "Thay máy hỏng",
  };
  const yes: Command = {
    ...request,
    op: "replace",
    note: "Đã kiểm tra đề nghị",
  };
  const old = deviceId(b, p);
  assert.throws(() => run(b, request, hr));
  const n = run(b, request, employee);
  assert.equal(deviceId(n, p), old);
  assert.ok(waitingChange(n, employee));
  assert.throws(() => run(n, request, employee));
  for (const who of [hr, director, employee, accountant]) assert.throws(() => run(n, yes, who));
  assert.throws(() => run(n, { action: "device", employee, op: "revoke" }));
  const denied = run(n, { ...yes, op: "deny" }, manager);
  assert.equal(deviceId(denied, p), old);
  assert.equal(waitingChange(denied, employee), undefined);
  const ok = run(n, yes, manager);
  assert.equal(deviceId(ok, p), waitingChange(n, employee)?.next);
  assert.notEqual(deviceId(ok, p), old);
  assert.deepEqual(
    ok.deviceHistory?.map((x) => x.action),
    ["request", "replace"],
  );
  assert.throws(() => run(ok, yes, manager));
  const historic = b.punches.find((x) => x.employee === employee)!;
  assert.equal(ok.punches.find((v) => v.id === historic.id)?.device, historic.device);
  assert.ok(evidence(ok, { ...historic, day, device: old }).includes("Thiết bị chưa được duyệt"));
});
test("2G · đăng ký đầu do Nhân sự hoặc Giám đốc, không tự cấp máy", () => {
  const b = sample(day);
  b.employees[0].device = "Chưa đăng ký";
  const n = run(b, { action: "device", employee, op: "register" }, employee);
  const approve: Command = { action: "device", employee, op: "approve" };
  assert.throws(() => run(n, approve, employee));
  assert.throws(() => run(n, approve, manager));
  for (const id of [hr, director]) {
    const next = run(n, approve, id);
    assert.ok(deviceId(next, next.employees[0]));
    assert.equal(next.deviceHistory?.at(-1)?.action, "approve");
  }
});
test("2G · chỉ nạp đúng phiên bản vào vùng riêng, dữ liệu gốc giữ nguyên", () => {
  const b = sample(day);
  const file = { type: "vinakin-hr-sample", version: 1, data: b };
  for (const id of [employee, director, accountant, manager])
    assert.throws(() => loadTrial(b, id, day, JSON.stringify(file)));
  const copy = loadTrial(b, hr, day, JSON.stringify(file));
  copy.punches.length = 0;
  assert.ok(b.punches.length > 0);
  assert.throws(() => loadTrial(b, hr, day, JSON.stringify({ ...file, version: 2 })));
  assert.throws(() => loadTrial(b, hr, day, JSON.stringify({ ...file, data: { ...b, ledger: undefined } })));
  assert.throws(() => loadTrial(b, hr, day, "{"));
  assert.throws(() => run(b, { action: "backup", op: "trial" }, director));
});
test("2G · ghép cột và xuất nhật ký chặn sai quyền, cột rỗng, trùng và công thức", () => {
  const b = sample(day);
  for (const first of ["", "=1+2", sheetLabels[1]])
    assert.throws(() => checkMapping([first, ...sheetLabels.slice(1)]));
  assert.throws(() => run(b, { action: "payColumns", columns: sheetLabels }, director));
  assert.deepEqual(run(b, { action: "payColumns", columns: sheetLabels }).payColumns, sheetLabels);
  for (const id of [employee, manager, accountant])
    assert.throws(() => run(b, { action: "exportAudit" }, id));
  for (const id of [hr, director]) assert.doesNotThrow(() => run(b, { action: "exportAudit" }, id));
});

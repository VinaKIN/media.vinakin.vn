import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../modules/hr/logic/sample";
import { transition } from "../modules/hr/logic/commands";
import { accessFor, grants, usable, canImport } from "../modules/hr/logic/access";
import { maySeeProof, receiptFor, canVerifyPunch } from "../modules/hr/logic/punch-proof";
import { names, visible, reviewState, workday } from "../modules/hr/logic/calendar";
import { BookSchema, type Book, type Command, type Punch } from "../modules/hr/types";

const day = "2026-12-22",
  at = day + "T10:00:00+07:00";
const { hr, employee, manager, director, accountant } = names;
const run = (b: Book, c: Command, actor = hr) =>
  transition(b, c, { at, actor, rev: b.rev, op: "test-" + b.rev });
const book = () => sample(day);
test("2F · vai trò nhân bản không tăng quyền, không cho gán chéo hoặc vô hiệu người quản trị cuối", () => {
  const b = book();
  const create: Command = {
    action: "accessProfile",
    profile: {
      id: "scoped",
      base: "manager",
      name: "Theo dõi tiến độ",
      denied: ["Mốc công/Duyệt", "Đơn từ/Duyệt", "Phân ca/Nhập"],
    },
  };
  assert.throws(() => run(b, create, manager));
  assert.throws(() => run(b, { ...create, profile: { ...create.profile, denied: ["Bảng công/Khóa"] } }));
  const n = run(b, create);
  assert.throws(() => run(n, create));
  assert.throws(() =>
    run(n, { action: "userAccess", account: { ...accessFor(n, employee), profiles: ["scoped"] } }),
  );
  assert.throws(
    () => run(n, { action: "userAccess", account: { ...accessFor(n, hr), locked: true } }),
    /cuối cùng/,
  );
  const account = { ...accessFor(n, manager), profiles: ["scoped"] };
  const limited = run(n, { action: "userAccess", account });
  assert.equal(grants(limited, manager, "Mốc công", "Duyệt"), false);
  assert.equal(canImport(limited, manager, "PHAN_CA"), false);
  const v = limited.punches.find((p) => p.issues.length)!;
  assert.throws(() => run(limited, { action: "review", id: v.id, accept: true, why: "Đối chiếu" }, manager));
  const both = run(limited, {
    action: "userAccess",
    account: { ...account, profiles: ["manager", "scoped"] },
  });
  assert.equal(grants(both, manager, "Mốc công", "Duyệt"), true);
  assert.equal(grants(both, manager, "Bảng công", "Khóa"), false);
  assert.deepEqual(BookSchema.parse(both).access, both.access);
});
test("2F · khóa đăng nhập tách biệt hồ sơ, giới hạn đội, mở lại và tự dừng khi nghỉ việc", () => {
  const b = book();
  const a = accessFor(b, employee);
  const locked = run(b, { action: "userAccess", account: { ...a, locked: true } });
  assert.equal(visible(locked, employee).length, 0);
  assert.ok(visible(locked, hr).some((p) => p.id === employee));
  assert.throws(() => run(locked, { action: "reminder", key: "activity", enabled: true }, employee));
  const n = run(locked, { action: "userAccess", account: a });
  assert.equal(usable(n, employee, day), true);
  n.employees.find((p) => p.id === employee)!.manager = director;
  assert.ok(!visible(n, manager).some((p) => p.id === employee));
  n.employees.find((p) => p.id === employee)!.left = day;
  assert.equal(usable(n, employee, day), false);
  assert.throws(() => run(n, { action: "userAccess", account: { ...a, scope: "company" } }));
});
test("Q71 · ảnh tại chỗ chỉ mở cho bản thân, quản lý trực tiếp hoặc Nhân sự có nhật ký", () => {
  const b = book();
  const v = b.punches.find((p) => p.issues.length)!;
  assert.equal(receiptFor(b, v.employee, v.id, day).device, "VK-APP-108");
  assert.equal(receiptFor(b, manager, v.id, day).time, "07:56");
  for (const id of [director, accountant, employee]) {
    assert.equal(maySeeProof(b, id, v, day), false);
    assert.throws(() => run(b, { action: "viewProof", id: v.id, note: "Đối chiếu" }, id));
  }
  assert.throws(() => receiptFor(b, hr, v.id, day), /nhật ký/);
  assert.throws(() => run(b, { action: "viewProof", id: v.id, note: " " }));
  assert.doesNotThrow(() => run(b, { action: "viewProof", id: v.id, note: "Đối chiếu theo ca" }));
  assert.equal(canVerifyPunch(b, hr, v, day), false);
  const p = b.employees.find((p) => p.id === v.employee)!;
  const c: Command = { action: "review", id: v.id, why: "Đã kiểm tra điểm", accept: true };
  for (const actor of [v.employee, hr, director]) assert.throws(() => run(b, c, actor));
  assert.equal(workday(b, p, day, day).arrive, "");
  const result = run(b, c, manager);
  assert.equal(workday(result, p, day, day).arrive, "07:56");
  assert.equal(reviewState(result, v), "Đã duyệt");
  assert.deepEqual(result.punches, b.punches);
  assert.throws(() => run(result, c, manager));
});
test("Q71 · mã máy lấy theo dữ liệu mẫu, mốc thiếu ảnh gửi bù không sinh công hoặc ghi trùng", () => {
  const b = book();
  const v: Punch = {
    id: "P1",
    kind: "in",
    day,
    time: "08:01",
    employee,
    channel: "phone",
    site: "VP",
    device: "SPOOF",
    offline: true,
    created: at,
    issues: [],
    photo: false,
    method: "GPS",
    distance: 22,
    accuracy: 8,
    project: "",
    explanation: "Mất mạng, máy ảnh lỗi",
  };
  const c: Command = { action: "punch", punch: v };
  const n = run(b, c, employee);
  const first = receiptFor(n, employee, v.id, day);
  assert.equal(first.device, "VK-APP-101");
  assert.equal(first.photo, false);
  assert.equal(reviewState(n, first), "Chờ duyệt");
  assert.equal(workday(n, b.employees[0], day, day).arrive, "");
  assert.equal(run(n, c, employee), n);
  assert.throws(() => run(n, { action: "punch", punch: { ...v, id: "P2" } }, employee));
  assert.throws(() => run(b, c, manager));
});

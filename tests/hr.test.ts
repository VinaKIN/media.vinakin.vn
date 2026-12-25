import assert from "node:assert/strict";
import test from "node:test";
import { BookSchema, type Book, type Command, type Form, type Punch } from "../modules/hr/types";
import { sample } from "../modules/hr/logic/sample";
import { transition, levels } from "../modules/hr/logic/commands";
import {
  available,
  canSign,
  duration,
  stamp,
  totals,
  vietnam,
  visible,
  waitingFor,
  workday,
} from "../modules/hr/logic/calendar";
import { mapping, validateRows } from "../modules/hr/logic/import";
const today = "2026-12-24",
  now = today + "T10:00:00+07:00";
const emp = "VNK01",
  mgr = "VNK02",
  hr = "VNK03",
  acc = "VNK04",
  dir = "VNK05";
function send(b: Book, c: Command, actor = emp, op = "op" + b.rev) {
  return transition(b, c, { actor, op, at: now, rev: b.rev });
}
const req = (more: Partial<Form> = {}): Form => ({
  id: "abc",
  employee: emp,
  kind: "NGHI_PHEP",
  reason: "Nghỉ phép",
  from: today,
  to: "2026-12-26",
  half: "Cả ngày",
  amount: 0,
  advance: 0,
  shift: "",
  project: "",
  start: "",
  end: "",
  days: 0,
  at: now,
  stageAt: now,
  status: "Chờ duyệt",
  step: 0,
  steps: [],
  notes: [],
  ...more,
});
const punch = (other: Partial<Punch> = {}): Punch => ({
  id: "p1",
  employee: emp,
  kind: "in",
  day: today,
  time: "08:12",
  site: "VP",
  project: "",
  method: "QR động",
  photo: true,
  distance: 20,
  accuracy: 10,
  offline: false,
  created: now,
  issues: [],
  ...other,
});
const agree: Command = { action: "approve", id: "abc", note: "Đối chiếu" };
test("Q70 · Lịch Việt Nam, thứ Bảy nửa ngày, nghỉ lễ và giao năm", () => {
  assert.equal(vietnam("2026-12-31T17:00:00Z"), "2027-01-01T00:00");
  assert.equal(stamp(today), "24/12/2026");
  assert.equal(duration("2026-12-24", "2026-12-27", "Cả ngày"), 2.5);
  assert.equal(duration("2026-12-26", "2026-12-26", "Chiều"), 0);
  assert.equal(duration("2026-12-31", "2027-01-03", "Cả ngày", ["2027-01-01"]), 1.5);
});
test("Q73 · Giữ phép chờ duyệt, không trừ hai lần, trả đúng khi từ chối hoặc rút", () => {
  const b = sample(today),
    p = b.employees[0];
  const after = send(b, { action: "request", form: req() });
  assert.equal(available(b, p), 12);
  assert.equal(available(after, p), 9.5);
  assert.throws(() => send(after, agree, emp));
  assert.throws(() => send(after, agree, hr));
  assert.throws(() => send(after, { action: "request", form: req({ id: "b" }) }));
  assert.throws(() => send(after, { action: "reject", id: "abc", note: "" }, mgr));
  const yes = send(after, agree, mgr);
  assert.equal(available(yes, p), 9.5);
  assert.equal(yes.forms[0].status, "Đã duyệt");
  assert.throws(() => send(yes, agree, mgr));
  assert.equal(available(send(after, { action: "withdraw", id: "abc", note: "" }), p), 12);
  assert.equal(available(send(after, { action: "reject", id: "abc", note: "Trùng lịch" }, mgr), p), 12);
  assert.equal(workday(yes, p, "2026-12-26", today).credit, 0.5);
});
test("Q74, Q22 · Ba ngày làm việc qua hai cấp, không tự duyệt khi quá hạn", () => {
  const b = send(sample(today), {
    action: "request",
    form: req({ to: "2026-12-25", half: "Cả ngày", from: "2026-12-23", days: 1 }),
  });
  assert.deepEqual(b.forms[0].steps, ["manager", "director"]);
  const second = send(b, agree, mgr);
  assert.equal(second.forms[0].status, "Chờ duyệt");
  assert.equal(waitingFor(second.forms[0], now), "director");
  assert.equal(send(second, agree, dir).forms[0].status, "Đã duyệt");
  const single = send(sample(today), { action: "request", form: req() });
  assert.equal(waitingFor(single.forms[0], "2026-12-25T10:00:00+07:00"), "director");
  assert.equal(waitingFor(single.forms[0], "2026-12-25T09:59:59+07:00"), "manager");
  assert.equal(canSign({ ...b.forms[0], employee: dir }, dir, "2026-12-25T10:00:00+07:00"), false);
});
test("Nháp không giữ phép, không cho tự đổi trạng thái hoặc gắn quyết định", () => {
  const b = send(sample(today), { action: "draft", form: req({ status: "Đã duyệt", days: 2.5 }) });
  assert.equal(b.forms[0].status, "Nháp");
  assert.equal(available(b, b.employees[0]), 12);
  assert.throws(() => send(b, agree, mgr));
  const submitted = send(b, { action: "request", form: b.forms[0] });
  assert.equal(submitted.forms.filter((f) => f.id === "abc").length, 1);
  assert.equal(available(submitted, b.employees[0]), 9.5);
  assert.throws(() => send(submitted, { action: "draft", form: req() }));
});
test("Q75 · Thử giá trị sát giới hạn truyền vào, kiểm soát đúng cấp duyệt đề nghị công tác", () => {
  const form = req({ kind: "CONG_TAC", amount: 999, project: "CT-01" });
  assert.deepEqual(levels(form, 1000), ["manager"]);
  assert.deepEqual(levels({ ...form, amount: 1000 }, 1000), ["manager", "accountant", "director"]);
  assert.deepEqual(levels({ ...form, amount: 1001 }, 1000), ["manager", "accountant", "director"]);
  let b = send(sample(today), {
    action: "request",
    form: { ...form, to: today, amount: 7000000, advance: 800000 },
  });
  assert.throws(() => send(b, agree, acc));
  b = send(b, agree, mgr);
  b = send(b, agree, acc);
  b = send(b, agree, dir);
  const entry: Command = { action: "settle", id: form.id, amount: 750000, receipt: "CT-01" };
  const closed = send(b, entry);
  assert.equal(closed.forms[0].settled, 750000);
  assert.throws(() => send(closed, entry));
});
test("Q71, Q72 · GPS, ảnh, thiết bị và ngoại tuyến chỉ tạo một mốc, QR không bỏ qua kiểm tra", () => {
  const b = sample(today);
  b.employees[0].device = "Chưa đăng ký";
  const v = punch({ distance: 151, accuracy: 61, photo: false, offline: true });
  const entry: Command = { action: "punch", punch: v };
  assert.throws(() => send(b, entry, hr));
  const result = send(b, entry);
  assert.equal(result.punches.length, b.punches.length + 1);
  assert.deepEqual(result.punches.at(-1)?.issues, [
    "Thiết bị chưa được duyệt",
    "Ngoài bán kính GPS",
    "GPS yếu",
    "Thiếu ảnh trực tiếp",
    "Ghi khi mất mạng",
  ]);
  assert.equal(send(result, entry), result);
  assert.equal(workday(result, b.employees[0], today, today).arrive, "");
  const check: Command = { action: "review", id: "p1", why: "Đã kiểm tra", accept: true };
  assert.throws(() => send(result, check, emp));
  const ok = send(result, check, mgr);
  assert.equal(workday(ok, b.employees[0], today, today).arrive, "08:12");
  assert.deepEqual(ok.punches, result.punches);
  assert.throws(() => send(ok, check, dir));
});
test("Q70 · Tính tay ca 08:00–17:30, trừ đúng nghỉ trưa, kiểm soát thứ tự vào ra", () => {
  const b = sample(today),
    e = b.employees[0];
  const out: Command = { action: "punch", punch: punch({ id: "p2", kind: "out", time: "17:20" }) };
  assert.throws(() => send(b, out));
  const arrived = send(b, { action: "punch", punch: punch({ distance: 150 }) });
  assert.throws(() => send(arrived, { action: "punch", punch: punch({ id: "dup" }) }));
  const s = workday(send(arrived, out), e, today, today);
  assert.equal(s.minutes, 458);
  assert.equal(s.early, 10);
  assert.equal(s.late, 12);
  assert.equal(s.credit, 0.9542);
});
test("Nhân sự chốt sau từng xác nhận, chỉ Nhân sự hoặc Giám đốc xuất, kỳ khóa bất biến", () => {
  let db = sample(today);
  const month = "2026-11";
  const command: Command = { action: "send", month };
  assert.throws(() => send(db, command, mgr));
  assert.throws(() => send(db, { action: "send", month: "2026-12" }, hr));
  db = send(db, command, hr);
  assert.throws(() => send(db, { action: "lock", month }, hr));
  for (const e of db.employees) db = send(db, { action: "confirm", month }, e.id);
  assert.throws(() => send(db, { action: "confirm", month }, emp));
  assert.throws(() => send(db, { action: "lock", month }, dir));
  const locked = send(db, { action: "lock", month }, hr);
  assert.throws(() => send(locked, { action: "export", month }, acc));
  assert.throws(() => send(locked, { action: "request", form: req({ from: "2026-11-02", to: "2026-11-02" }) }));
  assert.throws(() => send(locked, { action: "punch", punch: punch({ day: "2026-11-01" }) }));
  assert.deepEqual(send(locked, { action: "export", month }, dir).periods, locked.periods);
  assert.deepEqual(send(locked, { action: "export", month }, hr).periods, locked.periods);
  assert.equal(totals(db, month, today)[0].credit, 23);
});
test("Nhập tệp · Ghép cột khác thứ tự, giữ mã, lỗi chặn toàn bộ và không tự cấp vai trò", () => {
  const db = sample(today);
  const map = mapping(["Mã ca", "Mã NV", "Vị trí", "Họ tên", "Mã CC", "Đơn vị"]);
  const row = ["HC", "NV000100", "Văn phòng", "Thanh An", "0098", "VP"];
  const result = validateRows(db, [row], map, today);
  assert.deepEqual(result.errors, []);
  assert.equal(result.records[0].code, "0098");
  assert.ok(validateRows(db, [row, row], map, today).errors.length >= 2);
  const cmd: Command = { action: "employees", rows: result.records };
  assert.throws(() => send(db, cmd, emp));
  const ok = send(db, cmd, hr);
  assert.equal(visible(ok, "NV000100").length, 1);
  assert.equal(visible(ok, "dealer").length, 0);
  assert.equal(db.employees.length, 12);
  assert.equal(ok.employees.length, 13);
  assert.throws(() => transition(ok, cmd, { at: now, actor: hr, rev: 0, op: "x" }));
  assert.throws(() => BookSchema.parse({ ...db, role: "hr" }));
});
test("Phân ca và máy đã đăng ký · Không ghi đè, không tự duyệt, không đăng ký thêm", () => {
  const db = sample(today);
  const cmd: Command = { action: "assign", from: "2026-12-30", to: "2026-12-31", people: [emp], shift: "CA_CT" };
  assert.throws(() => send(db, cmd, emp));
  const b = send(db, cmd, hr);
  assert.throws(() => send(b, cmd, hr));
  assert.equal(b.assign[emp + "/2026-12-30"], "CA_CT");
  const revoke = send(db, { action: "device", employee: emp, op: "revoke" }, hr);
  const registered = send(revoke, { action: "device", employee: emp, op: "register" });
  assert.throws(() => send(registered, { action: "device", employee: emp, op: "approve" }));
  assert.equal(
    send(registered, { action: "device", employee: emp, op: "approve" }, hr).employees[0].device,
    "Đã đăng ký",
  );
});

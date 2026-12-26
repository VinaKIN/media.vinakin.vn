import { type Book, type Employee, type Form, isLeave } from "../types";
import { grants, usable } from "./access";
import { names, roleOf } from "./calendar";
import { lastLink, normalizeCode } from "./handoff";
import { supervises } from "./punch-proof";
import { scheduleIssues } from "./regulations";
import { employed, period, rulesOn, scheduleOn } from "./schedule";

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
export function peerId(db: Book, code: string) {
  const key = normalizeCode(code);
  const members = db.employees.filter(
    (p) => p.active && (normalizeCode(p.id) === key || lastLink(db, p.id)?.code === key),
  );
  check(
    key && members.length === 1,
    "Kiểm tra mã đồng nghiệp. Dùng mã chấm công hoặc mã nhân sự đã xác minh.",
  );
  return members[0].id;
}
export const touches = (f: Form, id: string) => f.employee === id || (!!f.exchange && f.peer === id);
export const awaitingPeer = (f: Form) => !!f.exchange && f.status === "Chờ duyệt" && !f.exchange.acceptedAt;

function shiftPair(db: Book, f: Form, today: string) {
  const d = f.from;
  check(
    f.kind === "DOI_CA" &&
      !f.filedBy &&
      f.employee !== f.peer &&
      d === f.to &&
      d >= today &&
      !db.periods[period(d)]?.locked,
    "Chọn hai người khác nhau và một ngày chưa qua trong kỳ mở.",
  );
  const pair = [f.employee, f.peer].map((id) => {
    const p = db.employees.find((e) => e.id === id);
    check(
      p && usable(db, p.id, today) && employed(p, d) && grants(db, p.id, "Đơn từ", "Sửa"),
      "Kiểm tra lại hai nhân viên và quyền đổi ca.",
    );
    check(!db.punches.some((v) => v.employee === p.id && v.day === d), "Đã có mốc. Giữ nguyên lịch hai bên.");
    const other = db.forms.filter(
      (x) => x.id !== f.id && touches(x, p.id) && ["Chờ duyệt", "Đã duyệt"].includes(x.status),
    );
    check(
      !other.some(
        (x) =>
          x.from <= d &&
          d <= x.to &&
          (isLeave(x.kind) || x.kind === "DOI_CA" || (x.kind === "DANG_KY" && x.status === "Chờ duyệt")),
      ),
      "Đã có đơn nghỉ hoặc đơn ca trùng ngày.",
    );
    const { swaps } = rulesOn(db, p, today).requests;
    check(
      swaps === null ||
        other.filter((x) => x.kind === "DOI_CA" && period(x.from) === period(d)).length < swaps,
      "Vượt số lần đổi ca trong tháng.",
    );
    const m = [names.manager, names.director].find((id) => supervises(id, p));
    const boss = db.employees.find((e) => e.id === m);
    check(
      boss &&
        m &&
        usable(db, m, today) &&
        employed(boss, d) &&
        m !== f.employee &&
        m !== f.peer &&
        grants(db, m, "Đơn từ", "Duyệt"),
      "Thiếu quản lý trực tiếp hợp lệ hoặc có người tham gia phải tự duyệt.",
    );
    const plan = scheduleOn(db, p, d);
    check(plan.scheduled, "Cả hai người phải có ca làm ngày này.");
    return { p, m, shift: plan.shift.id };
  });
  const [a, b] = pair;
  check(
    a.shift !== b.shift && b.shift === f.shift,
    "Ca đề nghị phải trùng với ca hiện tại của đồng nghiệp và khác ca của bạn.",
  );
  return { a, b, managers: [...new Set(pair.map((p) => p.m))] };
}
function swapLock(db: Book, p: Employee, d: string, shift: string) {
  const lock = db.scheduleLocks?.find((x) => x.employee === p.id && x.day === d);
  if (lock) {
    lock.shift = shift;
    lock.source = "exchange";
  }
}
export function prepareSwap(db: Book, f: Form, today: string, hours: number) {
  const { a, b, managers } = shiftPair(db, f, today);
  check(
    f.flow && !f.flow.some((x) => x.person === f.peer),
    "Đồng nghiệp không thể đồng thời là người duyệt.",
  );
  f.exchange = { version: 1, own: a.shift, peerShift: b.shift, managers };
  for (const person of managers) {
    const existing = f.flow.find((x) => x.person === person && x.required && !x.blocked);
    if (existing) existing.escalate = false;
    else
      f.flow.push({
        person,
        role: roleOf(person),
        name: "Quản lý trực tiếp · " + person,
        hours,
        required: true,
        blocked: false,
        escalate: false,
      });
  }
  const trial: Book = {
    ...db,
    scheduleLocks: structuredClone(db.scheduleLocks),
    forms: [{ ...f, status: "Đã duyệt", exchange: { ...f.exchange, acceptedAt: f.at } }, ...db.forms],
  };
  swapLock(trial, a.p, f.from, b.shift);
  swapLock(trial, b.p, f.from, a.shift);
  const warnings = checkSchedules(trial, f);
  if (warnings.length) f.warnings = [...new Set([...(f.warnings ?? []), ...warnings])];
}
export function verifySwap(db: Book, f: Form, today: string) {
  const { a, b, managers } = shiftPair(db, f, today),
    e = f.exchange;
  check(
    e && e.own === a.shift && e.peerShift === b.shift && managers.join() === e.managers.join(),
    "Ca hoặc quản lý đã thay đổi. Cần gửi lại đơn.",
  );
}
export function finishSwap(db: Book, f: Form) {
  const e = f.exchange,
    peer = db.employees.find((p) => p.id === f.peer);
  check(
    peer &&
      e?.acceptedAt &&
      e.managers.every((m) =>
        f.decisions?.some((x) => x.by === m && x.action === "approve" && x.at >= e.acceptedAt!),
      ),
    "Cần đồng nghiệp và đủ quản lý trực tiếp chấp thuận.",
  );
  swapLock(db, peer, f.from, e.own);
  checkSchedules(db, f);
}
function checkSchedules(db: Book, f: Form) {
  return [f.employee, f.peer].flatMap((id) => {
    const p = db.employees.find((x) => x.id === id)!;
    const next = scheduleOn(db, p, f.from);
    check(
      next.scheduled && next.shift.id === (id === f.employee ? f.shift : f.exchange?.own),
      "Ca sau đổi không có lịch làm việc.",
    );
    return scheduleIssues(db, p, [f.from]);
  });
}

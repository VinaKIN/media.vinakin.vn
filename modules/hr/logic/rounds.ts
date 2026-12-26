import { type Book, type Employee, type Command, type Round, RoundSchema } from "../types";
import { canSign, employed, range, roleOf, rulesOn, scheduleOn, visible, vietnam } from "./calendar";
import { grants, usable } from "./access";
import { protectedDay, mayPlan } from "./roster";
import { supervises } from "./punch-proof";
import { scheduleIssues } from "./regulations";

export const currentChoices = (b: Book, r: Round) =>
  b.forms.filter((f) => r.requests.includes(f.id) && ["Chờ duyệt", "Đã duyệt"].includes(f.status));
export function statusOf(b: Book, r: Round, at: string) {
  if (r.state === "draft") return "Nháp";
  if (r.state === "cancelled") return "Đã hủy";
  if (r.state === "open" && vietnam(at) < r.deadline) return "Đang mở";
  const valid = currentChoices(b, r);
  return valid.length && valid.every((f) => f.status === "Đã duyệt") ? "Đã duyệt" : "Đã đóng";
}
export function canRun(b: Book, actor: string, r: Round, today: string) {
  return (
    mayPlan(b, actor, today) ||
    (roleOf(actor) === "manager" &&
      usable(b, actor, today) &&
      grants(b, actor, "Phân ca", "Sửa") &&
      actor === r.by)
  );
}
export function invited(b: Book, p: Employee, r: Round) {
  return (
    p.active &&
    (p.unit ?? p.org) === r.unit &&
    p.joined <= r.to &&
    (!p.left || p.left > r.from) &&
    (roleOf(r.by) === "hr" || (supervises(r.by, p) && visible(b, r.by).some((x) => x.id === p.id)))
  );
}
export function assertRegistrationDecision(b: Book, id: string, action: string, at: string) {
  const r = b.rounds?.find((x) => x.requests.includes(id));
  if (!r || action === "comment") return;
  const open = statusOf(b, r, at) === "Đang mở";
  if (action === "withdraw" ? !open : open)
    throw Error(open ? "Đóng đợt trước khi duyệt." : "Đã hết hạn thay đổi đăng ký.");
}
export function applyRound(
  db: Book,
  c: Extract<Command, { action: "newRound" | "changeRound" | "chooseRound" }>,
  actor: string,
  at: string,
  apply: (cmd: Command) => void,
) {
  const today = vietnam(at).slice(0, 10);
  if (!grants(db, actor, "Phân ca", "Xem")) throw Error("Chưa có quyền xem lịch.");
  if (c.action === "newRound") {
    const r = RoundSchema.parse({ ...c.round, by: actor, requests: [], reminded: [], state: "draft" });
    if (
      !canRun(db, actor, r, today) ||
      !grants(db, actor, "Phân ca", "Thêm") ||
      !db.units?.some((u) => u.id === r.unit) ||
      !visible(db, actor).some((p) => invited(db, p, r))
    )
      throw Error("Kiểm tra quyền và đơn vị có nhân viên phụ trách.");
    if (
      (db.rounds ?? []).some((x) => x.id === r.id) ||
      r.minimum > r.capacity ||
      r.shifts.some((x) => !db.shifts.some((s) => s.id === x && s.active !== false)) ||
      new Set(r.shifts).size !== r.shifts.length
    )
      throw Error("Kiểm tra mã, ca, số người tối thiểu và số chỗ.");
    if (
      !range(r.from, r.to).length ||
      r.deadline <= vietnam(at) ||
      r.deadline.slice(0, 10) > r.from ||
      !Number.isFinite(Date.parse(r.deadline + "+07:00"))
    )
      throw Error("Hạn phải ở tương lai, không sau ngày bắt đầu.");
    (db.rounds ??= []).unshift(r);
    return;
  }
  const r = db.rounds?.find((x) => x.id === c.id);
  if (!r) throw Error("Không tìm thấy đợt đăng ký.");
  const active = currentChoices(db, r),
    status = statusOf(db, r, at);
  if (c.action === "changeRound") {
    if (c.op !== "approve" && !canRun(db, actor, r, today)) throw Error("Bạn không quản lý đợt này.");
    if (c.op === "open" && r.state === "draft" && r.deadline > vietnam(at)) r.state = "open";
    else if (c.op === "close" && status === "Đang mở") {
      r.state = "closed";
      for (const f of active) if (f.status === "Chờ duyệt") f.stageAt = at;
    } else if (c.op === "cancel" && r.state !== "cancelled" && !active.length) r.state = "cancelled";
    else if (c.op === "remind" && status === "Đang mở")
      r.reminded = visible(db, actor)
        .filter((p) => invited(db, p, r) && !active.some((f) => f.employee === p.id))
        .map((p) => p.id);
    else if (c.op === "approve" && status === "Đã đóng" && c.ids?.length) {
      for (const id of new Set(c.ids)) {
        const f = active.find((x) => x.id === id);
        if (
          !f ||
          !canSign(f, actor, at, db.cover) ||
          !visible(db, actor).some((p) => p.id === f.employee && invited(db, p, r))
        )
          throw Error("Chỉ duyệt đăng ký đang chờ mình trong đúng phạm vi.");
        apply({ action: "approve", id, note: "Đợt " + r.name });
      }
    } else throw Error("Trạng thái đợt không cho phép thao tác này.");
    return;
  }
  const me = db.employees.find((x) => x.id === actor);
  if (!me || !invited(db, me, r) || status !== "Đang mở" || !grants(db, actor, "Đơn từ", "Thêm"))
    throw Error("Hết hạn hoặc không thuộc đối tượng đăng ký.");
  if (new Set(c.selections.map((x) => x.day)).size !== c.selections.length)
    throw Error("Chỉ chọn một ca chính mỗi ngày.");
  const mine = active.filter((f) => f.employee === actor);
  for (const f of mine)
    if (!c.selections.some((x) => x.day === f.from && x.shift === f.shift))
      apply({ action: "withdraw", id: f.id, note: "Đổi lựa chọn trước hạn" });
  for (const [i, { day, shift }] of c.selections.entries()) {
    if (mine.some((f) => f.from === day && f.shift === shift)) continue;
    if (
      !range(day, day).length ||
      day < r.from ||
      day > r.to ||
      day < today ||
      !employed(me, day) ||
      !r.shifts.includes(shift) ||
      !rulesOn(db, me, day).options.register
    )
      throw Error("Kiểm tra ngày, ca và quyền đăng ký.");
    if (
      active.filter((f) => f.employee !== actor && f.from === day && f.shift === shift).length >= r.capacity
    )
      throw Error("Ca đã hết chỗ. Chọn ca khác.");
    const why = protectedDay(db, me, day);
    if (why || db.assign[actor + "/" + day] || scheduleOn(db, me, day).locked)
      throw Error(why || "Đã gán ca riêng.");
    const id = "DK-" + actor + "-" + db.rev + "-" + i;
    apply({
      action: "request",
      form: {
        employee: actor,
        id,
        kind: "DANG_KY",
        from: day,
        to: day,
        shift,
        days: 0,
        reason: r.name,
        half: "Cả ngày",
        start: "",
        end: "",
        project: "",
        amount: 0,
        advance: 0,
        status: "Chờ duyệt",
        at,
        stageAt: at,
        step: 0,
        steps: [],
        notes: [],
      },
    });
    // Approval is unavailable until the round closes. Start the normal review clock then.
    db.forms.find((f) => f.id === id)!.stageAt = r.deadline + ":00+07:00";
    r.requests.push(id);
  }
  const preview = { ...db, assign: { ...db.assign } };
  for (const x of c.selections) preview.assign[actor + "/" + x.day] = x.shift;
  scheduleIssues(
    preview,
    me,
    c.selections.map((x) => x.day),
  );
}

import { type Book, type Command, type Employee, isLeave } from "../types";
import { grants, accessFor } from "./access";
import { annualAccount } from "./ledger";
import { roleOf, visible } from "./calendar";
import { dateAt, endMonth, period, rulesOn, vietnam } from "./schedule";
import { confirmed, plannedOT } from "./overtime-account";
function need(value: unknown, text: string): asserts value {
  if (!value) throw Error(text);
}
type Change = Extract<Command, { action: "leaveCredit" | "closeLeave" | "openingOT" }>;
export function changeAccount(db: Book, c: Change, actor: string, at: string) {
  const today = vietnam(at).slice(0, 10),
    y = +today.slice(0, 4);
  need(roleOf(actor) === "hr" && grants(db, actor, "Hồ sơ", "Sửa"), "Cần Nhân sự có quyền cập nhật.");
  if (c.action === "closeLeave") {
    const { year } = c;
    need(
      grants(db, actor, "Bảng công", "Khóa") && accessFor(db, actor).scope === "company",
      "Cần quyền chốt toàn công ty.",
    );
    need(
      Number.isInteger(year) && year >= (db.leaveYear ?? y) && year < y,
      "Chỉ chốt khi đã hết năm theo dõi.",
    );
    need(!db.annualClosures?.some((x) => x.year === year), "Năm phép đã chốt.");
    need(
      year === db.leaveYear || db.annualClosures?.some((x) => x.year === year - 1),
      "Chốt năm trước theo thứ tự.",
    );
    const first = year + "-01-01",
      last = year + "-12-31",
      next = year + 1 + "-01-01";
    need(
      !db.forms.some(
        (f) => f.from <= last && f.to >= first && (f.status === "Chờ duyệt" || f.recall?.state === "pending"),
      ),
      "Còn đơn chờ xử lý trong năm.",
    );
    const rows = db.employees
      .filter((p) => p.joined <= last)
      .map((p) => {
        const a = annualAccount(db, p, last),
          opt = rulesOn(db, p, next).leave;
        need(!a.held, "Còn phép đang giữ.");
        const carry =
          opt?.carry && (!p.left || p.left > next)
            ? Math.max(0, Math.min(opt.carryMax!, a.remaining - a.unusedCarry))
            : 0;
        return {
          employee: p.id,
          remaining: a.remaining,
          carry,
          expires: carry ? dateAt(next, opt!.carryDays! - 1) : "",
        };
      });
    (db.annualClosures ??= []).push({ year, by: actor, at, rows });
    return;
  }
  const p = visible(db, actor).find((x) => x.id === c.employee);
  need(p && c.note.trim(), "Chọn nhân viên và ghi lý do.");
  if (c.action === "leaveCredit") {
    need(
      Number.isInteger(c.year) &&
        c.year >= (db.leaveYear ?? y) &&
        c.year <= y &&
        c.year >= +p.joined.slice(0, 4) &&
        !db.annualClosures?.some((x) => x.year === c.year),
      "Chọn năm phép đang mở.",
    );
    need(
      c.delta &&
        Number.isFinite(c.delta) &&
        Math.abs(c.delta) <= 366 &&
        annualAccount(db, p, today, c.year).remaining + c.delta >= 0,
      "Số ngày điều chỉnh không hợp lệ hoặc vượt số dư.",
    );
    if (c.initial)
      need(
        c.delta > 0 &&
          !db.ledger?.some(
            (x) => x.employee === p.id && x.year === c.year && (x.delta !== 0 || x.origin === "initial"),
          ),
        "Đã có số dư hoặc phát sinh. Hãy lập bút toán điều chỉnh.",
      );
    (db.ledger ??= []).push({
      employee: p.id,
      year: c.year,
      delta: c.delta,
      by: actor,
      at,
      note: c.note.trim(),
      kind: "NGHI_PHEP",
      reason: c.initial ? "opening" : "adjustment",
      origin: c.initial ? "initial" : "adjust",
    });
    return;
  }
  const { month, minutes } = c;
  need(
    /^\d{4}-(0[1-9]|1[012])$/.test(month) &&
      month < period(today) &&
      !db.periods[month] &&
      month >= period(p.joined) &&
      (!p.left || month + "-01" < p.left),
    "Chọn tháng đã qua, trong thời gian làm việc và chưa gửi xác nhận hoặc khóa.",
  );
  need(
    Number.isInteger(minutes) && minutes > 0 && minutes <= +endMonth(month).slice(8) * 1440,
    "Kiểm tra số phút làm thêm.",
  );
  need(
    !db.priorOT?.some((x) => x.employee === p.id && x.month === month) &&
      !db.forms.some(
        (f) =>
          f.employee === p.id &&
          f.kind === "LAM_THEM" &&
          ["Đã duyệt", "Chờ duyệt"].includes(f.status) &&
          (period(f.from) === month || plannedOT(db, p, f).some((x) => period(x.day) === month)),
      ) &&
      !confirmed(db, p, today, (d) => period(d) === month).length,
    "Tháng đã có giờ hoặc đơn làm thêm.",
  );
  (db.priorOT ??= []).push({ employee: p.id, month, minutes, note: c.note.trim(), at, by: actor });
}
export const yearMonths = (year: number) =>
  Array.from({ length: 12 }, (_, i) => year + "-" + String(i + 1).padStart(2, "0"));
export function otYear(db: Book, p: Employee, year: number, today: string) {
  const parts = confirmed(db, p, today, (d) => +d.slice(0, 4) === year);
  const planned = db.forms
    .filter(
      (f) => f.employee === p.id && f.kind === "LAM_THEM" && ["Chờ duyệt", "Đã duyệt"].includes(f.status),
    )
    .flatMap((f) => plannedOT(db, p, f).map((r) => ({ ...r, request: f.id })));
  const months = yearMonths(year).map((month) => {
    const frozen = db.periods[month];
    const prior = db.priorOT?.find((x) => x.employee === p.id && x.month === month)?.minutes ?? 0;
    const rows = parts.filter((x) => period(x.day) === month);
    const required = planned.filter((x) => period(x.day) === month);
    const locked = frozen?.locked ? frozen.rows.find((x) => x.id === p.id) : undefined;
    const actual = locked ? locked.ot.reduce((s, v) => s + v, 0) : rows.reduce((s, v) => s + v.minutes, 0);
    const comp = (locked?.overtimeRows ?? rows).reduce(
      (s, v) => s + (v.benefit === "comp" ? v.minutes : 0),
      0,
    );
    const limits = rulesOn(db, p, period(today) === month ? today : endMonth(month)).overtime.limits;
    return {
      month,
      prior,
      actual,
      comp,
      rows,
      required,
      registered: required.reduce((s, v) => s + v.minutes, 0),
      limit: limits.month,
    };
  });
  const actual = months.reduce((n, m) => n + m.actual, 0),
    prior = months.reduce((n, m) => n + m.prior, 0),
    comp = months.reduce((n, m) => n + m.comp, 0);
  const limit = rulesOn(db, p, +today.slice(0, 4) === year ? today : year + "-12-31").overtime.limits.year;
  return { months, actual, prior, comp, pay: actual - comp, limit, total: actual + prior };
}
export function leaveUsage(db: Book, p: Employee, year: number, today: string, kind: string) {
  const days = db.forms
    .filter(
      (f) =>
        isLeave(f.kind) &&
        f.employee === p.id &&
        f.kind === kind &&
        ["Đã duyệt", "Chờ duyệt"].includes(f.status),
    )
    .flatMap((f) =>
      (f.leavePlan ?? [{ day: f.from, days: f.days }])
        .filter((x) => x.days && +x.day.slice(0, 4) === year && x.day <= today)
        .map((x) => ({ ...x, form: f })),
    );
  const total = (pending: boolean) =>
    days.filter((x) => (x.form.status === "Chờ duyệt") === pending).reduce((n, x) => n + x.days, 0);
  return { days, used: total(false), held: total(true) };
}

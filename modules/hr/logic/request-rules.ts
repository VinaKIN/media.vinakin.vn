import { usable, grants } from "./access";
import { ruleFor, type RequestRule, type FlowStep } from "../request-options";
import { isLeave, roles, type Employee, type Book, type Form, type Role } from "../types";
import { names, roleOf, visible } from "./calendar";
import { after, dateAt, employed, mins, period, range, rulesOn, scheduleOn, weekDay } from "./schedule";
import { requestBalance } from "./ledger";

export function mayFileFor(db: Book, actor: string, owner: Employee, kind: Form["kind"], day: string) {
  const rule = ruleFor(rulesOn(db, owner, day).requests, kind);
  return (
    actor !== owner.id &&
    owner.active &&
    employed(owner, day) &&
    rule.enabled &&
    rule.proxies.includes(actor) &&
    visible(db, actor).some((p) => p.id === owner.id)
  );
}
export function canReviewRecall(f: Form, actor: string) {
  return (
    f.status === "Đã duyệt" &&
    f.recall?.state === "pending" &&
    f.recall.reviewer === actor &&
    actor !== f.recall.by &&
    actor !== f.employee &&
    actor !== f.filedBy &&
    ["director", "manager"].includes(roleOf(actor))
  );
}
export function approvalPath(
  db: Book,
  p: Employee,
  f: Pick<Form, "filedBy" | "days" | "amount" | "from">,
  required: Role[],
  rule: RequestRule,
): FlowStep[] {
  const route: FlowStep[] = [];
  const add = (role: Role, person: string, name: string, hours: number, escalate: boolean) => {
    const member = db.employees.find((e) => e.id === person);
    const blocked =
      !member ||
      !member.active ||
      !usable(db, person, f.from) ||
      !grants(db, person, "Đơn từ", "Duyệt") ||
      !employed(member, f.from) ||
      person === p.id ||
      person === f.filedBy ||
      roleOf(person) === "employee" ||
      roleOf(person) !== role;
    route.push({ role, person, name, hours, escalate, blocked, required: route.length < required.length });
  };
  for (const role of required) add(role, names[role], roles[role], rule.hours, true);
  for (const s of rule.steps) {
    if ((s.by && roleOf(p.id) !== s.by) || f.days < (s.minDays ?? 0) || f.amount < (s.minAmount ?? 0))
      continue;
    const person =
      s.target === "direct"
        ? (p.manager ?? names.manager)
        : s.target === "unit"
          ? (db.units?.find((u) => u.id === (p.unit ?? p.org))?.head ?? "")
          : s.target === "role"
            ? names[s.role]
            : s.person;
    add(s.target === "role" ? s.role : roleOf(person), person, s.name, s.hours, s.escalate);
  }
  return route;
}

export function validateFields(rule: RequestRule, f: Form) {
  if (rule.proof === "required" && !f.proof?.trim() && !f.attachments?.length)
    throw Error("Thiếu chứng từ bắt buộc.");
  const fields = rule.fields.filter((x) => x.visible);
  if (f.fields?.some((field) => !fields.some((x) => x.label === field.label)))
    throw Error("Trường đã thay đổi. Kiểm tra lại thông tin đơn.");
  if (fields.length)
    f.fields = fields.map((field) => {
      const value = (f.fields?.find((x) => x.label === field.label)?.value ?? field.initial).trim();
      if (field.required && !value) throw Error("Cần nhập " + field.label + ".");
      return { label: field.label, value };
    });
}

const isShort = (f: Form) => ["DI_TRE", "VE_SOM", "DI_MUON_VE_SOM"].includes(f.kind);
const startWeek = (d: string) => dateAt(d, -((weekDay(d) + 6) % 7));
function cap(amount: number, max: number | null, unit: string) {
  if (max !== null && amount > max) throw Error("Vượt giới hạn " + max + " " + unit + ".");
}
export function checkRequest(db: Book, p: Employee, f: Form, today: string) {
  const { requests: o, current } = rulesOn(db, p, today);
  const rule = ruleFor(o, f.kind);
  if (!rule.enabled) throw Error("Đơn vị đang ngừng nhận loại đơn này.");
  if (rule.before !== null && f.from < dateAt(today, rule.before))
    throw Error("Cần nộp trước ít nhất " + rule.before + " ngày.");
  if (rule.after !== null && dateAt(f.from, rule.after) < today)
    throw Error("Quá hạn nộp bù " + rule.after + " ngày.");
  f.requestVersion = current.requests?.version ?? 1;
  validateFields(rule, f);
  const history = db.forms.filter(
    (x) =>
      (x.employee === p.id || (x.peer === p.id && x.exchange)) &&
      ["Chờ duyệt", "Đã duyệt"].includes(x.status),
  );
  const monthly = history.filter((x) => period(x.from) === period(f.from));
  if (
    f.kind === "NGHI_KHONG_LUONG" &&
    o.unpaid !== "allow" &&
    requestBalance(db, p, today, f.from).remaining > 0
  ) {
    if (o.unpaid === "deny") throw Error("Còn phép năm. Quy định chưa cho nghỉ không lương.");
    (f.warnings ??= []).push("Vẫn còn phép năm khi xin nghỉ không lương.");
  }
  if (isShort(f)) {
    const short = [...monthly.filter(isShort), f];
    cap(short.length, o.incidents, "lần trễ hoặc sớm trong tháng");
    cap(
      short.reduce((s, x) => s + after(mins(x.start), x.end) - mins(x.start), 0),
      o.minutes,
      "phút trễ hoặc sớm trong tháng",
    );
  }
  if (f.kind === "CAP_NHAT_CONG")
    cap(
      new Set([...monthly.filter((x) => x.kind === f.kind), f].map((x) => x.from)).size,
      o.fixes,
      "ngày cập nhật công trong tháng",
    );
  if (f.kind === "DOI_CA")
    cap(monthly.filter((x) => x.kind === f.kind).length + 1, o.swaps, "lần đổi ca trong tháng");
  if (f.kind === "TU_XA" && o.remoteDays !== null) {
    const key = o.period === "month" ? period : startWeek;
    const counts = new Map<string, number>();
    const days = new Set(
      [...history.filter((x) => x.kind === f.kind), f].flatMap((x) => range(x.from, x.to)),
    );
    for (const day of days)
      counts.set(key(day), (counts.get(key(day)) ?? 0) + scheduleOn(db, p, day).scheduled);
    for (const d of range(f.from, f.to))
      cap(
        counts.get(key(d)) ?? 0,
        o.remoteDays,
        "ngày làm từ xa trong " + (o.period === "month" ? "tháng" : "tuần"),
      );
  }
  if (!isLeave(f.kind) && f.dayOverride !== undefined) throw Error("Chỉ đơn nghỉ được điều chỉnh số ngày.");
  return rule;
}

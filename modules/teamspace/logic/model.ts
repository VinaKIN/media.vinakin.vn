import { z } from "zod";
import { directorySchema } from "./people-data";
import { exampleStaff } from "../../hr/public";

export const names = {
  people: "Thông tin nhân sự",
  workflow: "Workflow",
  payroll: "Bảng lương",
};
export type App = keyof typeof names;
export const units = { VP: "Văn phòng", CT: "Công trình", KHO: "Kho / Xưởng" };
export const shifts = {
  "": "Chờ xếp ca",
  HC: "Hành chính",
  CA_CT: "Khảo sát",
  CA_KHO: "Kho sáng",
};
export const steps = [
  "Kỹ thuật",
  "Lập báo giá",
  "Gửi báo giá",
  "Hoàn thành",
] as const;
export const intake = ["Chờ hồ sơ", "Chờ bàn giao", "Đang làm việc"] as const;
export const sources = [
  "Chấm công",
  "KPI",
  "Doanh số",
  "Sản phẩm",
  "Thu nhập khác",
  "Khấu trừ khác",
  "Tạm ứng",
] as const;
export const fold = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d");
export const dateVN = (s: string) =>
  s.slice(0, 10).split("-").reverse().join("/");
export const dayAt = (time: number) =>
  new Date(time + 7 * 3600000).toISOString().slice(0, 10);
export const cash = (n: number) => n.toLocaleString("vi-VN") + " đ";
const code = z.string().regex(/^[A-Z0-9][A-Z0-9_-]{1,23}$/);
const text = z.string().trim().min(1).max(100);
const unit = z.enum(["VP", "CT", "KHO"]);
const shift = z.enum(["HC", "CA_CT", "CA_KHO"]);
const amount = z.number().int().min(0).max(1000000000);
const progress = z.number().int().min(0).max(2);
const month = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/);
const person = z.object({
  id: code,
  name: text,
  org: unit,
  shift: shift.or(z.literal("")),
  title: text,
  joined: z.iso.date(),
  phase: progress,
});
const task = z.object({
  id: code,
  name: text,
  tech: code,
  sales: code,
  stage: z.number().int().min(0).max(3),
  due: z.iso.date(),
  area: z.number().min(0).max(100000),
  points: z.number().int().min(1).max(100),
  earned: month.optional(),
  extra: progress,
  reason: z.string().max(160),
  cancel: z.number().int().min(0).max(3),
  history: z.array(z.string().max(250)),
});
const entry = z.object({
  person: code,
  period: month,
  base: amount,
  days: z.number().int().min(0).max(31),
  sales: amount,
  product: amount,
  other: amount,
  deduct: amount,
  advance: amount,
});
const rule = z.object({
  scope: z.enum(["person", "title", "org"]),
  value: text,
  rate: z.number().int().min(0).max(100),
  point: z.number().int().min(0).max(10000000),
});
const settings = z.object({
  org: unit,
  shift,
  requireHandover: z.boolean(),
  hours: z.number().int().min(1).max(720),
  target: z.number().int().min(1).max(10000),
  approval: z.enum(["manager", "two"]),
  standard: z.number().int().min(1).max(31),
  rules: z.array(rule),
});
const slip = z.object({
  id: code,
  period: month,
  points: z.number().int(),
  fixed: z.number().int(),
  bonus: z.number().int(),
  net: z.number().int(),
  source: text,
  formula: text,
});
export const schema = z.object({
  directory: directorySchema.optional(),
  rev: z.number().int().nonnegative(),
  staff: z.array(person),
  tasks: z.array(task),
  entries: z.array(entry),
  checks: z.record(month, z.array(z.number().int().min(0).max(6))),
  closed: z.array(slip),
  config: settings,
});
export type Book = z.infer<typeof schema>;
export type Person = z.infer<typeof person>;
export type Task = z.infer<typeof task>;
export type Entry = z.infer<typeof entry>;
export type Rule = z.infer<typeof rule>;
export type Settings = Book["config"];
export function seed(today: string): Book {
  const period = today.slice(0, 7);
  const staff = exampleStaff(today).map((p, i) => ({
    ...p,
    phase: i === 10 || i === 11 ? i - 10 : 2,
  }));
  const tasks = [
    "Khảo sát mái che sân trước",
    "Đo ô cửa tầng hai",
    "Tách khối lượng mặt dựng",
    "Báo giá vách kính sảnh",
    "Phương án lam chắn nắng",
    "Gửi phương án cửa trượt",
    "Nghiệm thu bản vẽ mái kính",
  ].map((name, i) => {
    const stage = [0, 0, 0, 1, 1, 2, 3][i];
    return {
      id: "BG-00" + (i + 1),
      name,
      tech: i % 3 === 1 ? "NV000005" : "NV000001",
      sales: i % 3 === 1 ? "NV000003" : "VNK01",
      stage,
      due: dayAt(Date.parse(today) + (i - 1) * 86400000),
      area: stage ? 12 + i * 1.25 : 0,
      points: i % 2 ? 3 : 5,
      extra: 0,
      cancel: 0,
      reason: "",
      earned: stage === 3 ? period : undefined,
      history: [
        "Tạo từ báo giá BG-00" + (i + 1),
        "Bước hiện tại · " + steps[stage],
      ],
    };
  });
  return schema.parse({
    rev: 0,
    staff,
    tasks,
    entries: staff
      .filter((p) => p.phase === 2)
      .slice(0, 8)
      .map((p, i) => ({
        person: p.id,
        period,
        base: 8500000 + i * 400000,
        days: i === 2 ? 24 : 26,
        sales: i === 0 ? 850000 : 0,
        product: i === 5 ? 320000 : 0,
        other: 450000,
        deduct: 120000,
        advance: i === 1 ? 500000 : 0,
      })),
    checks: { [period]: [0, 2, 3, 4, 5] },
    closed: [],
    config: {
      org: "VP",
      shift: "HC",
      requireHandover: true,
      hours: 72,
      target: 20,
      approval: "two",
      standard: 26,
      rules: [
        { scope: "org", value: "CT", rate: 0, point: 75000 },
        { scope: "org", value: "VP", rate: 2, point: 50000 },
        { scope: "org", value: "KHO", rate: 1, point: 40000 },
      ],
    },
  });
}
export function scores(b: Book, id: string, period: string) {
  return b.tasks
    .filter((t) => t.tech === id && t.earned === period && t.cancel !== 3)
    .reduce((n, t) => n + t.points + (t.extra === 2 ? 1 : 0), 0);
}
export const locked = (b: Book, period: string) =>
  b.closed.some((s) => s.period === period);
export function pay(b: Book, e: Entry) {
  const frozen = b.closed.find(
    (s) => s.id === e.person && s.period === e.period,
  );
  if (frozen) return frozen;
  const p = b.staff.find((p) => p.id === e.person)!;
  const { rules, standard } = b.config;
  const r =
    rules.find((v) => v.scope === "person" && v.value === p.id) ??
    rules.find((v) => v.scope === "title" && v.value === p.title) ??
    rules.find((v) => v.scope === "org" && v.value === p.org);
  const points = scores(b, p.id, e.period);
  const fixed = Math.round((e.base * e.days) / standard);
  const bonus = r ? Math.round((fixed * r.rate) / 100) + points * r.point : 0;
  return {
    id: p.id,
    period: e.period,
    points,
    fixed,
    bonus,
    net: fixed + bonus + e.sales + e.product + e.other - e.deduct - e.advance,
    source: r
      ? { person: "Nhân viên", title: "Chức danh", org: "Bộ phận" }[r.scope] +
        " · " +
        r.value
      : "Chưa cấu hình",
    formula:
      e.days +
      "/" +
      standard +
      " công · " +
      (r
        ? r.rate + "% lương công + " + cash(r.point) + "/điểm"
        : "Chưa tính hiệu suất"),
  };
}
export function invalidate(b: Book, source: number, affected?: string) {
  for (const [period, checked] of Object.entries(b.checks))
    if ((!affected || affected === period) && !locked(b, period))
      b.checks[period] = checked.filter((i) => i !== source);
}
export function closePeriod(b: Book, period: string) {
  const entries = b.entries.filter((e) => e.period === period);
  if (
    locked(b, period) ||
    !entries.length ||
    !sources.every((_, i) => b.checks[period]?.includes(i))
  )
    throw Error("Cần có dữ liệu và đối soát đủ 7 nguồn.");
  const slips = entries.map((e) => pay(b, e));
  if (slips.some((s) => s.net < 0 || s.source === "Chưa cấu hình"))
    throw Error("Kiểm tra dòng âm và công thức còn thiếu trong Thiết lập.");
  b.closed.push(...slips);
}
export type Action =
  | "next"
  | "back"
  | "extra"
  | "accept"
  | "deny"
  | "cancel"
  | "approve"
  | "decline";
export function move(
  b: Book,
  id: string,
  action: Action,
  day: string,
  role: string,
  note = "",
  area = 0,
) {
  const index = b.tasks.findIndex((v) => v.id === id);
  const t = index < 0 ? undefined : structuredClone(b.tasks[index]);
  if (!t || t.cancel === 3)
    throw Error("Không tìm thấy nhiệm vụ đang hoạt động.");
  const lead = role === "manager",
    director = role === "director";
  const assigned = role === (t.stage === 0 ? t.tech : t.sales);
  if (
    (action === "next" && !assigned && !lead) ||
    (action === "cancel" && !assigned) ||
    (action === "extra" && role !== t.tech)
  )
    throw Error("Chỉ người phụ trách được thực hiện thao tác này.");
  const why = note.trim();
  if (t.cancel > 0) {
    if (
      !(t.cancel === 1 ? lead : director) ||
      !["approve", "decline"].includes(action)
    )
      throw Error("Chờ đúng cấp duyệt hủy.");
    t.cancel =
      action === "decline"
        ? 0
        : t.cancel === 1 && b.config.approval === "two"
          ? 2
          : 3;
  } else if (action === "cancel") {
    if (!why || t.stage === 3 || lead || director)
      throw Error("Nhân viên cần nêu lý do hủy trước khi hoàn tất.");
    t.cancel = 1;
  } else if (action === "next") {
    if (t.stage === 3 || director) throw Error("Không thể chuyển bước.");
    if (!t.stage) {
      if (!Number.isFinite(area) || area <= 0 || area > 100000)
        throw Error("Nhập diện tích lớn hơn 0 và tối đa 100.000 m².");
      t.area = area;
    }
    t.stage++;
    if (t.stage === 3 && !t.earned) {
      if (locked(b, day.slice(0, 7)))
        throw Error("Kỳ đã chốt, chưa thể ghi KPI.");
      t.earned = day.slice(0, 7);
      invalidate(b, 1, t.earned);
    }
  } else if (action === "back") {
    if (!lead || !why || !t.stage)
      throw Error("Quản lý cần ghi lý do làm lại.");
    t.stage = 0;
  } else if (action === "extra") {
    if (!why || t.extra || !t.earned || lead || director)
      throw Error("Nhân viên cần mô tả phần phát sinh sau nghiệm thu.");
    t.extra = 1;
    t.reason = why;
  } else if (action === "accept" || action === "deny") {
    if (!lead || t.extra !== 1)
      throw Error("Cần quản lý duyệt yêu cầu phát sinh.");
    t.extra = action === "accept" ? 2 : 0;
    if (t.extra === 2) invalidate(b, 1, t.earned);
  } else throw Error("Thao tác không hợp lệ.");
  if (
    t.earned &&
    locked(b, t.earned) &&
    (t.cancel === 3 || ["extra", "accept"].includes(action))
  )
    throw Error("Kỳ đã khóa, cần lập điều chỉnh riêng.");
  if (t.cancel === 3 && t.earned) invalidate(b, 1, t.earned);
  const verb = {
    next: "Chuyển → " + steps[t.stage],
    back: "Làm lại",
    extra: "Đề nghị phát sinh",
    accept: "Duyệt +1 điểm",
    deny: "Từ chối phát sinh",
    cancel: "Đề nghị hủy",
    approve: "Duyệt hủy",
    decline: "Từ chối hủy",
  }[action];
  t.history.push(
    dateVN(day) +
      " · " +
      (lead ? "Quản lý" : director ? "Giám đốc" : "Nhân viên") +
      " · " +
      verb +
      (why ? " · " + why : ""),
  );
  b.tasks[index] = task.parse(t);
}

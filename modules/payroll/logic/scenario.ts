import { z } from "zod";
import { seedBook, freshTemplate, reference } from "../run/book";
import { compute, check, amount, total } from "../run/calculator";
import { employee, emptyInput, money, input, type Cycle } from "../run/model";
import { decimal, parseFormula, round } from "./formula";
import { fold, initial, type Item } from "./catalog";

const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_Đ-]{1,40}$/);
const line = z
  .string()
  .trim()
  .min(1)
  .max(65)
  .regex(/^[^=+@-]/);
const member = employee.pick({
  id: true,
  name: true,
  unit: true,
  job: true,
  salary: true,
  base: true,
});
const time = z.strictObject({
  id: code,
  lot: code,
  month: z.literal("2026-12"),
  standard: z.number().int().min(1).max(31),
  days: input.shape.days,
  locked: z.boolean(),
});
const sale = z.strictObject({
  id: code,
  order: code,
  brand: line,
  group: z.enum(["B2B", "B2C"]),
  net: money,
  gross: money,
  delivered: z.boolean(),
  approved: z.boolean(),
  cancel: z.enum(["Không", "Chờ duyệt", "Đã duyệt"]),
  paidOut: money,
  share: z.number().int().positive().max(100),
  sharedApproved: z.boolean(),
});
const receipt = z.strictObject({
  ref: code,
  order: code,
  value: money,
  confirmed: z.boolean(),
});
const task = z.strictObject({
  id: code,
  work: code,
  origin: code,
  points: z.number().int().min(0).max(1000),
  approved: z.boolean(),
  extra: z.boolean(),
});
export const sources = {
  staff: member,
  time,
  sales: sale,
  receipts: receipt,
  tasks: task,
};
export type Source = keyof typeof sources;
export const packSchema = z.strictObject({
  staff: z.array(member).min(1).max(100),
  time: z.array(time).max(100),
  sales: z.array(sale).max(500),
  receipts: z.array(receipt).max(500),
  tasks: z.array(task).max(500),
});
export type Pack = z.infer<typeof packSchema>;
export type Sale = Pack["sales"][number];
export type Rules = {
  rate: number;
  rates: Record<string, number>;
  formulas: Record<string, string>;
  starts?: Record<string, string>;
};
export const baseRules: Rules = {
  rate: 150,
  rates: {},
  formulas: { all: "=DIEM_KPI*10000" },
};
export const sourceLabels: Record<Source, string> = {
  staff: "Nhân sự",
  time: "Chấm công",
  sales: "CRM Kinh doanh",
  receipts: "Kế toán",
  tasks: "Workflow",
};
export const formatRate = (bp: number) =>
  (bp / 100).toLocaleString("vi-VN", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }) + "%";
export const formatCash = (n: number) => n.toLocaleString("vi-VN");
export const signCash = (n: number) => (n > 0 ? "+" : "") + formatCash(n);
export function samplePack(): Pack {
  let i = 0;
  const staff = seedBook(() => "m" + ++i)
    .people.slice(0, 3)
    .map(({ id, name, unit, job, salary, base }) => ({
      id,
      name,
      unit,
      job,
      salary,
      base,
    }));
  const sales: Sale[] = [],
    receipts: Pack["receipts"] = [],
    tasks: Pack["tasks"] = [];
  staff.forEach(({ id }, k) => {
    const origin = "CV-" + (k + 1);
    tasks.push(
      {
        id,
        work: origin,
        origin,
        points: 80 - k * 10,
        extra: false,
        approved: true,
      },
      {
        id,
        work: origin + "-R",
        origin,
        points: 80,
        extra: false,
        approved: true,
      },
      {
        id,
        work: origin + "-PS",
        origin,
        points: 10,
        extra: true,
        approved: k !== 2,
      },
    );
    [
      [80, 60, 12],
      [53, 37, 8],
      [40, 30, 5],
    ][k].forEach((v, j) => {
      const order = "DH-" + (21 + k) + (j + 1),
        net = v * 1000000,
        gross = net + v * 100000;
      sales.push({
        id,
        order,
        brand: ["Dòng A", "Dòng B", "Dòng A"][j],
        group: j === 1 ? "B2C" : "B2B",
        net,
        gross,
        delivered: true,
        approved: true,
        cancel:
          j !== 2
            ? "Không"
            : k === 0
              ? "Đã duyệt"
              : k === 2
                ? "Chờ duyệt"
                : "Không",
        paidOut: j === 2 && k === 0 ? 180000 : 0,
        share: 100,
        sharedApproved: true,
      });
      receipts.push({
        order,
        ref: "PT-" + order.slice(3),
        value: gross,
        confirmed: !(j === 2 && k === 1),
      });
    });
  });
  return {
    staff,
    sales,
    receipts,
    tasks,
    time: staff.map(({ id }, i) => ({
      id,
      lot: "CC-12",
      month: "2026-12",
      standard: 26,
      days: i === 1 ? 25 : 26,
      locked: true,
    })),
  };
}
function unique(list: string[], message: string) {
  check(list.length === new Set(list).size, message);
}
export function checkPack(pack: Pack) {
  check(
    packSchema.safeParse(pack).success,
    "Có trường sai kiểu, sai kỳ hoặc vượt giới hạn.",
  );
  unique(
    pack.staff.map((e) => e.id),
    "Trùng mã nhân viên.",
  );
  unique(
    pack.time.map((e) => e.id),
    "Trùng dòng chấm công.",
  );
  unique(
    pack.receipts.map((e) => e.ref),
    "Trùng mã phiếu thu.",
  );
  unique(
    pack.tasks.map((e) => e.work),
    "Trùng mã công việc.",
  );
  unique(
    pack.sales.map((e) => e.order + "|" + e.id),
    "Trùng đơn hàng của cùng nhân viên.",
  );
  const ids = new Set(pack.staff.map((e) => e.id));
  check(
    [...pack.time, ...pack.sales, ...pack.tasks].every((e) => ids.has(e.id)),
    "Mã nhân viên không khớp hồ sơ.",
  );
  check(
    pack.time.every((t) => t.days <= t.standard),
    "Số công vượt công chuẩn.",
  );
  for (const r of pack.receipts)
    check(
      pack.sales.some((o) => o.order === r.order),
      "Phiếu thu không khớp đơn hàng.",
    );
  for (const t of pack.tasks)
    check(
      pack.tasks.some(
        (o) =>
          o.work === t.origin &&
          o.origin === o.work &&
          !o.extra &&
          o.id === t.id,
      ),
      "Thiếu công việc gốc của đúng nhân viên.",
    );
  for (const s of pack.sales) {
    check(s.gross >= s.net && s.net > 0, "Kiểm tra tiền trước và sau VAT.");
    const same = pack.sales.filter((o) => o.order === s.order);
    check(
      same.length <= 2 && total(same.map((o) => o.share)) === 100,
      "Tổng chia của mỗi đơn phải là 100% cho tối đa hai người.",
    );
    check(
      same.every(
        (o) =>
          o.net === s.net &&
          o.gross === s.gross &&
          o.cancel === s.cancel &&
          o.delivered === s.delivered &&
          o.approved === s.approved &&
          o.group === s.group &&
          o.brand === s.brand &&
          o.sharedApproved === s.sharedApproved,
      ),
      "Thông tin chung của đơn chia không khớp.",
    );
  }
}
export function evaluateKpi(formula: string, inputs: Record<string, number>) {
  const parsed = parseFormula(formula);
  for (const name of parsed.codes)
    check(Object.hasOwn(inputs, name), "Chưa có dữ liệu cho " + name);
  const n = round(parsed.run((code) => decimal(String(inputs[code]))));
  check(
    n.n >= 0n && n.n <= 99999999999n,
    "Tiền hiệu suất phải từ 0 đến giới hạn bản thử.",
  );
  return Number(n.n);
}
const allocate = (n: number, percent: number, denominator: number) =>
  Number(round({ n: BigInt(n) * BigInt(percent), d: BigInt(denominator) }).n);
export function rateKey(s: Sale) {
  return "brand:" + s.brand + "|" + s.group;
}
export function orderTrace(pack: Pack, s: Sale, rules: Rules) {
  const payments = pack.receipts.filter((r) => r.order === s.order);
  const confirmed = total(
    payments.filter((r) => r.confirmed).map((r) => r.value),
  );
  const recorded =
    s.delivered &&
    s.approved &&
    s.cancel !== "Đã duyệt" &&
    (s.share === 100 || s.sharedApproved);
  const reason =
    s.cancel === "Đã duyệt"
      ? "Đã duyệt hủy"
      : s.cancel === "Chờ duyệt"
        ? "Chờ duyệt hủy"
        : !s.delivered
          ? "Chưa giao đủ"
          : !s.approved
            ? "Chưa duyệt doanh số"
            : s.share !== 100 && !s.sharedApproved
              ? "Chờ duyệt chia"
              : confirmed < s.gross
                ? "Chưa xác nhận thu đủ"
                : s.paidOut
                  ? "Đã chi trước đó"
                  : "Đủ điều kiện";
  const rate =
    rules.rates[rateKey(s)] ??
    rules.rates["job:" + pack.staff.find((e) => e.id === s.id)?.job] ??
    rules.rates["group:" + s.group] ??
    rules.rate;
  check(
    Number.isInteger(rate) && rate >= 0 && rate <= 10000,
    "Kiểm tra tỷ lệ hoa hồng.",
  );
  const eligible = reason === "Đủ điều kiện";
  const share = allocate(s.net, s.share, 100);
  return {
    ...s,
    reason,
    rate,
    confirmed,
    payments,
    sales: recorded ? share : 0,
    eligible: eligible ? share : 0,
    commission: eligible ? allocate(s.net, s.share * rate, 1000000) : 0,
    adjustment: s.cancel === "Đã duyệt" ? s.paidOut : 0,
  };
}
export function taskTrace(tasks: Pack["tasks"]) {
  const seen = new Set<string>();
  return [...tasks]
    .sort((a, b) => Number(a.work !== a.origin) - Number(b.work !== b.origin))
    .map((t) => {
      const k = t.extra ? t.work : t.origin;
      const counted = t.approved && !seen.has(k);
      if (counted) seen.add(k);
      return {
        ...t,
        counted,
        reason: !t.approved
          ? "Chờ duyệt"
          : !counted
            ? "Đã tính việc gốc"
            : t.extra
              ? "Phát sinh được duyệt"
              : "Tính một lần",
      };
    });
}
export function scopeKeys(e: Pack["staff"][number]) {
  return ["id:" + e.id, "job:" + e.job, "unit:" + e.unit, "all"];
}
export function scenario(
  pack: Pack,
  rules: Rules,
  items: Item[] = initial().items,
) {
  checkPack(pack);
  const rows = pack.staff.map((person) => {
    const { id } = person;
    const orders = pack.sales
      .filter((s) => s.id === id)
      .map((s) => orderTrace(pack, s, rules));
    const tasks = taskTrace(pack.tasks.filter((t) => t.id === id));
    const time = pack.time.find((t) => t.id === id);
    const points = total(tasks.filter((t) => t.counted).map((t) => t.points));
    const sales = total(orders.map((o) => o.sales));
    const eligible = total(orders.map((o) => o.eligible));
    const commission = total(orders.map((o) => o.commission));
    const adjustment = total(orders.map((o) => o.adjustment));
    const key = scopeKeys(person).find(
      (k) =>
        Object.hasOwn(rules.formulas, k) &&
        (!rules.starts?.[k] || rules.starts[k] <= "2026-12-31"),
    );
    const formula = key ? rules.formulas[key] : "";
    const issues: string[] = [];
    if (!time?.locked) issues.push(time ? "Công chưa khóa" : "Thiếu công");
    if (!formula) issues.push("Chưa cấu hình KPI");
    const days = time?.days ?? 0;
    let kpi = 0;
    if (!issues.length)
      try {
        kpi = evaluateKpi(formula, {
          DIEM_KPI: points,
          SO_CONG: days,
          CONG_CHUAN: time!.standard,
          LUONG_CO_BAN: person.salary,
          DOANH_SO: sales,
          HOA_HONG: commission,
        });
      } catch (e) {
        issues.push((e as Error).message);
      }
    const subject = {
      ...person,
      insured: true,
      active: true,
      tax: "Lũy tiến" as const,
      dependents: 0,
      contract: "Chính thức" as const,
      email: "",
      grade: 1,
      target: 0,
    };
    const line = { ...emptyInput(id), days, sales, commission, kpi };
    const result = issues.length
      ? undefined
      : compute(
          subject,
          line,
          time!.standard,
          reference,
          freshTemplate(0, "T1"),
          items,
        );
    if (result?.issue) issues.push(result.issue);
    const alerts = [
      ...issues,
      ...orders
        .filter((o) => o.reason !== "Đủ điều kiện")
        .map((o) => o.order + " · " + o.reason),
      ...tasks.filter((t) => !t.counted).map((t) => t.work + " · " + t.reason),
    ];
    return {
      person,
      orders,
      tasks,
      time,
      points,
      formula,
      since: key ? (rules.starts?.[key] ?? "2026-12-01") : undefined,
      key,
      commission,
      sales,
      eligible,
      kpi,
      adjustment,
      issues,
      alerts,
      result: issues.length ? undefined : result,
    };
  });
  return {
    rows,
    valid: rows.every((r) => r.result),
    eligible: total(rows.map((r) => r.eligible)),
    commission: total(rows.map((r) => r.commission)),
    adjustment: total(rows.map((r) => r.adjustment)),
    alerts: rows.flatMap((r) =>
      r.alerts.map((message) => ({ id: r.person.id, message })),
    ),
  };
}
export type Scenario = ReturnType<typeof scenario>;
export type PersonView = Scenario["rows"][number];
export function cycleFrom(view: Scenario): Cycle {
  check(view.valid, "Thiếu dữ liệu hợp lệ để đối chiếu.");
  let id = 0;
  const c = seedBook(() => "s" + ++id).periods[0];
  const rows = view.rows.map((r) => r.result!);
  return {
    ...c,
    rows,
    inputs: rows.map((r) => r.input),
    staff: rows.map((r) => r.employee),
  };
}
export function netChange(before: PersonView, after: PersonView) {
  return before.result && after.result
    ? amount(after.result.net - before.result.net)
    : undefined;
}
export function labelScope(k: string) {
  return k === "all"
    ? "Tất cả"
    : k
        .replace(/^id:/, "Nhân viên · ")
        .replace(/^job:/, "Chức danh · ")
        .replace(/^unit:/, "Đơn vị · ")
        .replace(/^brand:/, "")
        .replace(/^group:/, "Nhóm · ")
        .replace("|", " · ");
}
export const matchKey = (x: string) => fold(x).replace(/[^a-z0-9]/g, "");

/** Sổ ngày công chỉ dành cho ba hồ sơ minh họa. Lô người dùng tải lên không có chi tiết này. */
export function demoShifts(id: string) {
  const person = samplePack().time.find((t) => t.id === id);
  if (!person) return [];
  return Array.from({ length: 31 }, (_, i) => {
    const day = i + 1,
      off = new Date(Date.UTC(2026, 11, day)).getUTCDay() === 0 || day === 26;
    const absent = day === 16 && person.days < 26;
    return {
      date: String(day).padStart(2, "0") + "/12",
      shift: off
        ? "Nghỉ theo lịch"
        : absent
          ? "Nghỉ không lương"
          : day === 12
            ? "Ca chiều"
            : "Ca hành chính",
      clock:
        off || absent
          ? "—"
          : day === 12
            ? "13:00 – 21:00"
            : day === 3
              ? "08:07 – 17:00"
              : day === 14
                ? "08:00 – 16:55"
                : "08:00 – 17:00",
      note:
        day === 3
          ? "Muộn 7 phút · ĐC-03 đã duyệt"
          : day === 14
            ? "Về sớm 5 phút · ĐC-14 chờ duyệt"
            : absent
              ? "Đơn NP-16 đã duyệt"
              : "",
      credit: off || absent ? 0 : 1,
    };
  });
}
export function corrections(view: Scenario) {
  return view.rows.flatMap((r) =>
    r.orders
      .filter((o) => o.adjustment > 0)
      .map((o) => ({
        id: r.person.id,
        order: o.order,
        key: ["2026-12", r.person.id, o.order].join("/"),
        amount: o.adjustment,
        period: "2027-01",
        state: "Chờ duyệt",
      })),
  );
}

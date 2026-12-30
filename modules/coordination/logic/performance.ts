import { z } from "zod";
import type { Goal, Model } from "./model";

const text = z.string().trim().min(1).max(150);
const positive = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const v = Date.parse(s);
    return Number.isFinite(v) && new Date(v).toISOString().slice(0, 10) === s;
  });
export const periodSchema = z.strictObject({
  id: text,
  name: text,
  start: date,
  end: date,
  asOf: date,
  kind: z.enum(["Tuần", "Tháng", "Quý", "Năm", "Tùy chỉnh"]),
  locked: z.boolean(),
});
export type Period = z.infer<typeof periodSchema>;
export const first: Period = {
  id: "2026-12",
  name: "Tháng 12/2026",
  kind: "Tháng",
  start: "2026-12-01",
  end: "2026-12-31",
  asOf: "2026-12-28",
  locked: false,
};
export const dimensions = [
  "Công ty",
  "Phòng ban",
  "Showroom",
  "Thương hiệu",
  "Đại lý",
  "Cá nhân",
] as const;
export const modes = ["Thuận", "Nghịch", "Theo bậc", "Công thức"] as const;
export const criteria = z.strictObject({
  mode: z.enum(modes),
  expression: z.string().trim().max(220),
  target: positive,
  weight: positive.max(100),
  threshold: positive.max(200),
});
export type Rule = z.infer<typeof criteria>;
export const meta = {
  cycle: text.default(first.id),
  lineage: z.string().max(150).default(""),
  axis: z.enum(dimensions).default("Cá nhân"),
  scope: z.string().trim().max(100).default(""),
  partners: z.array(text).max(12).default([]),
  requires: z.array(text).max(30).default([]),
  split: z.boolean().default(false),
  self: z.string().max(500).default(""),
  mode: z.enum(modes).default("Thuận"),
  expression: z.string().max(220).default(""),
  source: z.string().max(120).default(""),
  measured: z.boolean().default(false),
};
export const proposalSchema = z.strictObject({
  id: text,
  goal: text,
  user: z.number().int().nonnegative(),
  at: text,
  reason: z.string().trim().min(1).max(500),
  active: date,
  before: criteria,
  after: criteria,
  state: z.enum(["Nháp", "Chờ duyệt", "Từ chối", "Đã duyệt", "Áp dụng"]),
  signature: z.string().max(500).default(""),
});
export type Proposal = z.infer<typeof proposalSchema>;
export const journalSchema = z.strictObject({
  user: z.number().int(),
  entries: z.array(
    z.object({ id: text, base: z.number().int(), measured: z.boolean() }),
  ),
  version: positive,
});
export const ruleOf = (m: Model, g: Goal): Rule => ({
  mode: g.mode,
  expression: g.expression,
  weight: g.weight,
  target: g.target,
  threshold: m.rules.find((x) => x.goal === g.id)?.threshold ?? 100,
});
export const periodOf = (m: Model, id?: string | null) =>
  m.periods.find((x) => x.id === id) ?? m.periods[0];
export const span = (s: string, e: string) =>
  Math.round((Date.parse(e) - Date.parse(s)) / 86400000) + 1;
export const pace = (p: Period) => span(p.start, p.asOf) / span(p.start, p.end);
export function endDate(kind: Period["kind"], start: string) {
  const x = new Date(start);
  if (!Number.isFinite(x.valueOf())) return "";
  if (kind === "Tuần") x.setUTCDate(x.getUTCDate() + 6);
  else {
    const d = x.getUTCDate();
    x.setUTCMonth(
      x.getUTCMonth() + (kind === "Năm" ? 12 : kind === "Quý" ? 3 : 1),
      1,
    );
    const y = new Date(x);
    y.setUTCMonth(y.getUTCMonth() + 1, 0);
    x.setUTCDate(Math.min(d - 1, y.getUTCDate()));
  }
  return x.toISOString().slice(0, 10);
}
function requireValue(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
// Chỉ đọc biểu thức số và các biến được phép. Không thực thi mã từ trường nhập.
export function calculate(source: string, fields: Record<string, number>) {
  const tokens =
    source.toUpperCase().match(/\d+(?:\.\d+)?|[A-Z]+|[^\s]/g) ?? [];
  requireValue(
    source.length <= 220 && tokens.length > 0 && tokens.length <= 120,
    "Công thức trống hoặc quá dài.",
  );
  let i = 0;
  function take(v: string) {
    if (tokens[i] === v) {
      i++;
      return true;
    }
    return false;
  }
  function need(v: string) {
    requireValue(take(v), "Thiếu dấu " + v);
  }
  function primary(): number {
    if (take("-")) return -primary();
    if (take("(")) {
      const n = sum();
      need(")");
      return n;
    }
    const token = tokens[i++];
    if (token === "MIN" || token === "MAX") {
      need("(");
      const a = sum();
      need(",");
      const b = sum();
      need(")");
      return token === "MAX" ? Math.max(a, b) : Math.min(a, b);
    }
    if (Object.hasOwn(fields, token)) return fields[token];
    requireValue(
      token && /^\d/.test(token),
      "Chỉ dùng biến X, T, W, M, phép tính, MIN và MAX.",
    );
    return Number(token);
  }
  function product() {
    let n = primary();
    while (i < tokens.length) {
      if (take("*")) n *= primary();
      else if (take("/")) {
        const v = primary();
        requireValue(v !== 0, "Không thể chia cho 0.");
        n /= v;
      } else break;
    }
    return n;
  }
  function sum() {
    let n = product();
    while (i < tokens.length) {
      if (take("+")) n += product();
      else if (take("-")) n -= product();
      else break;
    }
    return n;
  }
  const result = sum();
  requireValue(
    i === tokens.length &&
      Number.isFinite(result) &&
      result >= 0 &&
      result <= Number.MAX_SAFE_INTEGER,
    "Kiểm tra dấu phép tính hoặc kết quả âm, quá lớn.",
  );
  return result;
}
export function evaluateRule(
  r: Pick<Rule, "mode" | "expression" | "target" | "weight">,
  value: number,
  milestone: number,
) {
  requireValue(
    r.target > 0 && r.weight > 0,
    "Đích và trọng số phải lớn hơn 0.",
  );
  if (r.mode === "Nghịch")
    return Math.round((100 * r.target) / Math.max(value, r.target));
  if (r.mode === "Công thức")
    return Math.round(
      calculate(r.expression, {
        X: value,
        T: r.target,
        W: r.weight,
        M: milestone,
      }),
    );
  if (r.mode === "Theo bậc") {
    const stages = r.expression.split(";").map((s) => s.trim().split(":"));
    let prev = -1,
      result = 0;
    for (const pair of stages) {
      requireValue(
        pair.length === 2 &&
          pair.every((s) => /^\d{1,5}$/.test(s.trim())) &&
          Number(pair[0]) > prev,
        "Nhập các bậc tăng dần, ví dụ 0:0;80:70;100:100.",
      );
      const [step, points] = pair.map(Number);
      if (prev === -1) requireValue(step === 0, "Bậc đầu phải bắt đầu từ 0.");
      if ((100 * value) / r.target >= step) result = points;
      prev = step;
    }
    return result;
  }
  return Math.round((100 * value) / r.target);
}
export function allocate(total: number, parts: number[]) {
  const sum = parts.reduce((a, b) => a + b, 0);
  requireValue(
    parts.length >= 2 &&
      parts.every((n) => Number.isInteger(n) && n > 0 && n <= 100) &&
      sum === 100,
    "Cần tối thiểu hai phần với tổng tỷ lệ bằng 100%.",
  );
  const units = parts.map((n) => Math.floor((total * n) / 100)),
    order = parts
      .map((n, i) => ({ i, rest: (total * n) % 100 }))
      .sort((a, b) => b.rest - a.rest);
  const extra = total - units.reduce((a, b) => a + b, 0);
  for (let i = 0; i < extra; i++) units[order[i].i]++;
  requireValue(
    units.every((n) => n > 0),
    "Đích quá nhỏ để chia. Mỗi phần phải nhận tối thiểu 1 đơn vị.",
  );
  return units;
}
export function checkGraph(m: Model) {
  const visited = new Set<string>(),
    path = new Set<string>(),
    index = new Map(m.goals.map((g) => [g.id, g]));
  function visit(g: Goal) {
    requireValue(
      !path.has(g.id),
      "Không thể tạo vòng lặp giữa mục tiêu và điều kiện phụ thuộc.",
    );
    if (visited.has(g.id)) return;
    path.add(g.id);
    for (const id of g.requires) {
      const dep = index.get(id);
      requireValue(
        dep && dep.cycle === g.cycle,
        "Mục tiêu phụ thuộc phải cùng kỳ.",
      );
      visit(dep);
    }
    for (const child of m.goals.filter((x) => x.parent === g.id)) visit(child);
    path.delete(g.id);
    visited.add(g.id);
  }
  for (const g of m.goals) visit(g);
}
export const catalog = [
  [
    "Kinh doanh",
    "Nhân viên kinh doanh",
    "Doanh số đã giao đủ và duyệt",
    "đ",
    "Thuận",
    "CRM · Doanh số đã duyệt",
  ],
  [
    "Kinh doanh",
    "Quản lý kinh doanh",
    "Công nợ quá hạn",
    "đ",
    "Nghịch",
    "Kế toán · Công nợ",
  ],
  [
    "Kinh doanh",
    "Nhân viên kinh doanh",
    "Lượt thăm đúng tuyến",
    "lượt",
    "Thuận",
    "CRM · Tuyến bán hàng",
  ],
  [
    "Marketing",
    "Chuyên viên quảng cáo",
    "Chi phí mỗi khách đủ chuẩn",
    "đ",
    "Nghịch",
    "Marketing · Chiến dịch",
  ],
  [
    "Marketing",
    "Tư vấn viên",
    "Lead đủ điều kiện",
    "khách",
    "Thuận",
    "Marketing · Lead",
  ],
  ["Kho", "Thủ kho", "Đơn xuất đúng hạn", "đơn", "Thuận", "Kho · Phiếu xuất"],
  [
    "Kho",
    "Điều phối giao hàng",
    "Đơn giao đúng hẹn",
    "đơn",
    "Thuận",
    "Kho · Giao hàng",
  ],
  [
    "Kế toán",
    "Kế toán công nợ",
    "Đối soát đúng hạn",
    "hồ sơ",
    "Thuận",
    "Kế toán · Chứng từ",
  ],
  [
    "Mua hàng",
    "Chuyên viên mua hàng",
    "Lô hàng về đúng lịch",
    "lô",
    "Thuận",
    "Kho · Nhập hàng",
  ],
  [
    "Kỹ thuật",
    "Kỹ thuật viên",
    "Bóc tách đúng hạn",
    "hồ sơ",
    "Thuận",
    "Workflow · Kỹ thuật",
  ],
  [
    "Kỹ thuật",
    "Kỹ thuật viên",
    "Số lần làm lại",
    "lần",
    "Nghịch",
    "Workflow · Chất lượng",
  ],
  [
    "Vận hành",
    "Điều phối viên",
    "Bàn giao công trình",
    "công trình",
    "Thuận",
    "Workflow · Nghiệm thu",
  ],
  [
    "Nhân sự",
    "Chuyên viên nhân sự",
    "Hồ sơ nhân sự đầy đủ",
    "hồ sơ",
    "Thuận",
    "Nhân sự · Hồ sơ",
  ],
] as const;

export const demoPeriod = "VINAKIN-Q4";
export const sampleOrders = [
  {
    id: "DH-M01",
    client: "Đại lý M01",
    date: "05/10/2026",
    value: 420000000,
    delivered: true,
    approved: true,
  },
  {
    id: "DH-M02",
    client: "Công trình M02",
    date: "16/11/2026",
    value: 630000000,
    delivered: true,
    approved: true,
  },
  {
    id: "DH-M03",
    client: "Showroom M03",
    date: "21/12/2026",
    value: 380000000,
    delivered: true,
    approved: true,
  },
  {
    id: "TL-M02",
    client: "Trả một phần DH-M02",
    date: "24/12/2026",
    value: -30000000,
    delivered: true,
    approved: true,
  },
  {
    id: "DH-M04",
    client: "Đại lý M04",
    date: "25/12/2026",
    value: 94000000,
    delivered: false,
    approved: true,
  },
  {
    id: "DH-M05",
    client: "Công trình M05",
    date: "27/12/2026",
    value: 125000000,
    delivered: true,
    approved: false,
  },
];
export const salesSample = sampleOrders.reduce(
  (s, x) => s + (x.delivered && x.approved ? x.value : 0),
  0,
);

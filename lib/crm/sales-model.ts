import { z } from "zod";
import type { Position } from "../group/model";
export type Role = Position;
export const warehouses = ["Hà Nội", "Đà Nẵng", "TP.HCM"];
export const steps = [
  "Tiếp nhận",
  "Kiểm tra ban đầu",
  "Phương án kỹ thuật",
  "Kiểm tra tồn kho",
  "Lập báo giá",
  "Gửi báo giá",
  "Chốt sale",
  "Hợp đồng",
  "Đơn đặt hàng",
  "Theo dõi đơn hàng",
];
export const reasons = [
  "Giá",
  "Tồn kho/tiến độ",
  "Kỹ thuật",
  "Đối thủ",
  "Khách dừng",
  "Khác",
];
export const buyers = ["Đại lý", "Nhà thầu", "Chủ đầu tư", "Doanh nghiệp"];
export const industries = [
  "Phân phối cửa và phụ kiện",
  "Thi công nhôm kính",
  "Xây dựng",
  "Thiết kế nội thất",
  "Bất động sản",
  "Khác",
];
export const legalForms = ["Công ty", "Hộ kinh doanh", "Cá nhân"];
export const scales = [
  "Dưới 3 tỷ/năm",
  "3 đến 50 tỷ/năm",
  "50 đến 200 tỷ/năm",
  "Trên 200 tỷ/năm",
];
export const payTerms = [
  "Thanh toán trước khi giao",
  "Đặt cọc 30%, còn lại khi giao",
  "Trả sau khi giao, theo số ngày nợ",
];
export const tagColors = ["Đỏ", "Vàng", "Xanh lá", "Xanh dương"];
export const tasks = ["Nhiệm vụ", "Lịch hẹn", "Cuộc gọi", "Đi tuyến"];
export const states = [
  "Nháp",
  "Chờ duyệt",
  "Đã duyệt",
  "Đã gửi",
  "Đồng ý",
  "Từ chối",
  "Trả lại",
];
export const kinds = [
  "customer",
  "contact",
  "deal",
  "quote",
  "order",
  "activity",
  "product",
  "category",
  "policy",
  "movement",
  "config",
  "return",
  "refund",
  "invoice",
  "warranty",
  "care",
  "stockout",
  "purchase",
  "lead",
  "note",
] as const;
export type Kind = (typeof kinds)[number];
// An activity still to be done: neither finished nor cancelled.
export const isOpenTask = (r: { status: string }) =>
  r.status !== "Hoàn thành" && r.status !== "Đã hủy";
const money = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const pct = z.number().min(0).max(100).multipleOf(0.01);
const text = z.string().trim().max(4000);
const date = z.iso.date();
const part = z.object({ sku: text.min(1), qty: z.number().positive() });
export const lineSchema = part.extend({
  qty: z.number().positive().max(1e6),
  price: money,
  base: money,
  list: money,
  vat: pct,
  discount: pct.default(0),
  width: money.default(0),
  height: money.default(0),
  minimum: money.default(0),
  why: text.default(""),
  policy: text.default(""),
  parts: z.array(part).default([]),
  delivered: z.number().nonnegative().default(0),
});
export type Line = z.infer<typeof lineSchema>;
export const roles = z.enum(["director", "manager", "sale", "dealer"]);
const prices = z.object({
  from: date,
  price: money,
  dealer: money.optional(),
  builder: money.optional(),
  project: money.optional(),
});
const receipt = z.object({
  date,
  amount: money.positive(),
  void: text.optional(),
});
const schedule = z.object({ date, amount: money.positive() });
const item = z.object({
  index: z.number().int().nonnegative(),
  qty: z.number().positive().max(1e6),
  value: money.default(0),
  condition: z.enum(["Còn bán được", "Hàng lỗi"]).default("Còn bán được"),
});
export type Item = z.infer<typeof item>;
const tier = z.object({ manager: pct.nullable(), director: pct.nullable() });
const actor = roles.exclude(["dealer"]);
export const entity = z.strictObject({
  kind: z.enum(kinds),
  id: text.min(1),
  name: text.min(1),
  rep: text.default(""),
  status: text.default(""),
  date,
  active: z.boolean().default(true),
  customer: text.optional(),
  deal: text.optional(),
  quote: text.optional(),
  order: text.optional(),
  note: text.optional(),
  creator: actor.optional(),
  sender: actor.optional(),
  reason: text.optional(),
  group: text.optional(),
  city: text.optional(),
  source: text.optional(),
  address: text.optional(),
  phone: text.optional(),
  email: z.union([z.email(), z.literal("")]).optional(),
  taxId: text.optional(),
  shortName: text.optional(),
  industry: text.optional(),
  legal: text.optional(),
  scale: text.optional(),
  shipping: text.optional(),
  credit: money.optional(),
  days: money.optional(),
  main: z.boolean().optional(),
  job: text.optional(),
  channel: text.optional(),
  birthday: text.optional(),
  contact: text.optional(),
  step: z.number().int().min(1).max(10).optional(),
  amount: money.optional(),
  entered: date.optional(),
  next: date.optional(),
  verification: text.optional(),
  proposal: text.optional(),
  stockCheck: z.boolean().optional(),
  feedback: text.optional(),
  rival: text.optional(),
  priority: money.optional(),
  repeat: text.optional(),
  time: text.optional(),
  result: text.optional(),
  points: text.optional(),
  from: date.optional(),
  until: date.optional(),
  due: date.optional(),
  eta: date.optional(),
  recorded: date.optional(),
  reservation: money.optional(),
  recognition: text.optional(),
  requested: actor.optional(),
  receiver: text.optional(),
  warehouse: text.optional(),
  to: text.optional(),
  sku: text.optional(),
  qty: z.number().optional(),
  lines: z.array(lineSchema).optional(),
  discount: pct.optional(),
  version: money.optional(),
  series: text.optional(),
  sent: date.optional(),
  response: date.optional(),
  limits: tier.optional(),
  approval: z.array(actor).optional(),
  approved: z.array(actor).optional(),
  payments: z.array(receipt).optional(),
  schedule: z.array(schedule).optional(),
  shipments: z
    .array(
      z.object({
        date,
        index: money,
        qty: z.number().positive(),
        code: text.optional(),
        months: money.optional(),
      }),
    )
    .optional(),
  // Effects of approved after-sales documents, written in the same transaction
  // so every money and stock formula can read the order alone.
  returns: z
    .array(
      z.object({
        id: text,
        date,
        amount: money,
        booked: z.boolean(),
        items: z.array(z.object({ index: money, value: money })),
      }),
    )
    .optional(),
  refunds: z
    .array(z.object({ id: text, date, amount: money.positive() }))
    .optional(),
  restock: z
    .array(
      z.object({ sku: text, qty: z.number().positive(), defect: z.boolean() }),
    )
    .optional(),
  items: z.array(item).optional(),
  shipment: text.optional(),
  team: text.optional(),
  approver: actor.optional(),
  handled: date.optional(),
  invoiceNo: text.optional(),
  invoiceDate: date.optional(),
  adjust: z.boolean().optional(),
  respond: date.optional(),
  score: z.number().int().min(1).max(5).optional(),
  service: z.object({ respond: money, resolve: money }).optional(),
  zalo: text.optional(),
  org: text.optional(),
  external: text.optional(),
  mergedInto: text.optional(),
  target: text.optional(),
  pinned: z.boolean().optional(),
  docType: text.optional(),
  docVersion: text.optional(),
  link: text.optional(),
  duration: money.optional(),
  location: text.optional(),
  end: text.optional(),
  attendees: text.optional(),
  progress: z.number().int().min(0).max(100).optional(),
  allDay: z.boolean().optional(),
  tags: z.array(text).optional(),
  followers: z.array(actor).optional(),
  parent: text.optional(),
  unit: text.optional(),
  brand: text.optional(),
  origin: text.optional(),
  color: text.optional(),
  spec: text.optional(),
  nature: z.enum(["Hàng hóa", "Combo", "Dịch vụ"]).optional(),
  convert: text.optional(),
  ratio: z.number().positive().optional(),
  length: money.optional(),
  width: money.optional(),
  height: money.optional(),
  radius: money.optional(),
  weight: z.number().nonnegative().optional(),
  density: z.number().nonnegative().optional(),
  mode: text.optional(),
  minimum: money.optional(),
  prices: z.array(prices).optional(),
  tax: pct.optional(),
  minStock: money.optional(),
  warranty: money.optional(),
  terms: text.optional(),
  keywords: text.optional(),
  description: text.optional(),
  parts: z.array(part).optional(),
  threshold: money.optional(),
  minQty: money.optional(),
  odds: z.array(pct).length(10).optional(),
  deadlines: z.array(money.positive()).length(10).optional(),
  goals: z.array(money).length(12).optional(),
  // Monthly targets by person; without them the company target is shared out.
  repGoals: z.record(text, z.array(money).length(12)).optional(),
});
export type Row = z.infer<typeof entity>;
export type DB = Record<string, Row>;
export const logSchema = z.object({
  at: z.iso.datetime(),
  role: roles,
  action: text,
  id: text,
  reason: text,
  before: z.string(),
  after: z.string(),
});
export type Log = z.infer<typeof logSchema>;
export const changes = z.strictObject({
  rows: z.record(z.string(), entity),
  log: z.array(logSchema),
  revision: money,
});
export type Changes = z.infer<typeof changes>;
export const empty = (): Changes => ({ rows: {}, log: [], revision: 0 });
export const salesKey = "vk.crm.demo.sales.v1";
export function list(db: DB, kind: Kind) {
  return Object.values(db).filter((r) => r.kind === kind);
}
export const idFor = (prefix: string, n: number, width = 3) =>
  prefix + String(n).padStart(width, "0");

export const salesBrands = ["CMECH", "ROMADIO", "GERTIO", "CIVRO", "WINBOSS"];

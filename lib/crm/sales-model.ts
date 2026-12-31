import { z } from "zod";
import type { Position } from "../group/model";
import { forms, purposes, sources } from "../web/contract";
import {
  extraValues,
  listKeys,
  settingFields,
} from "../../modules/settings/public";
export type Role = Position;
export const warehouses = ["Hà Nội", "Đà Nẵng", "TP.HCM"];
// Đà Nẵng is a showroom (Q04): old records may name it, new ones may not.
export const stockRooms = warehouses.filter((w) => w !== "Đà Nẵng");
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
  "site",
  "dossier",
  "request",
  "event",
  "lot",
  "closing",
  "notice",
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
  // A gift is a line cut by 100 %, so it still counts towards approval.
  gift: z.boolean().optional(),
  note: text.max(300).optional(),
  // Length of one bar in mm: qty then counts bars and the line sells metres.
  bar: money.optional(),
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
  proof: text.min(1).optional(),
  proofTotal: money.positive().optional(),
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
// How far over the limit (%) and how late (days) a manager may still accept (Q61).
const creditTier = z.object({ over: pct.nullable(), late: money.nullable() });
// Goods leave the warehouse once accounting agrees to the seller's request (Q60).
const release = z.object({
  state: z.enum(["Chờ duyệt xuất", "Đã duyệt xuất", "Trả lại"]),
  by: actor.or(z.literal("finance")),
  date,
  reason: text.optional(),
});
// Money a seller says has arrived. It counts only once accounting agrees (Q62).
const claim = z.object({
  date,
  amount: money.positive(),
  by: actor,
  proof: text.min(1),
  proofTotal: money.positive().optional(),
  state: z.enum(["Chờ Kế toán", "Đã xác nhận", "Trả lại"]),
  reason: text.optional(),
});
const moment = z.iso.datetime({ offset: true });
const source = z.enum(sources);
const rank = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);
const levels = z.tuple([money, money, money]);
// What a website sent about one person. The contract in lib/web checks it first.
const webLead = z.object({
  source,
  submission: text.min(1),
  form: z.enum(forms),
  received: moment,
  responded: moment.optional(),
  party: text.optional(),
  topic: text.optional(),
  building: text.optional(),
  door: text.optional(),
  systems: z.array(text).optional(),
  bestTime: text.optional(),
  visit: z.object({ date, slot: text, people: money }).optional(),
  project: text.optional(),
  area: z.number().positive().optional(),
  // A reference only. CRM never keeps the drawing or a public address of it.
  file: z.object({ ref: text, type: text, expires: moment }).optional(),
  page: text.optional(),
  campaign: text.optional(),
});
const consentEntry = z.object({
  purpose: z.enum(purposes),
  granted: z.boolean(),
  at: moment,
  notice: text.default(""),
});
const dossier = z.object({
  source,
  code: text.min(1),
  dealer: text.min(1),
  // Empty while the value the website sent (raw) has no standard stage yet.
  stage: text,
  raw: text,
  revision: money.positive(),
  since: moment,
  updated: moment,
  url: z.url({ protocol: /^https$/ }),
  value: money.nullable(),
  groups: z.array(text).default([]),
  deliverables: z.array(text).default([]),
  approach: text.optional(),
  pending: money.default(0),
});
const webEvent = z.object({
  source,
  uuid: text,
  type: text,
  occurred: moment,
  received: moment,
  result: z.enum(["Đã nhận", "Trùng", "Đến muộn", "Chờ đối chiếu", "Lỗi"]),
  code: text.default(""),
  body: z.string().max(40000).default(""),
});
const project = z.object({
  investor: text.default(""),
  ownerPhone: text.default(""),
  architect: text.default(""),
  contractor: text.default(""),
  dealer: text.default(""),
  // Who may follow the site, and until when.
  from: date,
  until: date,
  // The manager's answer when two parties follow the same site.
  verdict: z.object({ keep: z.boolean(), reason: text, date }).optional(),
});
export const dealerStates = ["Đang hợp tác", "Tạm dừng"] as const;
const dealerProfile = z.object({
  code: text,
  area: text,
  joined: date,
  state: z.enum(dealerStates).default("Đang hợp tác"),
  accounts: z.array(z.object({ source, ref: text.min(1) })).default([]),
});
const intake = z.object({
  minutes: money.positive(),
  start: money,
  end: money.max(1440),
  days: z.array(z.number().int().min(0).max(6)).min(1),
  areas: z.record(text, z.array(text)),
  leadMonths: money.positive(),
  eraseDays: money.positive(),
  // Shares out leads typed in or imported without an owner as well.
  manual: z.boolean().optional(),
  stages: z.record(text, z.record(text, text)).default({}),
});
export const rankScopes = [
  "Gộp mọi thương hiệu",
  "Tách theo thương hiệu",
] as const;
const tiers = z.object({
  scope: z.enum(rankScopes),
  grace: money.max(365),
  growth: pct,
  active: z.number().int().min(1).max(3),
  // Largest share of the ranked revenue that rank-keeping goods may fill.
  share: pct.nullable(),
  apply: z.boolean(),
  history: z.array(z.object({ from: date, levels })).min(1),
  perks: z.tuple([text, text, text]),
});
const pickList = z
  .array(z.object({ name: text.min(1).max(120), off: z.boolean().optional() }))
  .max(200);
// One run of the spreadsheet import, kept so it can be taken back.
const importRun = z.object({
  id: text.min(1),
  at: z.iso.datetime(),
  by: actor,
  what: text,
  file: text.max(160),
  created: z.array(text),
  updated: z.array(text),
  failed: money.default(0),
  undone: date.optional(),
  kept: z.array(text).optional(),
  words: money.optional(),
});
export type ImportRun = z.infer<typeof importRun>;
const stationery = z.object({
  name: text, address: text, taxId: text, phone: text, email: text,
  bank: text, footer: text, logo: z.boolean().optional(),
  logoVersion: z.number().int().positive().optional(),
  profile: z.object({
    short: text, business: text, founded: text, registration: text,
    issued: text, place: text, representative: text, title: text,
    city: text, district: text, ward: text, fax: text, website: text,
  }).optional(),
});
// Fixed labels on the illustrative site plan. Never device coordinates.
export const customerPins = ["Cổng chính", "Showroom", "Kho giao nhận"] as const;
export const entity = z.strictObject({
  customerPin: z.enum(customerPins).optional(),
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
  creditApproval: z
    .object({
      by: z.enum(["manager", "director"]),
      at: z.iso.datetime(),
      reason: text.min(1),
      current: money,
      projected: money,
      orderTotal: money.optional(),
      overdue: money,
      limit: money.optional(),
    })
    .optional(),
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
  creditTier: creditTier.optional(),
  cancelRequest: z.object({
    version: money.positive(),
    by: z.enum(["sale", "manager"]),
    at: moment,
    reason: text.min(1),
    state: z.enum(["Chờ duyệt", "Đã duyệt", "Trả lại"]),
    reviewer: z.enum(["manager", "director"]).optional(),
    reviewedAt: moment.optional(),
    response: text.optional(),
  }).optional(),
  release: release.optional(),
  approval: z.array(actor).optional(),
  approved: z.array(actor).optional(),
  payments: z.array(receipt).optional(),
  claims: z.array(claim).optional(),
  schedule: z.array(schedule).optional(),
  scheduleOffsets: z.array(z.object({
    index: money, paidBefore: money, returnedBefore: money,
  })).optional(),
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
  assignedSaleId: text.optional(),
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
  web: webLead.optional(),
  consents: z.array(consentEntry).optional(),
  erase: z.object({ asked: date, due: date }).optional(),
  dossier: dossier.optional(),
  event: webEvent.optional(),
  // The site a deal, order or web dossier belongs to.
  site: text.optional(),
  project: project.optional(),
  dealer: dealerProfile.optional(),
  inlet: z
    .object({ source, ref: text, received: moment, sale: text.optional() })
    .optional(),
  cargo: z
    .array(
      z.object({
        sku: text.min(1),
        qty: z.number().positive().max(1e6),
        received: z.number().nonnegative().default(0),
      }),
    )
    .optional(),
  etas: z
    .array(z.object({ at: date, from: date, to: date, reason: text }))
    .optional(),
  levels: levels.optional(),
  ranks: z
    .array(
      z.object({
        customer: text,
        brand: text.default(""),
        revenue: z.number().int(),
        before: rank,
        rank,
        // A lower rank waits until this day.
        from: date.optional(),
      }),
    )
    .optional(),
  rank: rank.optional(),
  // Goods a dealer may order on its own to keep a rank.
  keep: z.boolean().optional(),
  intake: intake.optional(),
  tiers: tiers.optional(),
  lists: z.partialRecord(z.enum(listKeys), pickList).optional(),
  company: stationery.optional(),
  // Preserve the letterhead of documents issued before versioning began.
  originalCompany: stationery.nullable().optional(),
  companyVersion: money.optional(),
  imports: z.array(importRun).max(30).optional(),
  phone2: text.optional(),
  // The day the goods of a confirmed order stop being held without question.
  holdUntil: date.optional(),
  website: text.optional(),
  billing: text.optional(),
  invoiceEmail: text.optional(),
  noCall: z.boolean().optional(),
  noEmail: z.boolean().optional(),
  delivery: text.optional(),
  freight: text.optional(),
  inside: text.optional(),
  freightFee: money.optional(),
  leadTime: text.optional(),
  place: text.optional(),
  issued: date.optional(),
  deadline: date.optional(),
  plan: z.array(schedule).max(12).optional(),
  ward: text.optional(),
  showroom: text.optional(),
  founded: date.optional(),
  brands: z.array(text).optional(),
  places: z
    .array(
      z.object({
        name: text.default(""),
        phone: text.default(""),
        address: text.default(""),
        ward: text.default(""),
        city: text.default(""),
        main: z.boolean().optional(),
      }),
    )
    .max(5)
    .optional(),
  salute: text.optional(),
  position: text.optional(),
  campaign: text.optional(),
  interest: text.optional(),
  party: text.optional(),
  building: text.optional(),
  system: text.optional(),
  size: z.number().nonnegative().optional(),
  budget: money.optional(),
  timing: text.optional(),
  agreed: z.boolean().optional(),
  outcome: text.optional(),
  bar: money.optional(),
  image: text.optional(),
  code: text.optional(),
  rankOrder: money.optional(),
  // Movements written together share the number of their slip.
  slip: text.optional(),
  paper: text.optional(),
  extra: extraValues.optional(),
  // In the bin since a day; `gone` means deleted for good and only the code is
  // kept, so that it is never given out again.
  deleted: z.object({ at: date, by: actor, with: text.optional() }).optional(),
  gone: z.boolean().optional(),
  ...settingFields,
});
export type Row = z.infer<typeof entity>;
export type DB = Record<string, Row>;
export const logSchema = z.object({
  at: z.iso.datetime(),
  role: roles.or(z.enum(["finance", "warehouse"])),
  action: text,
  id: text,
  reason: text,
  before: z.string(),
  after: z.string(),
});
export type Log = z.infer<typeof logSchema>;
export type OrderActor = Log["role"];
export const changes = z.strictObject({
  rows: z.record(z.string(), entity),
  log: z.array(logSchema),
  revision: money,
});
export type Changes = z.infer<typeof changes>;
export const empty = (): Changes => ({ rows: {}, log: [], revision: 0 });
export const salesKey = "vk.crm.demo.sales.v1";
// Records in the bin are nowhere: not counted, found, reported or exported.
export function list(db: DB, kind: Kind) {
  return Object.values(db).filter((r) => r.kind === kind && !r.deleted);
}
export const live = (db: DB): DB =>
  Object.values(db).some((r) => r.deleted)
    ? Object.fromEntries(Object.entries(db).filter(([, r]) => !r.deleted))
    : db;
export const idFor = (prefix: string, n: number, width = 3) =>
  prefix + String(n).padStart(width, "0");

export const salesBrands = ["CMECH", "ROMADIO", "GERTIO", "CIVRO", "WINBOSS"];

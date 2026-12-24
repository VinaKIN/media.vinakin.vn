// Hợp đồng giữa API /api/web và màn hình live. Chỉ phụ thuộc Zod.
import { z } from "zod";
import { purposes } from "./contract";
import { stages, type Stage } from "./rules";

export const leadStates = ["new", "contacting", "qualified", "converted", "rejected"] as const;
export const requestStates = ["open", "accepted", "rejected"] as const;
export const eventStates = ["applied", "repeat", "late", "pending", "failed"] as const;
const stage = z.enum(stages.map((s) => s.id) as [Stage, ...Stage[]]);
const id = z.uuid();
const version = z.number().int().positive().max(2147483646);
const reason = z.string().trim().min(1).max(500);
export const personKinds = ["lead", "request", "customer"] as const;
export const erasureKinds = [...personKinds, "drawing", "failure"] as const;
export const erasureStates = ["open", "done", "refused"] as const;
const person = z.enum(personKinds);
const optional = (max: number) => z.string().trim().max(max);

export const webCommand = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("lead.status"),
    id,
    version,
    status: z.enum(["contacting", "qualified", "rejected"]),
    reason: reason.optional(),
  }),
  // Khách đã có người phụ trách thì chuyển đi phải có lý do.
  z.strictObject({ op: z.literal("lead.assign"), id, version, assignee: id, reason: reason.optional() }),
  // Thiếu cả customer lẫn create mà có hồ sơ khớp thì API trả 409 để người dùng chọn.
  z.strictObject({
    op: z.literal("lead.convert"),
    id,
    version,
    customer: id.optional(),
    create: z.literal(true).optional(),
  }),
  z.strictObject({
    op: z.literal("lead.consent"),
    id,
    purpose: z.enum(purposes),
    granted: z.boolean(),
    reason,
  }),
  z.strictObject({
    op: z.literal("request.accept"),
    id,
    version,
    customer: id.optional(),
    assignee: id.optional(),
  }),
  z.strictObject({ op: z.literal("request.reject"), id, version, reason }),
  z.strictObject({ op: z.literal("dossier.link"), id, version, dealer: id }),
  z.strictObject({ op: z.literal("dossier.stage"), id, version, stage }),
  z.strictObject({ op: z.literal("dossier.deal"), id, version, deal: id }),
  z.strictObject({ op: z.literal("event.retry"), id }),
  // Tìm bằng POST để tên và số điện thoại không nằm trên địa chỉ trang.
  z.strictObject({ op: z.literal("privacy.find"), text: z.string().trim().min(3).max(160) }),
  z.strictObject({
    op: z.literal("privacy.correct"),
    kind: person,
    id,
    version,
    // Với yêu cầu đại lý, đây là tên người liên hệ.
    name: z.string().trim().min(1).max(160),
    phone: optional(30).refine((v) => !v || (/^\+?[\d\s().-]+$/.test(v) && v.replace(/\D/g, "").length >= 9)),
    email: z.union([z.literal(""), z.email().max(254)]),
    province: optional(80),
  }),
  z.strictObject({
    op: z.literal("privacy.consent"),
    kind: z.enum(["request", "customer"]).default("customer"),
    id,
    purpose: z.enum(purposes),
    granted: z.boolean(),
    reason,
  }),
  z.strictObject({ op: z.literal("privacy.request"), kind: person, id, reason }),
  // checked: người duyệt xác nhận đã xem đơn hàng và công nợ của khách.
  z.strictObject({
    op: z.literal("privacy.decide"),
    id,
    version,
    approve: z.boolean(),
    checked: z.boolean().optional(),
    answer: optional(500).optional(),
  }),
  z.strictObject({
    op: z.literal("privacy.expire"),
    items: z.array(z.strictObject({ kind: z.enum(erasureKinds), id })).min(1).max(100),
  }),
]);
export type WebCommand = z.infer<typeof webCommand>;

const limit = z.coerce.number().int().min(1).max(100).default(25);
const before = z.coerce.number().int().positive().optional();
const text = z.string().trim().min(1).max(80).optional();
export const webQuery = z.discriminatedUnion("view", [
  z.strictObject({ view: z.literal("me") }),
  z.strictObject({
    view: z.literal("leads"),
    status: z.enum(leadStates).optional(),
    source: text,
    form: text,
    province: text,
    holder: z.union([id, z.literal("none")]).optional(),
    overdue: z.literal("1").optional(),
    limit,
    before,
  }),
  z.strictObject({ view: z.literal("lead"), id }),
  z.strictObject({ view: z.literal("dossier"), id }),
  z.strictObject({
    view: z.literal("dossiers"),
    state: z.enum(["pending", "linked"]).optional(),
    source: text,
    limit,
    before,
  }),
  z.strictObject({
    view: z.literal("requests"),
    status: z.enum(requestStates).optional(),
    limit,
    before,
  }),
  z.strictObject({ view: z.literal("request"), id }),
  z.strictObject({ view: z.literal("dealers"), limit, before }),
  z.strictObject({ view: z.literal("channels") }),
  z.strictObject({
    view: z.literal("events"),
    state: z.enum(eventStates).optional(),
    source: text,
    limit,
    before,
  }),
  z.strictObject({ view: z.literal("person"), kind: person, id }),
  z.strictObject({
    view: z.literal("erasures"),
    status: z.enum(erasureStates).optional(),
    limit,
    before,
  }),
  z.strictObject({ view: z.literal("due") }),
]);
export type WebQuery = z.infer<typeof webQuery>;

const at = z.iso.datetime();
const some = z.string().nullable();
export const rightKeys = [
  "lead.read",
  "lead.update",
  "lead.transfer",
  "dossier.read",
  "dossier.update",
  "dossier.approve",
  "dealer.read",
  "dealer.approve",
  "request.read",
  "request.approve",
  "event.read",
  "event.replay",
  "privacy.read",
  "privacy.update",
  "privacy.approve",
] as const;
export const meView = z.object({
  position: z.enum(["director", "manager", "sale"]),
  rights: z.array(z.enum(rightKeys)),
  staff: z.array(z.object({ actor: id, label: some })),
});
export const leadRow = z.object({
  id,
  version,
  source: z.string(),
  form: z.string(),
  name: z.string(),
  phone_raw: z.string(),
  email: some,
  province: some,
  message: some,
  party: some,
  detail: z.record(z.string(), z.unknown()),
  received_at: at,
  respond_by: at,
  replied_at: at.nullable(),
  status: z.enum(leadStates),
  reason: some,
  assignee: id.nullable(),
  customer: id.nullable(),
  deal: id.nullable(),
  /** false: đã rút đồng ý liên hệ; null: chưa từng hỏi. */
  contact: z.boolean().nullable(),
  overdue: z.boolean(),
  matches: z.number().int(),
});
const match = z.object({ customer: id.nullable(), label: some, code: some });
const consentRow = z.object({
  purpose: z.enum(purposes),
  granted: z.boolean(),
  at,
  note: some,
  notice_id: some,
  by_staff: z.boolean(),
});
export const leadView = z.object({
  lead: leadRow,
  consents: z.array(consentRow),
  matches: z.array(match),
});
export const dossierRow = z.object({
  id,
  version,
  source: z.string(),
  dossier_code: z.string(),
  dealer_ref: z.string(),
  stage_raw: z.string(),
  stage: stage.nullable(),
  stage_since: at,
  est_value_vnd: z.number().nullable(),
  updated_at: at,
  revision: z.number().int(),
  dossier_url: z.string(),
  project_name: some,
  province: some,
  brand: some,
  pending_approvals: z.number().int(),
  dealer: id.nullable(),
  dealer_name: some,
  deal: id.nullable(),
});
export const requestRow = z.object({
  id,
  version,
  source: z.string(),
  company: z.string(),
  contact: z.string(),
  phone_raw: z.string(),
  email: some,
  province: some,
  note: some,
  sale_email: some,
  received_at: at,
  status: z.enum(requestStates),
  reason: some,
  dealer: id.nullable(),
  /** false: người này không muốn được liên hệ; null: chưa từng hỏi. */
  may_contact: z.boolean().nullable(),
});
export const requestView = z.object({ request: requestRow, matches: z.array(match) });
export const dealerRow = z.object({
  id,
  customer: id,
  name: some,
  code: some,
  province: some,
  status: z.enum(["active", "paused"]),
  joined: z.string(),
  accounts: z.array(z.object({ source: z.string(), ref: z.string() })),
});
export const channelsView = z.object({
  channels: z.array(
    z.object({
      source: z.string(),
      enabled: z.boolean(),
      received: z.number().int(),
      late: z.number().int(),
      duplicates: z.number().int(),
      conflicts: z.number().int(),
      failed: z.number().int(),
      waiting: z.number().int(),
      last: at.nullable(),
    }),
  ),
});
export const eventRow = z.object({
  id,
  source: z.string(),
  type: z.string(),
  ref: z.string(),
  received_at: at,
  outcome: z.enum(eventStates),
  code: some,
  /** Còn giữ nội dung và xử lý lại được. */
  open: z.boolean(),
  attempts: z.number().int().nullable(),
});
export const foundView = z.object({
  rows: z.array(
    z.object({ kind: person, id, label: z.string(), code: some, at: at.nullable(), erased: z.boolean() }),
  ),
  /** Còn kết quả chưa hiện: cần gõ rõ hơn. */
  more: z.boolean(),
});
const erasure = z.object({
  id,
  version,
  kind: z.enum(erasureKinds),
  subject: id,
  origin: z.enum(["person", "retention"]),
  reason: some,
  requested_at: at,
  due_at: at,
  status: z.enum(erasureStates),
  decided_at: at.nullable(),
  answer: some,
});
export const erasureRow = erasure.extend({ label: some, late: z.boolean() });
const formData = z.object({
  id,
  source: z.string(),
  form: z.string(),
  received_at: at,
  name: z.string(),
  phone_raw: z.string(),
  email: some,
  province: some,
  party: some,
  message: some,
  detail: z.record(z.string(), z.unknown()),
});
/** Mọi thứ CRM đang giữ về một người. */
export const personView = z.object({
  kind: person,
  id,
  version,
  name: z.string(),
  contact_name: some,
  phone_raw: some,
  email: some,
  province: some,
  code: some,
  origin: some,
  note: some,
  sale_email: some,
  erased_at: at.nullable(),
  /** Phiếu đã chuyển thành khách thì sửa và xóa ở hồ sơ khách. */
  customer: id.nullable(),
  editable: z.boolean(),
  erasable: z.boolean(),
  forms: z.array(formData),
  accounts: z.array(z.object({ source: z.string(), ref: z.string() })),
  consents: z.array(consentRow),
  erasures: z.array(erasure),
});
export const dueView = z.object({
  lead_months: z.number().int(),
  drawing_days: z.number().int(),
  erase_days: z.number().int(),
  total: z.number().int(),
  rows: z.array(z.object({ kind: z.enum(erasureKinds), subject: id, label: z.string(), since: at, due: at })),
});
export const page = <T extends z.ZodType>(row: T) =>
  z.object({ rows: z.array(row), next: z.number().int().nullable() });
export type LeadRow = z.infer<typeof leadRow>;
export type DossierRow = z.infer<typeof dossierRow>;
export type RequestRow = z.infer<typeof requestRow>;
export type DealerRow = z.infer<typeof dealerRow>;
export type EventRow = z.infer<typeof eventRow>;
export type ErasureRow = z.infer<typeof erasureRow>;

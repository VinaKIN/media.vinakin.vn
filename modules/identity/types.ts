// Người dùng, vai trò, phiên. Chỉ có kiểu và schema, dùng được ở cả trình duyệt và máy chủ.
import { z } from "zod";

export const positions = ["director", "manager", "sale", "accountant", "warehouse", "admin"] as const;
export type Position = (typeof positions)[number];
export const positionNames: Record<Position, string> = {
  director: "Giám đốc",
  manager: "Quản lý Kinh doanh",
  sale: "Sale",
  accountant: "Kế toán",
  warehouse: "Kho",
  admin: "Quản trị",
};

export const me = z.object({
  name: z.string(),
  role: z.enum(positions),
  roles: z.array(z.enum(positions)),
  confirmed: z.boolean(),
  factor: z.boolean(),
  fresh: z.boolean(),
});
export type Me = z.infer<typeof me>;

const moment = z.coerce.date().transform((d) => d.toISOString());
export const device = z.object({
  sid: z.uuid(),
  device: z.string(),
  created: moment,
  seen: moment,
  here: z.boolean(),
});
export type Device = z.infer<typeof device>;

const assignment = z.strictObject({ role: z.enum(positions), team: z.uuid().nullable() });
export const person = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  kind: z.enum(["staff", "admin"]),
  showroom: z.string().nullable(),
  status: z.enum(["active", "locked", "left"]),
  linked: z.boolean(),
  invitation: z.enum(["queued", "sending", "sent", "failed"]).nullish(),
  factor: z.boolean(),
  leaves_at: moment.nullable(),
  roles: z.array(assignment),
  version: z.number().int(),
  mine: z.boolean(),
});
export type Person = z.infer<typeof person>;
export const team = z.object({ id: z.uuid(), name: z.string() });
export type Team = z.infer<typeof team>;

const text = (max: number) => z.string().trim().min(1).max(max);
const target = { id: z.uuid(), version: z.number().int().positive() };
export const peopleCommand = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("invite"), ...target }),
  z.strictObject({ op: z.literal("team"), name: text(80) }),
  z.strictObject({
    op: z.literal("save"),
    id: z.uuid().nullable(),
    version: z.number().int().positive().nullable(),
    name: text(120),
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    kind: z.enum(["staff", "admin"]),
    showroom: z.string().trim().max(80),
    leaves: z.iso.datetime({ offset: true }).nullable(),
    roles: z.array(assignment).min(1).max(5),
  }),
  z.strictObject({ op: z.literal("holiday"), day: z.iso.date(), off: z.boolean() }),
  z.strictObject({ op: z.literal("state"), ...target, status: z.enum(["active", "locked", "left"]), reason: text(200) }),
  z.strictObject({ op: z.literal("reset"), ...target, what: z.enum(["factor", "google"]), reason: text(200) }),
]);
export type PeopleCommand = z.infer<typeof peopleCommand>;

// Việc chờ duyệt và ủy quyền.
export const kinds = ["people", "quote", "order", "release"] as const;
export type Kind = (typeof kinds)[number];
export const kindNames: Record<Kind, string> = { people: "Người dùng", quote: "Báo giá", order: "Đơn hàng", release: "Xuất kho" };
const role = z.object({ role: z.enum(positions), team: z.string().nullable() });
export type Role = z.infer<typeof role>;
export const approvalItem = z.object({
  id: z.uuid(),
  kind: z.enum(kinds),
  title: z.string(),
  step: z.number().int(),
  steps: z.number().int(),
  role: z.enum(positions),
  requester: z.string().nullable(),
  created: moment,
  due: moment,
  mode: z.enum(["own", "delegate", "escalated"]),
  behalf: z.string().nullable(),
  body: z
    .object({
      op: z.enum(["save", "google", "return"]),
      mail: z.string(),
      roles: z.array(role).nullable(),
      why: z.string().optional(),
      before: z.object({ name: z.string(), mail: z.string(), roles: z.array(role).nullable() }).nullable(),
    })
    .nullable(),
});
export type ApprovalItem = z.infer<typeof approvalItem>;
export const work = z.object({
  role: z.enum(positions),
  now: moment,
  inbox: z.array(approvalItem),
  sent: z.array(
    z.object({
      id: z.uuid(),
      kind: z.enum(kinds),
      title: z.string(),
      status: z.enum(["open", "approved", "rejected", "void"]),
      role: z.enum(positions),
      created: moment,
      reason: z.string().nullable(),
    }),
  ),
  delegations: z.array(
    z.object({
      id: z.uuid(),
      mine: z.boolean(),
      person: z.string(),
      role: z.enum(positions),
      kinds: z.array(z.enum(kinds)),
      starts: moment,
      ends: moment,
      reason: z.string(),
    }),
  ),
  choices: z.array(z.object({ id: z.uuid(), name: z.string(), email: z.string() })),
});
export type Work = z.infer<typeof work>;
export const workCommand = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("decide"), id: z.uuid(), step: z.number().int().positive(), accept: z.boolean(), reason: z.string().trim().max(500) }),
  z.strictObject({ op: z.literal("withdraw"), id: z.uuid() }),
  z.strictObject({
    op: z.literal("delegate"),
    to: z.uuid(),
    kinds: z.array(z.enum(kinds)).min(1).max(3),
    starts: z.iso.datetime({ offset: true }),
    ends: z.iso.datetime({ offset: true }),
    reason: text(200),
  }),
  z.strictObject({ op: z.literal("stop"), id: z.uuid() }),
]);
export type WorkCommand = z.infer<typeof workCommand>;
export const waiting = z.array(z.object({ role: z.enum(positions), n: z.number().int() }));
export type Waiting = z.infer<typeof waiting>;

// Người dùng, vai trò, phiên. Chỉ có kiểu và schema, dùng được ở cả trình duyệt và máy chủ.
import { z } from "zod";

export const positions = ["director", "manager", "sale", "admin"] as const;
export type Position = (typeof positions)[number];
export const positionNames: Record<Position, string> = {
  director: "Giám đốc",
  manager: "Quản lý Kinh doanh",
  sale: "Sale",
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
    roles: z.array(assignment).min(1).max(3),
  }),
  z.strictObject({ op: z.literal("state"), ...target, status: z.enum(["active", "locked", "left"]), reason: text(200) }),
  z.strictObject({ op: z.literal("reset"), ...target, what: z.enum(["factor", "google"]), reason: text(200) }),
]);
export type PeopleCommand = z.infer<typeof peopleCommand>;

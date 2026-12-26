import { z } from "zod";

const code = z
  .string()
  .trim()
  .regex(/^[A-Z0-9_-]{1,24}$/);
const name = z.string().trim().min(1).max(90);
const minutes = z.int().min(0).max(720);
const flag = (value: boolean) => z.boolean().default(value);
const column = z.strictObject({
  id: z.string().regex(/^[A-Za-z][a-zA-Z0-9_]{0,30}$/),
  label: name,
  visible: z.boolean(),
  formula: z.string().max(180).optional(),
});
export type Column = z.infer<typeof column>;
export type Sheet = "summary" | "detail";
const scope = z.strictObject({ units: z.array(name), people: z.array(name) });
export const extras = ["qr", "document", "review", "wifi", "face"] as const;
export type Extra = (typeof extras)[number];
export const OptionsSchema = z.strictObject({
  register: flag(true),
  detail: flag(true),
  roster: flag(true),
  remoteMode: z.enum(["gps", "review"]).default("gps"),
  refresh: flag(true),
  refreshAt: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .default("18:00"),
  trip: z.enum(["both", "request"]).default("both"),
  partialShift: z.enum(["minutes", "half"]).default("minutes"),
  workedHoliday: z.enum(["work", "both", "remaining"]).default("work"),
  paidHoliday: flag(false),
  minRest: flag(false),
  restHours: z.number().min(1).max(24).default(12),
  restMode: z.enum(["warn", "block"]).default("warn"),
  remind: flag(false),
  before: minutes.default(15),
  after: minutes.default(10),
  channel: z.enum(["bell", "chat"]).default("bell"),
  notifyShift: flag(false),
  flex: flag(false),
  flexMinutes: minutes.default(30),
  standard: z.enum(["calendar", "manual"]).default("calendar"),
  excludeHolidays: flag(true),
  partialMonth: z.enum(["actual", "fixed"]).default("actual"),
  warnStandard: flag(true),
  targets: z
    .array(
      z.strictObject({
        by: z.enum(["unit", "title", "workplace", "labor", "employee"]),
        key: name,
        days: z.number().min(0.5).max(31),
      }),
    )
    .default([]),
  autoCreate: flag(true),
  layouts: z.partialRecord(z.enum(["detail", "summary"]), z.array(column).max(35)).default({}),
  machines: z
    .array(
      z.strictObject({
        id: code,
        name,
        brand: name,
        site: name,
        active: z.boolean(),
        codes: z.array(z.strictObject({ code, employee: z.string().max(24) })),
      }),
    )
    .default([]),
  web: flag(true),
  phone: flag(true),
  methods: z.partialRecord(z.enum(extras), scope).default({}),
  combine: z.enum(["all", "any"]).default("all"),
  failure: z.enum(["review", "block"]).default("review"),
  qrCodes: z
    .array(z.strictObject({ site: name, token: name, expires: z.iso.date(), revoked: z.boolean() }))
    .default([]),
  tablet: flag(false),
  tabletSite: z.string().max(90).default(""),
});
export type Options = z.infer<typeof OptionsSchema>;

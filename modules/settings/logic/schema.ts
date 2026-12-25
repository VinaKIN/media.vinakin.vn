// Shapes of everything the settings centre stores. All of it is optional, so a
// copy saved before these settings existed still opens.
import { z } from "zod";

const text = z.string().trim().max(4000);
const word = text.min(1).max(120);
const count = z.number().int().nonnegative().max(1e9);
const day = z.iso.date();
const who = z.enum(["director", "manager", "sale"]);

export const formKinds = [
  "customer",
  "lead",
  "contact",
  "deal",
  "quote",
  "order",
  "activity",
  "product",
] as const;
export type FormKind = (typeof formKinds)[number];
export const extraTypes = [
  "text",
  "number",
  "date",
  "choice",
  "check",
] as const;
export const maxExtras = 10;
export const extraField = z.object({
  key: z.string().regex(/^x\d{1,3}$/),
  name: word.max(60),
  type: z.enum(extraTypes),
  options: z.array(word).max(50).optional(),
  need: z.boolean().optional(),
  off: z.boolean().optional(),
});
export type ExtraField = z.infer<typeof extraField>;
export const extraValues = z.record(
  z.string().max(10),
  z.union([text, z.number(), z.boolean()]),
);
export type ExtraValues = z.infer<typeof extraValues>;
const formView = z.object({
  hide: z.array(word).max(100).default([]),
  need: z.array(word).max(100).default([]),
  order: z.array(word).max(200).default([]),
  set: z.record(word, text).default({}),
});
export type FormView = z.infer<typeof formView>;

export const docRules = z.object({
  quoteDays: count.min(1).max(365),
  quoteWarn: count.max(60),
  draftDays: count.min(1).max(365),
  quoteNote: text,
  orderNote: text,
});
export type DocRules = z.infer<typeof docRules>;
export const holdRules = z.object({
  days: count.min(1).max(365),
  // Extra days are never negative: a rank may only hold goods for longer.
  ranks: z.tuple([count.max(365), count.max(365), count.max(365)]),
});
export type HoldRules = z.infer<typeof holdRules>;
export const scoreRule = z.object({
  id: word.max(40),
  name: word,
  field: word.max(40),
  test: z.enum(["has", "lacks", "is"]),
  value: text.optional(),
  points: z.number().int().min(-1000).max(1000),
});
export type ScoreRule = z.infer<typeof scoreRule>;
export const scoring = z
  .object({
    rules: z.array(scoreRule).max(40),
    hot: z.number().int(),
    warm: z.number().int(),
  })
  .refine((s) => s.hot > s.warm, "Ngưỡng Nóng phải cao hơn ngưỡng Ấm.");
export type Scoring = z.infer<typeof scoring>;
export const twinFields = ["taxId", "phone", "email"] as const;
export const dupeRules = z.object({
  fields: z.array(z.enum(twinFields)),
  block: z.boolean(),
});
export type DupeRules = z.infer<typeof dupeRules>;
export const printKinds = [
  "quoteShort",
  "quoteFull",
  "orderConfirm",
  "delivery",
  "payment",
] as const;
export type PrintKind = (typeof printKinds)[number];
const printView = z.object({
  hide: z.array(word).max(20).default([]),
  opening: text.default(""),
  closing: text.default(""),
  signers: z.array(word).max(4).default([]),
});
export type PrintView = z.infer<typeof printView>;

const tier = z.object({
  manager: z.number().min(0).max(100).nullable(),
  director: z.number().min(0).max(100).nullable(),
});
const creditTier = z.object({
  over: z.number().min(0).max(100).nullable(),
  late: count.nullable(),
});
// Rules on money or approval may start on a later day.
export const datedKeys = ["limits", "creditTier", "docs", "holds"] as const;
export type DatedKey = (typeof datedKeys)[number];
export const datedRule = z.object({
  from: day,
  by: who,
  data: z.object({
    limits: tier.optional(),
    creditTier: creditTier.optional(),
    docs: docRules.optional(),
    holds: holdRules.optional(),
  }),
});
export type DatedRule = z.infer<typeof datedRule>;

export const settingFields = {
  docs: docRules.optional(),
  holds: holdRules.optional(),
  scoring: scoring.optional(),
  dupes: dupeRules.optional(),
  idle: count.min(1).max(3650).optional(),
  forms: z.partialRecord(z.enum(formKinds), formView).optional(),
  extras: z
    .partialRecord(z.enum(formKinds), z.array(extraField).max(maxExtras * 3))
    .optional(),
  prints: z.partialRecord(z.enum(printKinds), printView).optional(),
  later: z.array(datedRule).max(50).optional(),
  // Who changed each setting last, and when.
  stamps: z
    .record(z.string().max(40), z.object({ by: who, at: z.iso.datetime() }))
    .optional(),
};

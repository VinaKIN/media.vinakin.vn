import { z } from "zod";
import type { Kind } from "./types";

const key = z.string().trim().min(1).max(90);
const value = z.string().trim().max(360);
const positive = z.int().min(1).nullable();
const role = z.enum(["employee", "manager", "hr", "accountant", "director"]);
export const extraField = z.strictObject({
  label: key,
  required: z.boolean(),
  visible: z.boolean(),
  initial: value,
});
const step = z.strictObject({
  name: key,
  target: z.enum(["direct", "unit", "role", "person"]),
  role,
  person: value,
  minDays: z.number().nonnegative().nullable(),
  minAmount: z.int().nonnegative().nullable(),
  by: role.or(z.literal("")),
  hours: z.int().positive(),
  escalate: z.boolean(),
});
export const requestRule = z.strictObject({
  kind: key,
  enabled: z.boolean(),
  proxies: z.array(key),
  reverse: z.boolean(),
  adjust: z.boolean(),
  before: z.int().nonnegative().nullable(),
  after: z.int().nonnegative().nullable(),
  hours: z.int().positive(),
  reasons: z.array(key),
  fields: z.array(extraField).max(10),
  steps: z.array(step),
  proof: z.enum(["auto", "show", "required"]),
  defaultReason: value,
});
export const RequestOptionsSchema = z.strictObject({
  version: z.literal(1),
  unpaid: z.enum(["allow", "warn", "deny"]),
  convert: z.enum(["shift", "eight"]),
  fixes: positive,
  incidents: positive,
  minutes: positive,
  remoteDays: positive,
  period: z.enum(["month", "week"]),
  swaps: positive,
  rules: z.array(requestRule),
});
export const snapshotStep = z.strictObject({
  role,
  name: key,
  person: value,
  hours: z.int().positive(),
  escalate: z.boolean(),
  blocked: z.boolean(),
  required: z.boolean().optional(),
});
export type RequestOptions = z.infer<typeof RequestOptionsSchema>;
export type RequestRule = z.infer<typeof requestRule>;
export type FlowStep = z.infer<typeof snapshotStep>;

export function defaultRequests(): RequestOptions {
  return {
    version: 1,
    unpaid: "allow",
    convert: "shift",
    fixes: null,
    incidents: null,
    minutes: null,
    remoteDays: null,
    period: "month",
    swaps: null,
    rules: [],
  };
}
export function ruleFor(o: RequestOptions, kind: Kind): RequestRule {
  return (
    o.rules.find((r) => r.kind === kind) ?? {
      kind,
      enabled: true,
      proxies: [],
      reverse: false,
      adjust: false,
      before: null,
      after: null,
      hours: 24,
      reasons: [],
      fields: [],
      steps: [],
      proof: "auto",
      defaultReason: "",
    }
  );
}
export function checkRules(input: RequestOptions, kinds: string[], people: string[]) {
  const o = RequestOptionsSchema.parse(input);
  const unique = (items: string[]) =>
    new Set(items.map((s) => s.toLocaleLowerCase("vi"))).size === items.length;
  if (!unique(o.rules.map((r) => r.kind))) throw Error("Trùng cấu hình loại đơn.");
  for (const rule of o.rules) {
    if (!kinds.includes(rule.kind)) throw Error("Loại đơn không có trong danh mục.");
    if (!unique(rule.fields.map((f) => f.label)) || rule.fields.some((f) => !f.visible && f.required))
      throw Error("Trường bổ sung không được trùng tên hoặc ẩn trường bắt buộc.");
    if (!unique(rule.proxies) || rule.proxies.some((id) => !people.includes(id)))
      throw Error("Kiểm tra người được lập hộ.");
    if (rule.steps.some((s) => s.target === "person" && !people.includes(s.person)))
      throw Error("Chọn người duyệt cụ thể.");
  }
  return o;
}

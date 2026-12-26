import { z } from "zod";
import type { Calculation } from "./types";

export const reasons = {
  personal: "Cá nhân",
  business: "Công việc",
  statutory: "Chế độ lao động nữ",
  other: "Khác",
} as const;
export const permitChoices = {
  paid: "Đủ công, không đếm lượt",
  count: "Theo công thực tế, đếm lượt",
  excuse: "Theo công thực tế, không đếm lượt",
} as const;
export const outcomes = {
  record: "Chỉ ghi nhận",
  count: "Đếm lượt",
  minutes: "Trừ theo phút",
  fixed: "Trừ số công cố định",
} as const;
export const rounding = {
  off: "Không làm tròn",
  up: "Làm tròn lên",
  down: "Làm tròn xuống",
  nearest: "Gần nhất",
} as const;
export const ReasonSchema = z.enum(["personal", "business", "statutory", "other"]);
const permit = z.enum(["paid", "count", "excuse"]);
const grace = z.int().min(0).max(180).nullable();
const band = z.strictObject({
  from: z.int().min(1).max(1440),
  to: z.int().min(1).max(1440).nullable(),
  outcome: z.enum(["record", "count", "minutes", "fixed"]),
  days: z.number().min(0).nullable(),
});
export const PunctualitySchema = z.strictObject({
  version: z.literal(1),
  late: grace,
  early: grace,
  mode: z.enum(["all", "excess"]),
  round: z.enum(["off", "up", "down", "nearest"]),
  step: z.int().min(1).max(1440),
  permits: z.strictObject({ personal: permit, business: permit, statutory: permit, other: permit }),
  shifts: z.array(z.strictObject({ id: z.string().min(1), late: grace, early: grace })),
  bands: z.array(band),
  notify: z.boolean(),
  channel: z.enum(["bell", "chat"]),
});
export type Punctuality = z.infer<typeof PunctualitySchema>;
export type ReasonGroup = z.infer<typeof ReasonSchema>;
export type Permit = z.infer<typeof permit>;
export type Edge = "late" | "early";

// Editions without this section use their original calculation flags and shared tolerance.
export function initialPunctuality(previous: Calculation = {}): Punctuality {
  const mode = previous.permit ?? "excuse";
  return {
    version: 1,
    late: previous.lateGrace ?? null,
    early: previous.earlyGrace ?? null,
    mode: previous.graceMode ?? "excess",
    round: "off",
    step: 1,
    permits: { personal: mode, business: mode, statutory: mode, other: mode },
    shifts: [],
    bands: [],
    notify: false,
    channel: "bell",
  };
}

export function bandError(rows: Punctuality["bands"], i: number) {
  const row = rows[i];
  if (row.from !== (i === 0 ? 1 : (rows[i - 1].to ?? -1) + 1))
    return i ? "Mức phải liền kề mức trước, không trùng hoặc bỏ sót phút." : "Mức đầu bắt đầu từ phút 1.";
  if (row.to === null && i < rows.length - 1) return "Chỉ mức cuối được để trống phút kết thúc.";
  if (row.to !== null && row.to < row.from) return "Phút kết thúc phải từ phút bắt đầu trở lên.";
  if (i === rows.length - 1 && row.to !== null && row.to !== 1440)
    return "Để trống mức cuối để áp dụng trở lên hoặc nhập 1.440 phút.";
  if (row.outcome === "fixed" && !(row.days && row.days > 0)) return "Nhập số công trừ lớn hơn 0.";
  if (row.outcome !== "fixed" && row.days !== null) return "Chỉ mức trừ công cố định được nhập số công.";
  return "";
}
export function validatePunctuality(input: Punctuality, shiftIds: string[]) {
  const o = PunctualitySchema.parse(input);
  if (
    new Set(o.shifts.map((s) => s.id)).size !== o.shifts.length ||
    o.shifts.some((s) => !shiftIds.includes(s.id))
  )
    throw Error("Ca không có trong danh mục hoặc đã khai báo hai lần.");
  o.bands.forEach((_, i) => {
    const message = bandError(o.bands, i);
    if (message) throw Error("Mức " + (i + 1) + " · " + message);
  });
  return o;
}

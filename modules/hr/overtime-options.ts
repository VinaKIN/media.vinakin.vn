import { z } from "zod";
import type { Calculation, Policy } from "./types";
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const duration = z.int().nonnegative().nullable();
const basis = z.enum(["none", "approved", "actual", "both"]);
const benefit = z.enum(["pay", "comp"]);
const rate = z.number().positive().nullable();
export const rateFloors = [150, 200, 300] as const;
export function validateRates(rates: Band["rates"]) {
  rates.forEach((n, i) => {
    if (n !== null && n < rateFloors[i])
      throw Error(
        "Hệ số " + ["ngày thường", "ngày nghỉ", "ngày lễ"][i] + " tối thiểu " + rateFloors[i] + "%.",
      );
  });
}
export function needsNightRates(o: Overtime) {
  // Coverage for the two portions of the default night window, excluding blanks.
  const spans = o.bands
    .filter((b) => b.rates.every((v) => v !== null))
    .flatMap((b) =>
      b.from < b.to
        ? [[b.from, b.to]]
        : [
            [b.from, "24:00"],
            ["00:00", b.to],
          ],
    )
    .sort((a, b) => a[0].localeCompare(b[0]));
  return [
    ["00:00", "08:00"],
    ["22:00", "24:00"],
  ].some(([start, end]) => {
    let cursor = start;
    for (const [a, b] of spans) if (a <= cursor && b > cursor) cursor = b;
    return cursor < end;
  });
}
export const OvertimeSchema = z.strictObject({
  version: z.literal(1),
  basis: z.strictObject({ before: basis, after: basis, break: basis, rest: basis, holiday: basis }),
  minimum: z.int().min(0).max(1440),
  limits: z.strictObject({
    weekday: duration,
    rest: duration,
    week: duration,
    month: duration,
    year: duration,
  }),
  excess: z.enum(["warn", "block"]),
  restWindow: z.strictObject({ from: time, to: time }).nullable(),
  deductBreak: z.boolean(),
  restMeal: z.boolean(),
  split: z.boolean(),
  rounding: z.enum(["off", "floor", "nearest"]),
  step: z.union([z.literal(15), z.literal(30)]),
  choose: z.boolean(),
  bands: z
    .array(z.strictObject({ from: time, to: time, rates: z.tuple([rate, rate, rate]), benefit }))
    .min(1),
});
export type Overtime = z.infer<typeof OvertimeSchema>;
export type Band = Overtime["bands"][number];
export type Area = keyof Overtime["basis"];
export type OTPart = {
  day: string;
  type: number;
  minutes: number;
  night: boolean;
  factor?: number | null;
  benefit?: Band["benefit"];
  start?: number;
  raw?: number;
  band?: string;
  request?: string;
  version?: number;
};
export const areas: Record<Area, string> = {
  before: "Trước ca",
  after: "Sau ca",
  break: "Nghỉ giữa ca",
  rest: "Ngày nghỉ",
  holiday: "Ngày lễ",
};
export const basisLabels = {
  both: "Đơn duyệt và mốc hợp lệ",
  approved: "Đơn đã duyệt",
  actual: "Mốc thực tế",
  none: "Không tính",
};
export const limitLabels = {
  weekday: "ngày thường",
  rest: "ngày nghỉ hoặc lễ",
  week: "tuần",
  month: "tháng",
  year: "năm",
};
export const benefitLabels = { pay: "Hưởng lương", comp: "Nghỉ bù" };
export const ratesFor = (p: Policy): Band["rates"] => [p.weekday, p.rest, p.holiday];
export function initialOvertime(p: Policy, calc?: Calculation): Overtime {
  return {
    version: 1,
    basis: { before: "both", after: "both", break: "both", rest: "both", holiday: "both" },
    minimum: 0,
    limits: { weekday: null, rest: null, week: null, month: 2400, year: 12000 },
    excess: "warn",
    restWindow: null,
    deductBreak: false,
    restMeal: false,
    split: calc?.splitOvernight !== false,
    rounding: "off",
    step: 15,
    choose: false,
    bands: [
      { from: "17:30", to: "22:00", rates: ratesFor(p), benefit: "pay" },
      { from: "22:00", to: "08:00", rates: [null, null, null], benefit: "pay" },
    ],
  };
}
export function validateOvertime(input: Overtime) {
  const o = OvertimeSchema.parse(input);
  for (const band of o.bands) validateRates(band.rates);
  if (o.restWindow && o.restWindow.from === o.restWindow.to)
    throw Error("Chọn giờ bắt đầu và kết thúc khác nhau cho ngày nghỉ.");
  const spans = o.bands
    .flatMap(({ from, to }) => {
      if (from === to) throw Error("Khung làm thêm phải có giờ bắt đầu khác giờ kết thúc.");
      return from < to ? [[from, to]] : [[from, "24:00"], ...(to === "00:00" ? [] : [["00:00", to]])];
    })
    .sort((a, b) => a[0].localeCompare(b[0]));
  if (spans.some(([start], i) => i && start < spans[i - 1][1]))
    throw Error("Các khung giờ làm thêm bị chồng nhau.");
  return o;
}

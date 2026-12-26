import { z } from "zod";
export const smartOptions = {
  week: "Giờ làm trong tuần",
  month: "Giờ làm trong tháng",
  ot: "Làm thêm sắp chạm hạn mức tháng",
  late: "Đơn gần hoặc quá hạn duyệt",
  shift: "Thiếu ca hoặc thiếu công chuẩn",
  absence: "Vắng liên tiếp không đơn",
  expiry: "Phép sắp hết hạn",
  holiday: "Chưa xác nhận lịch lễ năm sau",
};
export type SmartKey = keyof typeof smartOptions;
export const recipients = {
  self: "Nhân viên",
  manager: "Quản lý trực tiếp",
  hr: "Nhân sự",
};
export const SystemSchema = z.strictObject({
  version: z.literal(1),
  decimal: z.enum([",", "."]),
  digits: z.int().min(0).max(6),
  hidden: z.array(z.string().max(90)),
  hiddenReports: z.array(z.string().max(90)),
  alertUnits: z.array(z.string().max(90)),
  notices: z.array(
    z.strictObject({
      code: z.enum(Object.keys(smartOptions) as [SmartKey, ...SmartKey[]]),
      on: z.boolean(),
      threshold: z.number().positive().max(9999).nullable(),
      recipient: z.enum(["self", "manager", "hr"]),
    }),
  ),
});
export type SystemOptions = z.infer<typeof SystemSchema>;
export function defaults(): SystemOptions {
  return {
    version: 1,
    decimal: ",",
    digits: 4,
    hidden: [],
    hiddenReports: [],
    alertUnits: [],
    notices: (Object.keys(smartOptions) as SmartKey[]).map((code) => ({
      code,
      on: false,
      threshold: code === "ot" ? 80 : null,
      recipient: code === "holiday" ? "hr" : code === "late" ? "manager" : "self",
    })),
  };
}
export function validateSystem(input: SystemOptions) {
  const o = SystemSchema.parse(input);
  if (
    o.hidden.some(
      (k) =>
        ![
          "reports",
          "schedule",
          "roster",
          "shifts",
          "assign",
          "registration",
          "leaves",
          "plan",
          "people",
          "logs",
          "detail",
          "summary",
        ].includes(k),
    )
  )
    throw Error("Không thể ẩn chức năng bắt buộc.");
  if (new Set(o.notices.map((x) => x.code)).size !== o.notices.length) throw Error("Trùng mục nhắc.");
  for (const n of o.notices)
    if (n.on) {
      if (n.threshold === null && !["absence", "shift", "holiday"].includes(n.code))
        throw Error("Điền ngưỡng cho " + smartOptions[n.code] + ".");
      if (
        (n.code === "ot" && (n.threshold ?? 0) > 100) ||
        (["expiry", "absence"].includes(n.code) && n.threshold !== null && !Number.isInteger(n.threshold))
      )
        throw Error("Kiểm tra phần trăm hoặc số ngày nhắc.");
    }
  return o;
}
export function displayNumber(n: number, options?: Pick<SystemOptions, "digits" | "decimal">) {
  return n.toLocaleString(options?.decimal === "." ? "en-US" : "vi-VN", {
    maximumFractionDigits: options?.digits ?? 4,
  });
}
let format: Pick<SystemOptions, "digits" | "decimal"> | undefined;
export function setSampleFormat(options?: SystemOptions) {
  format = options && { digits: options.digits, decimal: options.decimal };
}
export const sampleNumber = (n: number) => displayNumber(n, format);

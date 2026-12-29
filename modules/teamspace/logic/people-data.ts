import { z } from "zod";
const day = z.iso.date();
const word = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((s) => !/^[=+@-]/.test(s));
const reference = z.string().regex(/^[A-Z0-9][A-Z0-9_-]{1,23}$/);
export const groups = ["VP", "CT", "KHO"] as const;
export const offices = ["Đà Nẵng", "Hà Nội", "Hồ Chí Minh"] as const;
export const orgSchema = z.strictObject({
  branch: z.enum(offices),
  org: z.enum(groups),
  department: word,
  team: word,
  position: word,
  title: word,
  manager: reference.or(z.literal("")),
});
export const orderSchema = z.strictObject({
  kind: z.enum(["Điều chuyển", "Bổ nhiệm", "Đổi chức danh", "Nghỉ việc"]),
  number: word,
  signed: day,
  signer: word,
  on: day,
  to: orgSchema,
});
export const contractSchema = z.strictObject({
  kind: z.enum([
    "Thử việc",
    "Xác định thời hạn",
    "Không xác định thời hạn",
    "Phụ lục",
    "Gia hạn",
  ]),
  number: word,
  on: day,
  end: day.or(z.literal("")),
  signer: word,
  terms: word,
});
export const gearSchema = z.strictObject({
  kind: z.enum(["Đồng phục", "Bảo hộ", "Tài sản"]),
  item: word,
  qty: z.number().int().min(1).max(10000),
  date: day,
  received: day.or(z.literal("")),
  returned: day.or(z.literal("")),
});
export const studySchema = z.strictObject({
  name: word,
  issued: day,
  end: day.or(z.literal("")),
  percent: z.number().int().min(0).max(100),
});
export const intakeStages = [
  "Chờ hồ sơ",
  "Bổ sung",
  "Hợp đồng",
  "Bàn giao",
  "Nhận việc",
  "Thử việc",
  "Chính thức",
];
export const exitStages = [
  "Quyết định",
  "Khách và việc",
  "Thu hồi",
  "Đối chiếu",
  "Hoàn tất",
];
export const checks = [
  "Đã nhận hồ sơ",
  "Đã đủ giấy tờ",
  "Đã ghi nhận hợp đồng",
  "Đã cấp tài khoản và bàn giao",
  "Đã nhận việc",
  "Đã đánh giá thử việc",
];
export const exitChecks = [
  "Đã lập danh sách bàn giao",
  "Đã bàn giao khách và công việc",
  "Đã thu hồi tài sản",
  "Đã đối chiếu công và lương",
];
export const noticeTypes = [
  "Hợp đồng",
  "Thử việc",
  "Giấy tờ",
  "Sinh nhật",
  "Thâm niên",
  "Chứng chỉ",
  "Tài sản",
  "Tiếp nhận",
  "Nghỉ việc",
  "Đối chiếu mã",
] as const;
export const infoSchema = z.strictObject({
  base: orgSchema,
  birthday: day.or(z.literal("")),
  benefits: word.or(z.literal("")),
  files: z.array(word),
  due: day.or(z.literal("")),
  owner: word,
  contracts: z.array(contractSchema),
  orders: z.array(orderSchema),
  gear: z.array(gearSchema),
  courses: z.array(studySchema),
  stage: z.number().int().min(0).max(6),
  exit: z.number().int().min(0).max(4),
  since: day,
});
export const directorySchema = z.strictObject({
  profiles: z.record(reference, infoSchema),
  docs: z.array(word).min(1),
  targets: z.record(z.string(), z.number().int().nonnegative()),
  reminders: z.record(z.string(), z.number().int().min(0).max(366)),
  handled: z.array(z.string()),
  events: z.array(
    z.strictObject({
      id: z.string(),
      at: z.string(),
      actor: z.string(),
      action: z.string(),
      details: z.string(),
    }),
  ),
});
export type Directory = z.infer<typeof directorySchema>;
export type Profile = z.infer<typeof infoSchema>;
export type Org = z.infer<typeof orgSchema>;
export type Decision = z.infer<typeof orderSchema>;
export type Contract = z.infer<typeof contractSchema>;
export type Gear = z.infer<typeof gearSchema>;
export type Course = z.infer<typeof studySchema>;

import { z } from "zod";
const description = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((x) => !/^[-=+@]/.test(x));
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9_-]{1,39}$/);
export const standardSchema = z
  .strictObject({
    personKey: code,
    engagement: code,
    company: description,
    site: description,
    unitCode: code,
    jobCode: code,
    started: z.iso.date(),
    gender: z.enum(["Nam", "Nữ", "Khác"]),
    nationality: description,
    locality: description,
    ward: description,
    skillGrade: description,
    specialization: description,
    safety: description,
    application: code,
    interview: description,
    offer: description,
    account: code,
    attendance: code,
    payroll: code,
    managerException: description,
    reviewer: description,
    evaluation: z.enum(["Đạt", "Chưa đạt", "Miễn thử việc"]),
    evidence: description,
    evaluated: z.iso.date(),
    returnedTo: description,
    receipt: description,
    lockedAt: z.iso.datetime({ local: true }).refine((v) => !v.endsWith("Z")),
  })
  .partial();
export type Standard = z.infer<typeof standardSchema>;
export const standardLabels: Record<keyof Standard, string> = {
  personKey: "Mã người",
  engagement: "Mã lần làm việc",
  company: "Pháp nhân ký hợp đồng",
  site: "Nơi làm việc",
  unitCode: "Mã phòng ban",
  jobCode: "Mã vị trí",
  started: "Ngày nhận việc thực tế",
  gender: "Giới tính",
  nationality: "Quốc tịch",
  locality: "Tỉnh, thành nơi cư trú",
  ward: "Xã, phường nơi cư trú",
  skillGrade: "Bậc kỹ năng nghề",
  specialization: "Chuyên môn kỹ thuật",
  safety: "Yêu cầu an toàn",
  application: "Mã lần ứng tuyển",
  interview: "Kết quả phỏng vấn",
  offer: "Phản hồi thư mời",
  account: "Mã VinaKIN ID",
  attendance: "Mã chấm công",
  payroll: "Mã bảng lương",
  managerException: "Lý do không có cấp quản lý",
  reviewer: "Người đánh giá",
  evaluation: "Kết quả thử việc",
  evidence: "Mã biên bản hoặc căn cứ miễn",
  evaluated: "Ngày đánh giá",
  returnedTo: "Đầu mối nhận bàn giao",
  receipt: "Mã biên nhận bàn giao",
  lockedAt: "Thời điểm đã khóa tài khoản (giờ Việt Nam)",
};
export const standardGroups: [string, (keyof Standard)[]][] = [
  [
    "Công tác",
    [
      "personKey",
      "engagement",
      "company",
      "site",
      "unitCode",
      "jobCode",
      "started",
      "managerException",
    ],
  ],
  ["Nhân thân & nơi cư trú", ["gender", "nationality", "locality", "ward"]],
  [
    "Ứng tuyển & năng lực",
    [
      "application",
      "interview",
      "offer",
      "skillGrade",
      "specialization",
      "safety",
    ],
  ],
  ["Tài khoản liên kết", ["account", "attendance", "payroll"]],
  ["Đánh giá tiếp nhận", ["evaluation", "evaluated", "reviewer", "evidence"]],
  ["Nghỉ việc & bàn giao", ["returnedTo", "receipt", "lockedAt"]],
];
export const standardActions = [
  z.strictObject({ kind: z.literal("standard"), values: standardSchema }),
  z.strictObject({
    kind: z.literal("original"),
    item: description,
    note: description,
  }),
  z.strictObject({
    kind: z.literal("undoUpdate"),
    revision: z.number().int().positive(),
  }),
] as const;
export type StandardAction = z.infer<(typeof standardActions)[number]>;

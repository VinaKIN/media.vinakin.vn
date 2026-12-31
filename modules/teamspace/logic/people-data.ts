import { standardSchema } from "./standards";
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
  branch: z.enum([...offices, "Chưa xác định"]),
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
  reason: word.optional(),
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
  signed: day.optional(),
  parent: word.optional(),
  edition: word.optional(),
});
export const gearSchema = z.strictObject({
  kind: z.enum(["Đồng phục", "Bảo hộ", "Tài sản"]),
  item: word,
  serial: word.optional(),
  size: word.optional(),
  expires: day.optional(),
  condition: word.optional(),
  qty: z.number().int().min(1).max(10000),
  date: day,
  received: day.or(z.literal("")),
  returned: day.or(z.literal("")),
});
export const studySchema = z.strictObject({
  name: word,
  issued: day,
  certificate: word.optional(),
  issuer: word.optional(),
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
  "Xác minh",
  "Liên hệ",
  "Tài khoản",
  "Bảo hộ",
  "Kiểm tra dữ liệu",
  "Đấu nối",
] as const;
const allowedDetails = new Set([
  "emailStatus",
  "extension",
  "permanentAddress",
  "phone",
  "workEmail",
  "personalEmail",
  "address",
  "emergencyName",
  "relationship",
  "emergencyPhone",
  "candidateCode",
  "source",
  "appliedPosition",
  "appliedOn",
  "education",
  "major",
  "experience",
  "skills",
  "contractType",
]);
export const extraFieldSchema = z.strictObject({
  label: word,
  type: z.enum(["text", "number", "date", "email", "select"]),
  required: z.boolean(),
  self: z.boolean(),
  options: z.array(word).max(100).optional(),
});
export const topics = [
  "standard",
  "contracts",
  "changes",
  "equipment",
  "assets",
  "courses",
  "papers",
  "exit",
] as const;
export type Topic = (typeof topics)[number];
export const targets = [
  "VinaKIN CHAT",
  "Workflow",
  "Chấm công & Đơn từ",
  "Kho",
  "Bảng lương",
  "CRM Kinh doanh",
  "VinaKIN ID",
] as const;
export const fileSchema = z.strictObject({
  key: z.uuid(),
  ext: z.enum(["pdf", "docx", "xlsx", "png", "jpg", "jpeg"]),
  size: z.number().int().positive().max(10485760),
  digest: z.string().regex(/^[0-9a-f]{64}$/),
});
export type Attachment = z.infer<typeof fileSchema>;
const thread = z.strictObject({
  item: word,
  state: z.enum(["Chờ bổ sung", "Chờ kiểm tra", "Đã xác minh"]),
  due: day.or(z.literal("")),
  messages: z.array(z.strictObject({ at: z.string(), by: word, text: word })),
  original: word.optional(),
  versions: z.array(z.strictObject({ at: z.string(), file: fileSchema })),
});
const packet = z.strictObject({
  linkCode: z
    .string()
    .regex(/^[A-Z0-9][A-Z0-9_-]{1,39}$/)
    .optional(),
  code: z.number().int(),
  id: reference,
  target: z.enum(targets),
  reason: word,
  status: z.enum(["Chờ gửi", "Chờ đối chiếu", "Đã nhận", "Bị chặn"]),
  tries: z.number().int(),
  at: z.string(),
  receipt: z.string().optional(),
});
const short = z.string().trim().max(100);
export const aboutSchema = z.strictObject({
  bio: z.string().trim().max(500),
  skills: short,
  languages: short,
  interests: short,
  listed: z.boolean(),
  birthday: z.boolean(),
  anniversary: z.boolean(),
});
export const photoSlot = z.enum(["avatar", "cover", "official", "project"]);
export const changeContacts = z.partialRecord(
  z.enum([
    "phone",
    "personalEmail",
    "address",
    "permanentAddress",
    "emergencyName",
    "relationship",
    "emergencyPhone",
  ]),
  short,
);
const personalSchema = z.strictObject({
  about: aboutSchema.optional(),
  images: z.array(
    z.strictObject({
      slot: photoSlot,
      file: fileSchema,
      caption: short,
      at: z.string(),
    }),
  ),
  selected: z.partialRecord(photoSlot, z.string()),
  changes: z.array(
    z.strictObject({
      at: z.string(),
      before: changeContacts,
      values: changeContacts,
      status: z.enum(["Chờ duyệt", "Đã xác minh", "Trả lại"]),
      reason: short,
      reviewed: z.string().optional(),
    }),
  ),
});
export const infoSchema = z.strictObject({
  personal: personalSchema.optional(),
  standard: standardSchema.optional(),
  officialOn: day.optional(),
  base: orgSchema,
  extra: z.record(z.string().regex(/^x\d+$/), word).optional(),
  requests: z.array(thread).optional(),
  declarations: z.array(word).optional(),
  references: z.array(z.strictObject({ item: word, note: word })).optional(),
  details: z
    .record(
      z.string().refine((key) => allowedDetails.has(key)),
      word,
    )
    .optional(),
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
export const teamKinds = ["Phòng ban","Khu vực","Dự án","Chức năng"] as const;
export const circleSchema = z.strictObject({
 id: reference, name: word, kind:z.enum(teamKinds), description:z.string().trim().max(240),
 lead: reference.or(z.literal("")), members:z.array(reference).max(5000),
 delegated:z.boolean()
});
export type Circle = z.infer<typeof circleSchema>;
export const directorySchema = z.strictObject({
 teamLayout:z.literal(6).optional(),
 teamTargets:z.record(reference,z.number().int().nonnegative()).optional(),
 rosterBin:z.array(z.strictObject({id:reference,reason:z.string().trim().min(1).max(120),at:z.string(),groups:z.array(reference)})).optional(),
 circles:z.array(circleSchema).max(500).optional(),
 partners:z.record(reference,z.array(reference)).optional(),
  undoUpdate: z
    .strictObject({
      revision: z.number().int().positive(),
      rows: z.array(
        z.strictObject({
          id: reference,
          birthday: day.or(z.literal("")),
          details: infoSchema.shape.details,
          extra: infoSchema.shape.extra,
        }),
      ),
    })
    .optional(),
  fields: z.array(extraFieldSchema).max(50).optional(),
  catalog: z.record(z.string(), z.array(word)).optional(),
  packets: z.array(packet).optional(),
  batches: z
    .array(
      z.strictObject({
        batch: z.number().int(),
        at: z.string(),
        topic: z.enum(topics),
        status: z.enum(["Nháp", "Đã áp dụng", "Đã hủy"]),
        rows: z
          .array(z.record(z.string(), z.string().max(100)))
          .min(1)
          .max(500),
      }),
    )
    .optional(),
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

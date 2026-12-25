import { z } from "zod";
export const roles = {
  employee: "Nhân viên",
  manager: "Trưởng bộ phận",
  hr: "Nhân sự",
  accountant: "Kế toán",
  director: "Giám đốc",
} as const;
export type Role = keyof typeof roles;
export const organs = {
  VP: "Văn phòng Đà Nẵng",
  KHO: "Kho/Xưởng",
  CT: "Thị trường/Công trình",
} as const;
export const kinds = {
  NGHI_PHEP: "Nghỉ phép năm",
  NGHI_KHONG_LUONG: "Nghỉ không lương",
  OM: "Nghỉ ốm",
  THAI_SAN: "Thai sản",
  RIENG: "Việc riêng",
  BU: "Nghỉ bù",
  KET_HON: "Nghỉ kết hôn",
  CON_KET_HON: "Con kết hôn",
  TANG: "Nghỉ tang",
  DI_TRE: "Xin đi trễ",
  VE_SOM: "Xin về sớm",
  DI_MUON_VE_SOM: "Đi muộn/về sớm",
  LAM_THEM: "Làm thêm",
  TU_XA: "Làm từ xa",
  CONG_TAC: "Đi công tác",
  CAP_NHAT_CONG: "Cập nhật công",
  DOI_CA: "Đổi ca",
  DANG_KY: "Đăng ký ca",
} as const;
export const leaveKinds = [
  "NGHI_PHEP",
  "NGHI_KHONG_LUONG",
  "OM",
  "THAI_SAN",
  "RIENG",
  "BU",
  "KET_HON",
  "CON_KET_HON",
  "TANG",
];
export type Kind = keyof typeof kinds;
export const isLeave = (k: string) => leaveKinds.includes(k);
export const sla = {
  CHO_DUYET: "Chờ duyệt",
  QUA_HAN_DUYET: "Quá hạn duyệt",
  CHUA_KHOA_CONG: "Chưa khóa công",
  NGOAI_GPS: "Ngoài bán kính GPS",
} as const;
export type HrTag = {
  org: keyof typeof organs;
  shift: string;
  request_type?: Kind;
  sla_status?: keyof typeof sla;
};
const id = z.string().min(1).max(90),
  str = z.string().trim().max(500),
  name = z.string().trim().min(1).max(90);
const day = z.iso.date(),
  clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const role = z.enum(rolesToKeys()),
  org = z.enum(["VP", "KHO", "CT"]);
function rolesToKeys() {
  return Object.keys(roles) as [Role, ...Role[]];
}
const money = z.int().min(0).max(100000000000);
export const EmployeeSchema = z.strictObject({
  id: z.string().regex(/^[A-Z0-9_-]{2,24}$/),
  name,
  org,
  title: name,
  code: z.string().regex(/^[A-Z0-9_-]{1,24}$/),
  balance: z.number().min(0).max(365).multipleOf(0.5),
  shift: id,
  active: z.boolean(),
  device: z.enum(["Đã đăng ký", "Chờ duyệt", "Chưa đăng ký"]),
  joined: day,
});
export const ShiftSchema = z
  .strictObject({
    id: z.string().regex(/^[A-Z0-9_-]{2,16}$/),
    name,
    start: clock,
    end: clock,
    lunch: clock,
    resume: clock,
    sat: clock,
    site: z.enum(["VP", "KHO", "CT"]),
  })
  .refine(
    (s) => s.start < s.lunch && s.lunch < s.resume && s.resume < s.end && s.start < s.sat && s.sat <= s.end,
  );
export const PunchSchema = z.strictObject({
  id,
  employee: id,
  day,
  time: clock,
  kind: z.enum(["in", "out"]),
  site: org,
  project: str,
  method: z.enum(["GPS", "QR tĩnh", "QR động"]),
  mode: z.enum(["office", "trip"]).optional(),
  explanation: str.optional(),
  pointName: str.optional(),
  radius: z.int().positive().optional(),
  photo: z.boolean(),
  distance: z.int().nonnegative(),
  accuracy: z.int().nonnegative(),
  offline: z.boolean(),
  issues: z.array(str),
  created: id,
});
const Note = z.strictObject({ by: id, text: name.or(str), at: id });
export const RequestSchema = z.strictObject({
  id,
  employee: id,
  kind: z.enum(Object.keys(kinds) as [Kind, ...Kind[]]),
  from: day,
  to: day,
  half: z.enum(["Cả ngày", "Sáng", "Chiều"]),
  reason: str,
  handover: str.optional(),
  tasks: str.optional(),
  proof: str.optional(),
  days: z.number(),
  amount: money,
  advance: money,
  shift: str,
  start: z.union([clock, z.literal("")]),
  end: z.union([clock, z.literal("")]),
  project: str,
  at: id,
  stageAt: id,
  steps: z.array(role),
  step: z.int().nonnegative(),
  status: z.enum(["Nháp", "Chờ duyệt", "Đã duyệt", "Từ chối", "Đã rút"]),
  notes: z.array(Note),
  settled: money.optional(),
  receipt: str.optional(),
});
export const PolicySchema = z.strictObject({
  radius: z.strictObject({
    VP: z.int().positive(),
    KHO: z.int().positive(),
    CT: z.int().positive(),
  }),
  tolerance: z.int().min(0).max(180),
  accuracy: z.int().positive(),
  standard: z.number().min(1).max(31),
  annual: z.number().min(0).max(365),
  weekday: z.int().positive(),
  rest: z.int().positive(),
  holiday: z.int().positive(),
  remote: z.boolean(),
  outside: z.boolean(),
  longAbsence: z.int().min(1).max(31),
  holidays: z.array(day),
});
export const ReviewSchema = z.strictObject({
  id,
  by: id,
  accept: z.boolean(),
  why: name,
  at: id,
});
export const ScheduleSchema = z.strictObject({
  id,
  report: name,
  frequency: z.enum(["Hằng ngày", "Hằng tuần", "Hằng tháng"]),
  time: clock,
  recipient: role,
  active: z.boolean(),
});
export type Employee = z.infer<typeof EmployeeSchema>;
export type Shift = z.infer<typeof ShiftSchema>;
export type Punch = z.infer<typeof PunchSchema>;
export type Form = z.infer<typeof RequestSchema>;
export type Policy = z.infer<typeof PolicySchema>;
export type Org = keyof typeof organs;
export const SummarySchema = z.strictObject({
  id,
  name,
  org,
  scheduled: z.number(),
  credit: z.number(),
  minutes: z.number(),
  leave: z.number(),
  late: z.int(),
  absent: z.number(),
  ot: z.tuple([z.number(), z.number(), z.number()]),
  pending: z.int(),
});
export type Summary = z.infer<typeof SummarySchema>;
const code = z.string().regex(/^[A-Z0-9_-]{1,40}$/);
export const TeamSchema = z.strictObject({
  id: code,
  name,
  org,
  members: z.array(id),
});
export const SiteSchema = z
  .strictObject({
    id: code,
    name,
    address: str,
    customer: str,
    order: str,
    item: str,
    contact: str,
    radius: z.int().positive().max(100000),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    qr: name,
    from: day,
    to: day,
    site: org,
  })
  .refine((v) => v.from <= v.to && (v.lat === undefined) === (v.lng === undefined));
export const JobSchema = z.strictObject({
  id,
  employee: id,
  day,
  project: code,
  item: name,
  planned: z.int().min(0).max(1440),
});
export const SegmentSchema = z
  .strictObject({
    id,
    employee: id,
    day,
    project: code,
    item: name,
    activity: name,
    start: clock,
    end: clock,
    result: str,
  })
  .refine((v) => v.start < v.end);
export const CompareSchema = z.strictObject({
  id,
  employee: id,
  day,
  start: clock.or(z.literal("")),
  end: clock.or(z.literal("")),
  note: str,
});
export type Site = z.infer<typeof SiteSchema>;
export type Segment = z.infer<typeof SegmentSchema>;
export type Job = z.infer<typeof JobSchema>;
export type Team = z.infer<typeof TeamSchema>;
export type ImportRow = {
  sheet: string;
  line: number;
  values: Record<string, string>;
};
export type ImportMode = "both" | "create" | "update";
export type ImportInput = {
  rows: ImportRow[];
  mode: ImportMode;
  version: number;
};
const BatchSchema = z.strictObject({
  id,
  actor: id,
  at: id,
  counts: z.array(z.string()),
  rev: z.int(),
  undo: z.string(),
  undone: z.boolean(),
});
export const statLog = z.strictObject({
  actor_id: id,
  action: name,
  entity_type: name,
  entity_id: id,
  created_at: id,
  payload_hash: id,
  op: id,
});
export const reminderOptions = {
  missing: "Chưa chấm ra khi hết ca",
  handover: "Cần bàn giao hạng mục khi nghỉ",
  activity: "Tiến độ đơn của tôi",
  journal: "Thiếu nhật ký sau khi rời công trình",
};
export type Reminder = keyof typeof reminderOptions;
const reminderKey = z.enum(Object.keys(reminderOptions) as [Reminder, ...Reminder[]]);
export const BookSchema = z.strictObject({
  employees: z.array(EmployeeSchema),
  shifts: z.array(ShiftSchema),
  assign: z.record(id, id),
  punches: z.array(PunchSchema),
  reviews: z.array(ReviewSchema),
  forms: z.array(RequestSchema),
  policy: PolicySchema,
  policyHistory: z
    .array(
      z.strictObject({
        at: id,
        actor: id,
        source: z.enum(["policy", "upload", "undoUpload"]),
        before: PolicySchema,
        after: PolicySchema,
      }),
    )
    .optional(),
  muted: z.record(id, z.array(reminderKey)).optional(),
  bin: z.array(z.strictObject({ form: RequestSchema, at: id })).optional(),
  periods: z.record(
    id,
    z.strictObject({
      sent: id,
      confirmed: z.array(id),
      locked: str,
      rows: z.array(SummarySchema),
      factors: z.array(z.number()),
    }),
  ),
  schedules: z.array(ScheduleSchema),
  sites: z.array(SiteSchema).optional(),
  teams: z.array(TeamSchema).optional(),
  jobs: z.array(JobSchema).optional(),
  segments: z.array(SegmentSchema).optional(),
  comparisons: z.array(CompareSchema).optional(),
  cover: z.strictObject({ from: day, to: day }).optional(),
  batches: z.array(BatchSchema).optional(),
  log: z.array(statLog),
  rev: z.int().nonnegative(),
});
export type Book = z.infer<typeof BookSchema>;
export type Schedule = z.infer<typeof ScheduleSchema>;
export type Command =
  | { action: "binDraft" | "restoreDraft"; id: string }
  | { action: "reminder"; key: Reminder; enabled: boolean }
  | { action: "cover"; period?: { from: string; to: string } }
  | { action: "upload"; input: ImportInput }
  | { action: "undoUpload"; id: string }
  | { action: "segment"; segment: Segment }
  | { action: "project"; project: Site }
  | { action: "job"; job: Job }
  | { action: "team"; team: Team }
  | { action: "employees"; rows: Employee[] }
  | { action: "shift"; shift: Shift }
  | {
      action: "assign";
      people: string[];
      from: string;
      to: string;
      shift: string;
    }
  | { action: "punch"; punch: Punch }
  | { action: "review"; id: string; why: string; accept: boolean }
  | { action: "request" | "draft"; form: Form }
  | {
      action: "comment" | "return" | "approve" | "reject" | "withdraw";
      id: string;
      note: string;
    }
  | { action: "settle"; id: string; amount: number; receipt: string }
  | { action: "send" | "confirm" | "lock" | "export"; month: string }
  | {
      action: "device";
      employee: string;
      op: "register" | "approve" | "revoke";
    }
  | { action: "policy"; policy: Policy }
  | { action: "schedule"; schedule: Schedule };

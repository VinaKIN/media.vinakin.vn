import { z } from "zod";
import { SystemSchema, type SystemOptions } from "./system-options";
import { TemplatesSchema, type Templates } from "./template-options";
import { RequestOptionsSchema, snapshotStep } from "./request-options";
import { LeaveSchema, leaveNames } from "./leave-options";
import { OvertimeSchema } from "./overtime-options";
import { OptionsSchema } from "./attendance-options";
import { PunctualitySchema, ReasonSchema } from "./punctuality-options";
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
  ...leaveNames,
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
export const leaveKinds = Object.keys(leaveNames);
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
  position: str.optional(),
  workplace: id.optional(),
  labor: str.optional(),
  official: day.optional(),
  // First date the employee is no longer scheduled.
  left: day.optional(),
  unit: id.optional(),
  manager: id.optional(),
  supervisor: id.optional(),
  standard: z.number().positive().max(31).optional(),
  annual: z.number().nonnegative().optional(),
});
const allowance = z.array(
  z
    .strictObject({
      from: z.number().nonnegative(),
      to: z.number().nonnegative(),
      value: z.number().nonnegative(),
    })
    .refine((row) => row.to >= row.from),
);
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
    kind: id.optional(),
    units: z.array(id).optional(),
    color: str.optional(),
    breakEnabled: z.boolean().optional(),
    saturday: z.enum(["short", "full", "off"]).optional(),
    standardMinutes: z.int().positive().max(1440).optional(),
    dayCredit: z.number().positive().optional(),
    lateGrace: z.int().nonnegative().optional(),
    earlyGrace: z.int().nonnegative().optional(),
    meals: allowance.optional(),
    dispatch: allowance.optional(),
    inWindow: z.tuple([clock, clock]).optional(),
    outWindow: z.tuple([clock, clock]).optional(),
    overtimeMin: z.int().nonnegative().optional(),
    rates: z.tuple([z.number(), z.number(), z.number()]).optional(),
    active: z.boolean().optional(),
  })
  .refine((s) => {
    const offset = (v: string) => (v < s.start ? "1" : "0") + v;
    return (
      s.start !== s.end &&
      (s.breakEnabled === false ||
        (s.start !== s.lunch && offset(s.lunch) < offset(s.resume) && offset(s.resume) < offset(s.end))) &&
      (s.saturday === "full" || s.saturday === "off" || (s.start !== s.sat && offset(s.sat) <= offset(s.end)))
    );
  });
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
  source: id.optional(),
  device: id.optional(),
  channel: z.enum(["web", "phone", "tablet"]).optional(),
  qrToken: str.optional(),
  proof: z.array(z.enum(["document", "wifi", "face"])).optional(),
  note: str.optional(),
  nextDay: z.boolean().optional(),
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
  reasonGroup: ReasonSchema.optional(),
  fields: z
    .array(z.strictObject({ label: name, value: str }))
    .max(10)
    .optional(),
  flow: z.array(snapshotStep).optional(),
  filedBy: id.optional(),
  recall: z
    .strictObject({
      by: id,
      at: id,
      reason: str,
      reviewer: id,
      state: z.enum(["pending", "accepted", "denied"]),
    })
    .optional(),
  warnings: z.array(str).optional(),
  requestVersion: z.int().optional(),
  dayOverride: z.number().positive().optional(),
  overrideReason: str.optional(),
  handover: str.optional(),
  tasks: str.optional(),
  peer: id.optional(),
  exchange: z
    .strictObject({
      version: z.literal(1),
      own: id,
      peerShift: id,
      managers: z.array(id).min(1),
      acceptedAt: id.optional(),
    })
    .optional(),
  excelId: id.optional(),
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
  attachments: z.array(z.strictObject({ name, description: str })).optional(),
  decisions: z.array(z.strictObject({ step: z.int(), by: id, at: id, action: id })).optional(),
  otChoice: z.enum(["pay", "comp"]).optional(),
  otWarnings: z.array(str).optional(),
  annualDebit: z.boolean().optional(),
  leavePlan: z
    .array(
      z.strictObject({
        day,
        days: z.number().nonnegative(),
        scheduledDays: z.number().nonnegative().optional(),
        minutes: z.int().nonnegative(),
      }),
    )
    .optional(),
  compUse: z.array(z.strictObject({ key: str, minutes: z.int().positive(), day })).optional(),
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
const RegulationSchema = z.strictObject({
  section: z.enum(["attendance", "leave", "punctuality", "overtime", "requests"]),
  unit: str,
  from: day,
  inherit: z.boolean().optional(),
  policy: PolicySchema,
  options: OptionsSchema.optional(),
  overtime: OvertimeSchema.optional(),
  leave: LeaveSchema.optional(),
  punctuality: PunctualitySchema.optional(),
  requests: RequestOptionsSchema.optional(),
});
const EditionSchema = RegulationSchema.extend({
  version: z.int().positive(),
  actor: id,
  at: id,
  priorPolicy: PolicySchema,
  priorOptions: OptionsSchema.optional(),
  priorOvertime: OvertimeSchema.optional(),
  priorLeave: LeaveSchema.optional(),
  priorPunctuality: PunctualitySchema.optional(),
  priorRequests: RequestOptionsSchema.optional(),
});
export type Regulation = z.infer<typeof RegulationSchema>;
export type Edition = z.infer<typeof EditionSchema>;
export const ReviewSchema = z.strictObject({
  id,
  by: id,
  accept: z.boolean(),
  why: name,
  at: id,
});
export const ScheduleSchema = z.strictObject({
  title: name.optional(),
  onDay: z.int().min(1).max(31).optional(),
  recipients: z
    .array(z.enum(["hr", "director"]))
    .min(1)
    .max(2)
    .optional(),
  format: z.enum(["Excel", "A4"]).optional(),
  window: z.enum(["yesterday", "week", "month"]).optional(),
  previews: z.array(id).optional(),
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
  overtimeRows: z
    .array(
      z.strictObject({
        type: z.int(),
        night: z.boolean(),
        factor: z.number().nullable(),
        benefit: z.enum(["pay", "comp"]),
        minutes: z.int(),
        band: str,
      }),
    )
    .optional(),
  meals: z.number().optional(),
  dispatch: z.number().optional(),
  otMeals: z.int().optional(),
  standard: z.number().optional(),
  worked: z.number().optional(),
  paid: z.number().optional(),
  unpaid: z.number().optional(),
  shortage: z.number().optional(),
  actual: z.number().optional(),
  fixed: z.number().optional(),
  method: z.enum(["actual", "fixed"]).optional(),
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
  before: str.optional(),
  after: str.optional(),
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
export const CalculationSchema = z.strictObject({
  standard: z.enum(["calendar", "manual"]).optional(),
  method: z.enum(["actual", "fixed"]).optional(),
  partialMonth: z.enum(["actual", "fixed"]).optional(),
  partialShift: z.enum(["minutes", "half"]).optional(),
  splitOvernight: z.boolean().optional(),
  nightStart: clock.optional(),
  nightEnd: clock.optional(),
  lateGrace: z.int().nonnegative().optional(),
  earlyGrace: z.int().nonnegative().optional(),
  graceMode: z.enum(["excess", "all"]).optional(),
  permit: z.enum(["excuse", "count", "paid"]).optional(),
});
export type Calculation = z.infer<typeof CalculationSchema>;
const scheduleSource = z.enum(["default", "roster", "registration", "manual", "exchange"]);
const triple = z.tuple([z.number(), z.number(), z.number()]);
export const DayFactsSchema = z.strictObject({
  shift: ShiftSchema,
  source: scheduleSource,
  scheduled: z.number(),
  expected: z.int(),
  dayType: z.enum(["weekday", "rest", "holiday"]),
  policyVersion: z.int(),
  standardDay: z.number().optional(),
  arrive: str,
  depart: str,
  rawLate: z.int(),
  rawEarly: z.int(),
  late: z.int(),
  early: z.int(),
  minutes: z.int(),
  worked: z.number(),
  paid: z.number(),
  unpaid: z.number(),
  unresolved: z.number().optional(),
  paidByKind: z.record(id, z.number()),
  leave: z.number(),
  credit: z.number(),
  trip: z.number(),
  remote: z.number(),
  meals: z.number(),
  dispatch: z.number(),
  ot: triple,
  otDay: triple,
  otNight: triple,
  otMeals: z.int().optional(),
  otParts: z.array(
    z.strictObject({
      day,
      type: z.int().min(0).max(2),
      minutes: z.int(),
      night: z.boolean(),
      factor: z.number().nullable().optional(),
      benefit: z.enum(["pay", "comp"]).optional(),
      start: z.int().optional(),
      raw: z.int().optional(),
      band: str.optional(),
      request: id.optional(),
      version: z.int().optional(),
    }),
  ),
  pending: z.boolean(),
  pendingIn: z.boolean(),
  missing: z.boolean(),
  status: name,
  warnings: z.array(str),
  validIds: z.array(id),
});
export type DayFacts = z.infer<typeof DayFactsSchema>;
const ledgerEntry = z.strictObject({
  by: id.optional(),
  note: str.optional(),
  origin: z.enum(["adjust", "initial"]).optional(),
  employee: id,
  year: z.int(),
  kind: id,
  request: id.optional(),
  delta: z.number(),
  reason: z.enum(["opening", "adjustment", "hold", "release", "used", "reverse"]),
  at: id,
});
export type LeaveEntry = z.infer<typeof ledgerEntry>;
const accessProfile = z.strictObject({
  id,
  name,
  base: role,
  denied: z.array(name),
});
const userAccess = z.strictObject({
  employee: id,
  locked: z.boolean(),
  scope: z.enum(["self", "team", "unit", "company"]),
  profiles: z.array(id).min(1),
});
export type AccessProfile = z.infer<typeof accessProfile>;
export type UserAccess = z.infer<typeof userAccess>;
export const RoundSchema = z.strictObject({
  version: z.literal(1),
  id,
  name,
  by: id,
  unit: id,
  from: day,
  to: day,
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}T[0-2]\d:[0-5]\d$/),
  shifts: z.array(id).min(1),
  minimum: z.int().min(0),
  capacity: z.int().positive(),
  state: z.enum(["draft", "open", "closed", "cancelled"]),
  requests: z.array(id),
  reminded: z.array(id),
});
export type Round = z.infer<typeof RoundSchema>;
export const RosterSchema = z
  .strictObject({
    id,
    name,
    shift: id,
    from: day,
    to: day,
    weekdays: z.array(z.int().min(0).max(6)),
    employees: z.array(id),
    units: z.array(id),
    everyWeeks: z.int().positive().optional(),
    version: z.literal(1).optional(),
    cycle: z.enum(["day", "week", "month", "rotate"]).optional(),
    interval: z.int().min(1).max(366).optional(),
    rotation: z.array(id).optional(),
    except: z.array(id).optional(),
    skipped: z.array(id).optional(),
    stop: day.optional(),
    skipRest: z.boolean().optional(),
    skipHoliday: z.boolean().optional(),
    overwrite: z.boolean().optional(),
  })
  .refine((r) => r.from <= r.to);
export type Roster = z.infer<typeof RosterSchema>;
export type ArchiveKind = "shift" | "roster" | "schedule";
export const BookSchema = z.strictObject({
  archive: z
    .array(
      z.strictObject({
        key: id,
        by: id,
        at: id,
        position: z.int().nonnegative(),
        record: z.discriminatedUnion("kind", [
          z.strictObject({ kind: z.literal("roster"), item: RosterSchema }),
          z.strictObject({ kind: z.literal("shift"), item: ShiftSchema }),
          z.strictObject({ kind: z.literal("schedule"), item: ScheduleSchema }),
        ]),
      }),
    )
    .optional(),
  deviceHistory: z
    .array(
      z.strictObject({
        employee: id,
        by: id,
        previous: str,
        next: str,
        at: id,
        note: str,
        action: z.enum(["request", "replace", "deny", "approve", "revoke"]),
      }),
    )
    .optional(),
  system: SystemSchema.optional(),
  payColumns: z.array(name).optional(),
  siteLinks: z
    .array(z.strictObject({ site: id, order: str, customer: str, deal: str, at: id, by: id }))
    .optional(),
  staffLinks: z
    .array(
      z.strictObject({
        version: z.literal(1),
        employee: id,
        code: z.string().regex(/^[A-Z0-9][A-Z0-9_-]{1,39}$/),
        by: id,
        at: id,
        note: str,
      }),
    )
    .optional(),
  handoffs: z
    .array(
      z.strictObject({
        version: z.literal(1),
        id,
        by: id,
        at: id,
        month: id,
        locked: id,
        columns: z.array(name),
        codes: z.array(z.strictObject({ employee: id, code: id })),
        receipt: z.strictObject({ by: id, at: id }).optional(),
        revoked: z.strictObject({ at: id, by: id, reason: name }).optional(),
      }),
    )
    .optional(),
  access: z
    .strictObject({
      version: z.literal(1),
      users: z.array(userAccess),
      profiles: z.array(accessProfile),
    })
    .optional(),
  version: z.literal(2).optional(),
  regulations: z
    .strictObject({
      version: z.literal(1),
      initial: PolicySchema.optional(),
      history: z.array(EditionSchema),
    })
    .optional(),
  leaveYear: z.int().optional(),
  ledger: z.array(ledgerEntry).optional(),
  annualClosures: z
    .array(
      z.strictObject({
        year: z.int(),
        at: id,
        by: id,
        rows: z.array(
          z.strictObject({ employee: id, remaining: z.number(), carry: z.number(), expires: str }),
        ),
      }),
    )
    .optional(),
  priorOT: z
    .array(
      z.strictObject({
        employee: id,
        month: z.string().regex(/^\d{4}-(0[1-9]|1[012])$/),
        minutes: z.int().positive(),
        at: id,
        by: id,
        note: name.or(str),
      }),
    )
    .optional(),
  leaveRounds: z
    .array(
      z.strictObject({
        id,
        unit: id,
        title: str,
        year: z.int(),
        deadline: id,
        capacity: z.int().positive(),
        state: z.enum(["open", "closed", "approved"]),
        by: id,
        at: id,
        rows: z.array(
          z.strictObject({ employee: id, days: z.array(day), approvedBy: id.optional(), at: id }),
        ),
      }),
    )
    .optional(),
  units: z
    .array(
      z.strictObject({
        id,
        name,
        parent: id.optional(),
        head: id.optional(),
        site: id.optional(),
      }),
    )
    .optional(),
  shiftRevisions: z
    .array(z.strictObject({ version: z.literal(1), shift: ShiftSchema, from: day, at: id, by: id }))
    .optional(),
  proofNotes: z.array(z.strictObject({ id, by: id, at: id, text: name, request: z.boolean() })).optional(),
  rounds: z.array(RoundSchema).optional(),
  rosters: z.array(RosterSchema).optional(),
  scheduleEvents: z
    .array(
      z.strictObject({
        version: z.literal(1),
        at: id,
        by: id,
        reason: str,
        op: id,
        from: day,
        to: day,
        people: z.array(id),
        count: z.int(),
      }),
    )
    .optional(),
  scheduleLocks: z.array(z.strictObject({ employee: id, day, shift: id, source: scheduleSource })).optional(),
  adjustments: z
    .array(
      z.strictObject({
        request: id,
        employee: id,
        day,
        oldIn: str,
        oldOut: str,
        start: clock,
        end: clock,
        at: id,
      }),
    )
    .optional(),
  calculation: CalculationSchema.optional(),
  policyVersions: z
    .array(
      z.strictObject({
        version: z.int().positive(),
        from: day,
        unit: id.optional(),
        policy: PolicySchema,
        calculation: CalculationSchema.optional(),
      }),
    )
    .optional(),
  holidayCalendar: z
    .array(
      z.strictObject({
        day,
        name,
        version: z.int(),
        from: day,
        active: z.boolean(),
      }),
    )
    .optional(),
  leaveTypes: z
    .array(
      z.strictObject({
        kind: id,
        name,
        version: z.int(),
        from: day,
        paid: z.number().min(0).max(1),
      }),
    )
    .optional(),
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
  periodMessages: z
    .array(
      z.strictObject({
        version: z.literal(1),
        id,
        month: id,
        day,
        employee: id,
        text: str,
        at: id,
        by: id,
        reply: id.optional(),
        after: z.boolean(),
        target: id.optional(),
      }),
    )
    .optional(),
  invalidations: z
    .array(z.strictObject({ month: id, sent: id, at: id, by: id, action: id, confirmed: z.array(id) }))
    .optional(),
  periods: z.record(
    id,
    z.strictObject({
      sent: id,
      deadline: day.optional(),
      lockedBy: id.optional(),
      confirmed: z.array(id),
      locked: str,
      rows: z.array(SummarySchema),
      factors: z.array(z.number()),
      month: z.string().optional(),
      units: z.array(id).optional(),
      policyVersions: z.array(z.int()).optional(),
      status: z.enum(["sent", "confirmed", "locked"]).optional(),
      days: z.record(id, DayFactsSchema).optional(),
    }),
  ),
  templates: TemplatesSchema.optional(),
  schedules: z.array(ScheduleSchema),
  sites: z.array(SiteSchema).optional(),
  teams: z.array(TeamSchema).optional(),
  jobs: z.array(JobSchema).optional(),
  segments: z.array(SegmentSchema).optional(),
  comparisons: z.array(CompareSchema).optional(),
  cover: z.strictObject({ from: day, to: day, kinds: z.array(id).optional() }).optional(),
  batches: z.array(BatchSchema).optional(),
  log: z.array(statLog),
  rev: z.int().nonnegative(),
});
export type Book = z.infer<typeof BookSchema>;
export type Schedule = z.infer<typeof ScheduleSchema>;
export type Command =
  | { action: "leaveCredit"; employee: string; year: number; delta: number; note: string; initial?: boolean }
  | { action: "closeLeave"; year: number }
  | { action: "openingOT"; employee: string; month: string; minutes: number; note: string }
  | {
      action: "newPlan";
      id: string;
      unit: string;
      title: string;
      year: number;
      deadline: string;
      capacity: number;
    }
  | { action: "pickPlan"; id: string; employee: string; days: string[] }
  | { action: "managePlan"; id: string; op: "close" | "approve"; employee?: string }
  | { action: "siteLink"; site: string; order: string; customer: string; deal: string; checked: boolean }
  | { action: "exportAvailability"; from: string; to: string; people: string[] }
  | { action: "exportReport"; label: string; people: string[] }
  | { action: "inquiry"; month: string; day: string; text: string; reply?: string; target?: string }
  | { action: "reviewMany"; ids: string[]; why: string; accept: boolean }
  | { action: "proofNote"; id: string; text: string }
  | { action: "newRound"; round: Round }
  | {
      action: "changeRound";
      id: string;
      op: "open" | "close" | "cancel" | "remind" | "approve";
      ids?: string[];
    }
  | { action: "chooseRound"; id: string; selections: { day: string; shift: string }[] }
  | { action: "roster"; row: Roster }
  | { action: "stopRoster"; id: string; from: string; reason: string }
  | {
      action: "calendar";
      op: "lock" | "unlock" | "copy" | "remove";
      people: string[];
      from: string;
      to: string;
      source?: string;
      reason: string;
    }
  | { action: "staffLink"; entries: { employee: string; code: string; checked: boolean }[]; note: string }
  | { action: "handoff"; month: string }
  | { action: "revokeHandoff"; month: string; id: string; reason: string }
  | { action: "receipt"; month: string; id: string; rows: string[][] }
  | { action: "accessProfile"; profile: AccessProfile }
  | { action: "userAccess"; account: UserAccess }
  | { action: "viewProof"; id: string; note: string }
  | { action: "backup"; op: "save" | "trial" }
  | { action: "archive"; kind: ArchiveKind; id: string }
  | { action: "recover"; id: string; alternate?: string }
  | { action: "systemOptions"; config: SystemOptions }
  | { action: "exportAudit" }
  | { action: "payColumns"; columns: string[] }
  | {
      action: "changeDevice";
      op: "request" | "replace" | "deny";
      employee: string;
      note: string;
    }
  | { action: "templates"; templates: Templates }
  | { action: "exportRequests"; ids: string[] }
  | { action: "binDraft" | "restoreDraft"; id: string }
  | { action: "reminder"; key: Reminder; enabled: boolean }
  | { action: "cover"; period?: { from: string; to: string; kinds?: string[] } }
  | { action: "upload"; input: ImportInput }
  | { action: "undoUpload"; id: string }
  | { action: "segment"; segment: Segment }
  | { action: "project"; project: Site }
  | { action: "job"; job: Job }
  | { action: "team"; team: Team }
  | { action: "employees"; rows: Employee[] }
  | { action: "shift"; shift: Shift }
  | { action: "reviseShift"; shift: Shift; from: string }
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
      action: "requestRecall" | "acceptRecall" | "denyRecall" | "objectProxy";
      id: string;
      note: string;
    }
  | { action: "approveMany"; ids: string[] }
  | { action: "peerDecision"; id: string; accept: boolean; note: string }
  | { action: "assignReviewer"; id: string; person: string; note: string }
  | {
      action: "comment" | "return" | "approve" | "reject" | "withdraw";
      id: string;
      note: string;
    }
  | { action: "settle"; id: string; amount: number; receipt: string }
  | { action: "send" | "confirm" | "lock" | "export"; month: string; deadline?: string }
  | {
      action: "device";
      employee: string;
      op: "register" | "approve" | "revoke";
    }
  | { action: "policy"; policy: Policy }
  | ({ action: "regulation" } & Regulation)
  | { action: "schedule"; schedule: Schedule };

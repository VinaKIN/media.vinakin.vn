import { z } from "zod";
export const actors = {
  finance: "Kế toán",
  director: "Giám đốc",
  hr: "Nhân sự",
  employee: "Nhân viên",
};
export type Role = keyof typeof actors;
export const steps = [
  "Mở kỳ",
  "Đã chốt công",
  "Đã tính",
  "Chờ duyệt",
  "Đã duyệt",
  "Đã khóa",
] as const;
export const sources = {
  days: "Ngày công",
  sales: "Doanh số",
  kpi: "KPI",
  product: "Sản phẩm",
  overtime: "Làm thêm",
  commission: "Hoa hồng",
  other: "Thu nhập khác",
  deduction: "Khấu trừ khác",
  advance: "Tạm ứng",
};
export const reports = [
  "Tổng hợp thu nhập",
  "Thống kê theo thời gian",
  "Cơ cấu thu nhập",
  "Chi phí lương",
  "Tổng hợp chi trả",
  "Lịch sử lương",
  "Công nợ tạm ứng",
  "Thực hiện ngân sách",
];
export const formats = [
  "Công chuẩn cố định",
  "Công chuẩn theo tháng",
  "Cố định và thang lương",
  "Theo tháng và thang lương",
  "Cố định, làm thêm và phụ cấp",
  "Theo tháng, làm thêm và phụ cấp",
];
export const money = z.number().int().nonnegative().max(99999999999);
const name = z.string().trim().min(1).max(120),
  id = z.string().min(1).max(60),
  unit = z.enum(["VinaKIN", "Văn phòng", "Công trình", "Kho / Xưởng"]);
export const month = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/);
const code = z.string().regex(/^[A-ZĐ_][A-Z_Đ0-9]{0,99}$/);
export const employee = z.strictObject({
  id: code,
  name,
  unit,
  job: name,
  contract: z.enum(["Chính thức", "Thử việc", "Học việc"]),
  email: z.union([z.literal(""), z.email().endsWith("@example.test")]),
  salary: money,
  grade: z.number().int().min(1).max(10).default(1),
  base: money,
  dependents: z.number().int().min(0).max(30),
  active: z.boolean(),
  insured: z.boolean(),
  target: money,
  tax: z.enum(["Lũy tiến", "Cố định", "Miễn thuế"]),
});
export type Employee = z.infer<typeof employee>;
export const input = z.strictObject({
  id: code,
  days: z.number().min(0).max(31).multipleOf(0.25),
  sales: money,
  kpi: money,
  product: money,
  overtime: money,
  commission: money,
  other: money,
  deduction: money,
  advance: money,
});
export type Input = z.infer<typeof input>;
export const column = z.strictObject({
  code,
  label: name,
  formula: z.string().trim().max(600),
  show: z.boolean(),
});
export type Field = z.infer<typeof column>;
export const template = z.strictObject({
  id,
  name,
  unit,
  job: z.string().max(90),
  staff: z.array(code).max(200),
  format: z.number().int().min(0).max(5),
  days: z.number().int().min(1).max(31),
  columns: z.array(column).min(4).max(50),
  active: z.boolean(),
  deleted: z.boolean(),
});
export type Template = z.infer<typeof template>;
const percent = z.number().int().min(0).max(9999);
const policyLine = z.strictObject({
  job: name,
  amount: money,
  unit,
  active: z.boolean(),
});
export const policy = z.strictObject({
  from: month,
  source: name,
  self: money,
  dependent: money,
  limits: z.array(money).length(4),
  rates: z.array(percent).length(5),
  insurance: z.array(percent).length(3),
  caps: z.array(money).length(3),
  employer: z.array(percent).length(3),
  fixedTax: percent,
  periods: z.number().int().min(1).max(4),
  scale: z.array(money).min(1).max(10),
  allowances: z.array(policyLine).max(50),
  deductions: z.array(policyLine).max(50),
  flatGross: z.boolean(),
  insureLongLeave: z.boolean(),
  transfer: z.enum(["Gộp chung", "Tách theo đơn vị"]),
  ot: z.boolean(),
  baseSalary: money,
});
export type Policy = z.infer<typeof policy>;
export const config = z.strictObject({
  title: name,
  emailTitle: name,
  emailBody: z.string().min(1).max(900),
  sender: z.email().endsWith("@example.test"),
  manager: name,
  allowFormula: z.boolean(),
  allowPrint: z.boolean().optional(),
  protect: z.boolean(),
  density: z.enum(["Rộng", "Vừa", "Gọn"]),
  negative: z.boolean(),
  digits: z.number().int().min(0).max(3),
  remind: z.boolean(),
  insuranceReminder: z.boolean(),
  budget: money,
  signature: name,
  logo: z.boolean(),
  round: z.enum(["Gần nhất", "Lên", "Xuống"]),
  paymentLabel: name,
  exportLabel: name,
  personalNote: z.string().max(300),
});
export type Config = z.infer<typeof config>;
export type Result = {
  employee: Employee;
  input: Input;
  standard: number;
  wage: number;
  allowance: number;
  extras: {
    code: string;
    name: string;
    amount: number;
    kind: string;
    formula: string;
    show: boolean;
  }[];
  gross: number;
  insurance: number;
  insParts: number[];
  company: number;
  relief: number;
  taxable: number;
  tax: number;
  bands: number[];
  otherDed: number;
  deduct: number;
  net: number;
  issue: string;
};
export type Slip = {
  presentation?: {
    title: string;
    logo: boolean;
    signature: string;
    manager: string;
    allowPrint: boolean;
    sender: string;
    recipient: string;
  };
  thread?: { from: "employee" | "finance"; text: string; at: string }[];
  resends?: number;
  lastDelivery?: string;
  obsolete?: boolean;
  id: string;
  person: string;
  state:
    "Hẹn giờ" | "Chờ xác nhận" | "Đã xác nhận" | "Khiếu nại" | "Đã phản hồi";
  sent: string;
  due: string;
  viewed: string;
  question: string;
  answer: string;
  reminders: number;
  allowFormula: boolean;
  note: string;
  subject: string;
  body: string;
};
const compared = z.strictObject({
  id: code,
  gross: money,
  insurance: money,
  tax: money,
  deduct: money,
  advance: money,
  net: money,
});
export type Compared = z.infer<typeof compared>;
const explanation = z.strictObject({
  key: z.string().min(1).max(130),
  text: z.string().trim().min(4).max(500),
});
export type Review = {
  at: string;
  revision: number;
  source: string;
  lines: Compared[];
  notes: z.infer<typeof explanation>[];
};
export type Cycle = {
  reviews?: Review[];
  job?: string;
  contract?: Employee["contract"] | "";
  id: string;
  month: string;
  seq: number;
  name: string;
  unit: z.infer<typeof unit>;
  kind: "Chi tiết" | "Tổng hợp";
  template: string;
  standard: number;
  report: boolean;
  status: number;
  deleted: boolean;
  adjusts: string;
  inputs: Input[];
  staff: Employee[];
  rows: Result[];
  slips: Slip[];
  policy?: Policy;
  layout?: Template;
  rounding?: Config["round"];
  reason: string;
  maker: string;
  approver: string;
  paid: boolean;
  handed: boolean;
  sourceVersion: number;
  limit: number;
};
export type Log = {
  at: string;
  role: Role;
  op: string;
  period: string;
  revision: number;
};
export type Book = {
  revision: number;
  people: Employee[];
  periods: Cycle[];
  policies: Policy[];
  templates: Template[];
  settings: Config;
  logs: Log[];
  stars: number[];
  schedules: { index: number; day: number; email: string }[];
};
const command = <T extends string, S extends z.ZodRawShape>(op: T, shape: S) =>
  z.strictObject({ op: z.literal(op), ...shape });
const period = { period: id },
  person = { ...period, person: code },
  reason = z.string().trim().min(4).max(500);
const report = z.number().int().min(0).max(7);
export const action = z.discriminatedUnion("op", [
  command("create", {
    job: z.string().trim().max(120).optional(),
    contract: z.union([z.literal(""), employee.shape.contract]).optional(),
    month,
    seq: z.number().int().min(1).max(4),
    name,
    unit,
    kind: z.enum(["Chi tiết", "Tổng hợp"]),
    template: id,
    standard: z.number().int().min(1).max(31),
    report: z.boolean(),
    adjusts: z.string().max(60),
  }),
  command("employee", { data: employee }),
  command("profiles", { data: z.array(employee).min(1).max(200) }),
  command("policy", { data: policy }),
  command("settings", { data: config }),
  command("template", { data: template }),
  command("binTemplate", { id }),
  command("attendance", {
    ...period,
    lines: z
      .array(z.strictObject({ id: code, days: input.shape.days }))
      .min(1)
      .max(200),
  }),
  command("inputs", { ...period, lines: z.array(input).min(1).max(200) }),
  command("importPay", { ...period, lines: z.array(input).min(1).max(200) }),
  command("seal", period),
  command("reopen", { ...period, reason }),
  command("calculate", period),
  command("submit", period),
  command("return", { ...period, reason }),
  command("approve", period),
  command("lock", period),
  command("handoff", period),
  command("pay", period),
  command("bin", period),
  command("publish", {
    ...period,
    people: z.array(code).min(1).max(200),
    due: z.iso.date(),
    at: z.union([z.literal(""), z.iso.datetime()]),
  }),
  command("dispatch", period),
  command("remind", person),
  command("resend", person),
  command("open", { ...period, slip: z.uuid() }),
  command("print", { ...period, slip: z.uuid() }),
  command("accept", { ...period, slip: z.uuid() }),
  command("dispute", { ...period, slip: z.uuid(), reason }),
  command("answer", { ...person, reason }),
  command("star", { index: report }),
  command("schedule", {
    index: report,
    email: z.email().endsWith("@example.test"),
    day: z.number().int().min(1).max(28),
  }),
  command("unschedule", { index: report }),
  command("export", period),
  command("compare", {
    ...period,
    source: name,
    lines: z.array(compared).min(1).max(200),
    notes: z.array(explanation).max(1200),
  }),
]);
export type Action = z.infer<typeof action>;
export const operations: Record<Action["op"], string> = {
  create: "Tạo kỳ",
  employee: "Cập nhật nhân viên",
  profiles: "Nhập hồ sơ nhân viên",
  policy: "Lưu thông số",
  settings: "Lưu thiết lập",
  template: "Lưu mẫu",
  binTemplate: "Đổi trạng thái mẫu",
  attendance: "Cập nhật công",
  inputs: "Nhập dữ liệu",
  importPay: "Nhập và tính lương",
  seal: "Chốt công",
  reopen: "Mở lại công",
  calculate: "Tính lương",
  submit: "Trình duyệt",
  return: "Trả lại",
  approve: "Phê duyệt",
  lock: "Khóa kỳ",
  handoff: "Tạo gói MISA mẫu",
  pay: "Ghi nhận chi trả mẫu",
  bin: "Đổi trạng thái kỳ",
  publish: "Phát hành phiếu",
  dispatch: "Phát hành đến hạn",
  remind: "Nhắc xác nhận",
  resend: "Gửi lại phiếu mẫu",
  open: "Xem phiếu",
  print: "In phiếu",
  accept: "Xác nhận",
  dispute: "Khiếu nại",
  answer: "Phản hồi",
  star: "Đổi yêu thích",
  schedule: "Hẹn báo cáo",
  unschedule: "Bỏ lịch báo cáo",
  export: "Xuất bảng",
  compare: "Lưu đối chiếu MISA",
};
export const owner = "NV01";
export const standardColumns: Field[] = [
  ["TONG_THU_NHAP", "Tổng thu nhập"],
  ["TONG_KHAU_TRU", "Tổng khấu trừ"],
  ["LUONG_KY_NAY", "Lương kỳ này"],
  ["THUC_LINH", "Thực lĩnh"],
].map(([code, label]) => ({ code, label, formula: "", show: true }));
export const emptyInput = (id: string): Input => ({
  id,
  days: 0,
  sales: 0,
  kpi: 0,
  product: 0,
  overtime: 0,
  commission: 0,
  other: 0,
  deduction: 0,
  advance: 0,
});

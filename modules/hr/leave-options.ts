import { z } from "zod";

export const leaveNames = {
  NGHI_PHEP: "Nghỉ phép năm",
  NGHI_KHONG_LUONG: "Nghỉ không lương",
  OM: "Nghỉ ốm",
  THAI_SAN: "Thai sản",
  RIENG: "Việc riêng",
  BU: "Nghỉ bù",
  KET_HON: "Nghỉ kết hôn",
  CON_KET_HON: "Con kết hôn",
  TANG: "Nghỉ tang",
  BHXH: "Nghỉ hưởng chế độ BHXH",
} as const;
type Code = keyof typeof leaveNames;
const codes = Object.keys(leaveNames) as Code[];
const text = z.string().trim().max(150),
  date = z.iso.date(),
  days = z.number().positive().max(366).nullable(),
  count = z.int().positive().max(3650).nullable();
const typeSchema = z.strictObject({
  code: z.enum(codes),
  name: text.min(1),
  max: days,
  yearMax: days,
  min: days,
  unlimited: z.boolean(),
  pay: z.number().min(0).max(100).nullable(),
  title: text,
  deduct: z.boolean(),
  proof: z.enum(["yes", "no", "unset"]),
  notice: z.int().min(0).max(90).nullable(),
  active: z.boolean(),
});
export const weekLabels = { work: "Đi làm", off: "Nghỉ cả ngày", am: "Nghỉ sáng", pm: "Nghỉ chiều" } as const;
const week = z.array(z.enum(["work", "off", "am", "pm"])).length(7);
const calendar = z.strictObject({
  title: text,
  anchor: date,
  alternate: z.boolean(),
  first: week,
  second: week,
});
const holiday = z.strictObject({
  year: z.int().min(1900).max(9999),
  name: text.min(1),
  from: date.or(z.literal("")),
  to: date.or(z.literal("")),
  title: text,
  note: z.string().trim().max(500),
  substitute: date.or(z.literal("")),
  confirmed: z.boolean(),
});
export const LeaveSchema = z.strictObject({
  version: z.literal(1),
  enabled: z.boolean(),
  trigger: z.enum(["date", "paid"]),
  creditDay: z.int().min(1).max(31),
  threshold: days,
  split: z.enum(["equal", "first"]),
  start: z.enum(["joined", "official", "after"]),
  months: count,
  cutoff: z.int().min(1).max(32),
  officialOnly: z.boolean(),
  maternity: z.boolean(),
  unpaid: z.boolean(),
  lastMonth: z.boolean(),
  forecast: z.boolean(),
  advance: z.boolean(),
  advanceDays: days,
  seniority: z.boolean(),
  years: count,
  extra: days,
  carry: z.boolean(),
  carryMax: days,
  carryDays: count,
  expire: z.boolean(),
  expireDays: count,
  expireComp: z.boolean(),
  compDays: count,
  showToday: z.boolean(),
  types: z.array(typeSchema),
  weeks: z.array(calendar),
  holidays: z.array(holiday),
});
export type LeaveOptions = z.infer<typeof LeaveSchema>;
export type LeaveType = z.infer<typeof typeSchema>;
export type Holiday = z.infer<typeof holiday>;
export type Week = z.infer<typeof calendar>;

export function defaultWeek(anchor: string): Week {
  const first: Week["first"] = ["off", "work", "work", "work", "work", "work", "pm"];
  return { title: "", anchor, alternate: false, first, second: [...first] };
}
export function blankHoliday(year: number, name = ""): Holiday {
  return { year, name, from: "", to: "", title: "", note: "", substitute: "", confirmed: false };
}
export function holidayFrame(year: number) {
  return [
    "Tết Dương lịch",
    "Tết Âm lịch",
    "Giỗ Tổ Hùng Vương",
    "30/4",
    "1/5",
    "Quốc khánh",
    "Ngày Văn hóa Việt Nam 24/11",
  ].map((name) => blankHoliday(year, name));
}
export function initialLeave(holidays: string[] = []): LeaveOptions {
  return {
    version: 1,
    enabled: false,
    trigger: "date",
    creditDay: 1,
    threshold: null,
    split: "equal",
    start: "joined",
    months: null,
    cutoff: 32,
    officialOnly: false,
    maternity: false,
    unpaid: false,
    lastMonth: false,
    forecast: false,
    advance: false,
    advanceDays: null,
    seniority: false,
    years: null,
    extra: null,
    carry: false,
    carryMax: null,
    carryDays: null,
    expire: false,
    expireDays: null,
    expireComp: false,
    compDays: null,
    showToday: false,
    weeks: [],
    types: codes.map((code) => {
      const annual = code === "NGHI_PHEP",
        unpaid = code === "NGHI_KHONG_LUONG",
        married = code === "KET_HON" || code === "CON_KET_HON",
        known = annual || unpaid || married;
      return {
        code,
        name: leaveNames[code],
        max: married ? (code === "KET_HON" ? 3 : 1) : null,
        yearMax: null,
        min: null,
        unlimited: false,
        pay: annual || married ? 100 : unpaid ? 0 : null,
        title: "",
        deduct: annual,
        proof: known ? "no" : "unset",
        notice: annual || unpaid || code === "KET_HON" ? 2 : null,
        active: true,
      };
    }),
    // Dates already in the old calendar are grandfathered. Newly imported rows need confirmation.
    holidays: holidays.map((d) => ({
      ...blankHoliday(+d.slice(0, 4), "Lịch đã áp dụng"),
      from: d,
      to: d,
      confirmed: true,
    })),
  };
}
export function validateHolidays(rows: Holiday[]) {
  const taken = new Set<string>();
  for (const h of rows) {
    if (
      !h.name.trim() ||
      !!h.from !== !!h.to ||
      (!h.from && (h.confirmed || h.substitute)) ||
      (h.from &&
        (h.from > h.to ||
          +h.from.slice(0, 4) !== h.year ||
          +h.to.slice(0, 4) !== h.year ||
          (h.substitute && h.substitute <= h.to)))
    )
      throw Error("Kiểm tra tên, khoảng ngày trong năm và ngày bù sau lễ.");
    if (!h.from) continue;
    for (const d of [
      h.substitute,
      ...Array.from({ length: 1 + (Date.parse(h.to) - Date.parse(h.from)) / 86400000 }, (_, i) =>
        new Date(Date.parse(h.from) + i * 86400000).toISOString().slice(0, 10),
      ),
    ]) {
      if (!d) continue;
      const key = h.title + "/" + d;
      if (taken.has(key)) throw Error("Trùng ngày lễ hoặc ngày bù " + d + ".");
      taken.add(key);
    }
  }
}
export function validateLeave(value: LeaveOptions) {
  const parsed = LeaveSchema.safeParse(value);
  if (!parsed.success) throw Error("Kiểm tra ngày tháng, tỷ lệ hưởng và các mức giới hạn của quy định nghỉ.");
  const o = parsed.data;
  if (
    (o.advance && !o.advanceDays) ||
    (o.seniority && (!o.years || !o.extra)) ||
    (o.carry && (!o.carryMax || !o.carryDays || o.carryDays > 366)) ||
    (o.expire && !o.expireDays) ||
    (o.expireComp && !o.compDays) ||
    (o.enabled &&
      ((o.start === "after" && !o.months) || (o.trigger === "paid" && (!o.threshold || o.threshold > 31))))
  )
    throw Error("Cần nhập đủ hạn mức và thời hạn cho quy định đã bật.");
  if (o.types.length !== codes.length || codes.some((code) => !o.types.some((t) => t.code === code)))
    throw Error("Giữ đủ loại nghỉ. Chọn ngừng dùng để bảo toàn lịch sử đơn.");
  for (const t of o.types) {
    if (
      (t.min && ((t.max && t.min > t.max) || (t.yearMax && t.min > t.yearMax))) ||
      (t.unlimited && (t.max || t.yearMax))
    )
      throw Error("Kiểm tra giới hạn của " + t.name + ".");
    if (
      (t.code === "BU" && t.deduct) ||
      (t.code === "NGHI_PHEP" && !t.deduct) ||
      (["KET_HON", "CON_KET_HON"].includes(t.code) &&
        (t.max !== (t.code === "KET_HON" ? 3 : 1) || t.pay !== 100 || t.deduct))
    )
      throw Error("Giữ nguyên quỹ phép, quỹ bù và quyền nghỉ kết hôn đã chốt.");
  }
  if (new Set(o.weeks.map((w) => w.title)).size !== o.weeks.length) throw Error("Trùng đối tượng nghỉ tuần.");
  validateHolidays(o.holidays);
  return o;
}

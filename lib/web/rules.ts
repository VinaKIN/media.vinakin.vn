// Hàm nghiệp vụ thuần cho khách và hồ sơ từ web. Không đọc đồng hồ, không ghi log.
import { normalizePhone, type Purpose } from "./contract";

export const stages = [
  { no: "01", id: "intake", label: "Tiếp nhận & kiểm tra", steps: [1, 2] },
  { no: "02", id: "technical", label: "Phương án kỹ thuật", steps: [3] },
  { no: "03", id: "quoting", label: "Lập báo giá", steps: [5] },
  { no: "04", id: "consulting", label: "Tư vấn & chốt với khách", steps: [6, 7] },
  { no: "05", id: "supply_check", label: "Xác nhận khả năng cung cấp", steps: [4] },
  { no: "06", id: "contract", label: "Hợp đồng & đặt hàng", steps: [8, 9] },
  { no: "07", id: "production", label: "Sản xuất/chuẩn bị hàng", steps: [10] },
  { no: "08", id: "delivery", label: "Giao nhận", steps: [10] },
  { no: "09", id: "installation", label: "Lắp đặt & nghiệm thu", steps: [] },
  { no: "10", id: "settlement", label: "Quyết toán", steps: [] },
  { no: "11", id: "aftercare", label: "Chăm sóc sau bán", steps: [] },
  { no: "", id: "done", label: "Hoàn thành", steps: [] },
  { no: "", id: "failed", label: "Thất bại", steps: [] },
] as const;
export type Stage = (typeof stages)[number]["id"];

/** Ánh xạ giá trị của web vào bộ chuẩn; null nghĩa là đưa vào hàng chờ đối chiếu. */
export function mapStage(value: string, extra: Record<string, Stage> = {}): Stage | null {
  if (Object.hasOwn(extra, value)) return extra[value];
  return stages.find((s) => s.id === value || (s.no && s.no === value))?.id ?? null;
}

const day = 86_400_000;
/** Chỉ cảnh báo, không tự chuyển bước cơ hội. */
export function stageMismatch(
  stage: Stage,
  opportunityStep: number,
  stageSince: string,
  stepSince: string,
  now: Date,
) {
  const expected: readonly number[] = stages.find((s) => s.id === stage)!.steps;
  if (!expected.length || expected.includes(opportunityStep)) return false;
  const since = Math.max(Date.parse(stageSince), Date.parse(stepSince));
  return now.getTime() - since > 7 * day;
}

export type DossierState = { revision: number };
/** revision cũ hoặc bằng: ghi nhận đến muộn, không ghi đè. */
export function applyDossier(current: DossierState | undefined, next: DossierState) {
  return current && next.revision <= current.revision ? "late" : "apply";
}

export type ConsentEntry = { purpose: Purpose; granted: boolean; at: string };
/** Không có bản ghi là chưa đồng ý. Trùng thời điểm thì rút đồng ý thắng. */
export function hasConsent(history: readonly ConsentEntry[], purpose: Purpose) {
  let latest: ConsentEntry | undefined;
  for (const entry of history) {
    if (entry.purpose !== purpose) continue;
    const diff = latest ? Date.parse(entry.at) - Date.parse(latest.at) : 1;
    if (diff > 0 || (diff === 0 && !entry.granted)) latest = entry;
  }
  return latest?.granted === true;
}

export type WorkHours = {
  start: number; // phút trong ngày, giờ Việt Nam
  end: number;
  days: number[]; // 0 = Chủ nhật
  short?: { day: number; end: number }; // ngày nghỉ sớm
};
export const defaultHours: WorkHours = { start: 8 * 60, end: 17 * 60 + 30, days: [1, 2, 3, 4, 5, 6], short: { day: 6, end: 12 * 60 } };
export const defaultResponseMinutes = 30;
const offset = 7 * 60 * 60_000; // Việt Nam không đổi giờ theo mùa.

function windows(from: number, hours: WorkHours) {
  if (!hours.days.length || hours.end <= hours.start) throw Error("invalid_hours");
  return (function* () {
    for (let d = Math.floor((from + offset) / day); ; d++) {
      const weekday = new Date(d * day).getUTCDay();
      if (!hours.days.includes(weekday)) continue;
      const end = hours.short?.day === weekday ? Math.min(hours.end, hours.short.end) : hours.end;
      if (end <= hours.start) continue;
      yield [d * day - offset + hours.start * 60_000, d * day - offset + end * 60_000];
    }
  })();
}

export function responseDeadline(
  received: Date,
  minutes = defaultResponseMinutes,
  hours = defaultHours,
) {
  let left = minutes * 60_000;
  for (const [open, close] of windows(received.getTime(), hours)) {
    const from = Math.max(open, received.getTime());
    if (from >= close) continue;
    if (left <= close - from) return new Date(from + left);
    left -= close - from;
  }
  throw Error("unreachable");
}

function workingMs(from: number, to: number, hours: WorkHours) {
  let total = 0;
  for (const [open, close] of windows(from, hours)) {
    if (open >= to) break;
    total += Math.max(0, Math.min(close, to) - Math.max(open, from));
  }
  return total;
}

/** Số phút làm việc còn lại (dương) hoặc đã quá (âm). */
export function responseRemaining(deadline: Date, now: Date, hours = defaultHours) {
  const [a, b] = [now.getTime(), deadline.getTime()];
  const ms = a <= b ? workingMs(a, b, hours) : -workingMs(b, a, hours);
  return Math.round(ms / 60_000);
}

/** Số phút làm việc giữa hai thời điểm. */
export const workingMinutes = (from: Date, to: Date, hours = defaultHours) =>
  Math.round(workingMs(from.getTime(), Math.max(from.getTime(), to.getTime()), hours) / 60_000);

export type Staff = { id: string; provinces: string[]; newLeads: number };
/** null: hàng chờ của QLKD. */
export function assignLead(province: string | undefined, staff: readonly Staff[]) {
  if (!province) return null;
  const fit = staff
    .filter((s) => s.provinces.includes(province))
    .sort((a, b) => a.newLeads - b.newLeads || a.id.localeCompare(b.id));
  return fit[0]?.id ?? null;
}

export type Contact = { id: string; phone?: string; email?: string };
/** Chỉ tìm hồ sơ khớp. Không gộp, không ghi đè. */
export function matchContacts(person: Omit<Contact, "id">, known: readonly Contact[]) {
  const phone = person.phone ? normalizePhone(person.phone) : "";
  const email = person.email?.trim().toLowerCase() ?? "";
  return known.filter(
    (k) =>
      (!!phone && !!k.phone && normalizePhone(k.phone) === phone) ||
      (!!email && k.email?.trim().toLowerCase() === email),
  );
}

export const formActions = {
  sample_box: "Gọi xác nhận địa chỉ và gửi hộp mẫu",
  showroom: "Xác nhận lịch hẹn showroom",
  drawing_consult: "Kỹ thuật xem bản vẽ",
} as const;

export type Retention = { leadMonths: number; drawingDays: number };
export const defaultRetention: Retention = { leadMonths: 12, drawingDays: 30 };
/** Số ngày phải xóa xong theo yêu cầu: Nghị định 356/2025/NĐ-CP, Điều 5 khoản 4. */
export const defaultEraseDays = 20;

export function addMonths(date: Date, months: number) {
  const out = new Date(date);
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + months);
  const last = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(date.getUTCDate(), last));
  return out;
}

/** Danh sách chờ người có quyền duyệt xóa. Không tự xóa gì. */
export function dueForDeletion(
  people: readonly { id: string; lastContact: string; hasOrders: boolean; hasDebt: boolean }[],
  now: Date,
  retention = defaultRetention,
) {
  return people
    .filter(
      (p) =>
        !p.hasOrders &&
        !p.hasDebt &&
        addMonths(new Date(p.lastContact), retention.leadMonths) <= now,
    )
    .map((p) => p.id);
}

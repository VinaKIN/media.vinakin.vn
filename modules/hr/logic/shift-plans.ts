import { type Book, type Shift, ShiftSchema } from "../types";
import { clock, mins, shiftWindow } from "./schedule";

export function shiftAt(db: Book, id: string, day: string) {
  return (
    db.shiftRevisions?.findLast((r) => r.shift.id === id && r.from <= day)?.shift ??
    db.shifts.find((s) => s.id === id)
  );
}
export function around(time: string): [string, string] {
  return [clock((mins(time) + 1380) % 1440), clock((mins(time) + 60) % 1440)];
}
export function containsTime(window: [string, string], time: string) {
  return window[0] <= window[1]
    ? time >= window[0] && time <= window[1]
    : time >= window[0] || time <= window[1];
}
export function punchWindow(s: Shift, short: boolean, kind: "in" | "out") {
  if (kind === "in") return s.inWindow;
  if (!short || !s.outWindow) return s.outWindow;
  const delta = mins(s.sat) - mins(s.end);
  return s.outWindow.map((t) => clock((mins(t) + delta + 1440) % 1440)) as [string, string];
}
export function netMinutes(s: Shift) {
  const { start, lunch, resume, end } = shiftWindow(s, false);
  return end - start - (resume - lunch);
}
export function checkShift(s: Shift) {
  const parsed = ShiftSchema.safeParse(s);
  if (!parsed.success) throw Error("Kiểm tra mã ca, giờ ra, giờ thứ Bảy và giờ nghỉ nằm trong ca.");
  const shift = parsed.data;
  if (shift.inWindow && !containsTime(shift.inWindow, shift.start))
    throw Error("Khung chấm Vào phải chứa giờ bắt đầu.");
  if (shift.outWindow && !containsTime(shift.outWindow, shift.end))
    throw Error("Khung chấm Ra phải chứa giờ kết thúc.");
  if (shift.rates?.some((x) => x < 0 || !Number.isFinite(x))) throw Error("Hệ số công phải là số không âm.");
  if (netMinutes(shift) <= 0) throw Error("Giờ công phải lớn hơn 0.");
  for (const rows of [shift.meals, shift.dispatch])
    if (rows) {
      const sorted = [...rows].sort((a, b) => a.from - b.from);
      if (sorted.some((x, i) => i > 0 && x.from <= sorted[i - 1].to))
        throw Error("Các mức công trong cùng bảng không được chồng nhau.");
    }
  return shift;
}

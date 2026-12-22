// Calendar arithmetic on ISO days. Weeks run Monday to Sunday.
import type { Row } from "./sales-model";
import { plus } from "./sales-calc";

export type CalendarMode = "day" | "week" | "month";
export const isDay = (v?: string): v is string =>
  !!v &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
export const monday = (day: string) =>
  plus(day, -((new Date(day).getUTCDay() + 6) % 7));
const shiftMonth = (day: string, n: number) => {
  const d = new Date(day);
  d.setUTCMonth(d.getUTCMonth() + n, 1);
  return d.toISOString().slice(0, 10);
};
export const calendarStep = (day: string, mode: CalendarMode, n: number) =>
  mode === "month"
    ? shiftMonth(day.slice(0, 7) + "-01", n)
    : plus(day, mode === "week" ? 7 * n : n);
// The days one view shows; a month is filled up to whole weeks.
export function calendarDays(day: string, mode: CalendarMode) {
  if (mode === "day") return [day];
  const first = day.slice(0, 7) + "-01",
    start = monday(mode === "week" ? day : first),
    end = mode === "week" ? plus(start, 6) : plus(shiftMonth(first, 1), -1);
  const result: string[] = [];
  for (let d = start; d <= end || result.length % 7; d = plus(d, 1))
    result.push(d);
  return result;
}

// Appointments saved without an end time are taken to last one hour.
const hourLater = (time = "00:00") =>
  String(Number(time.slice(0, 2)) + 1).padStart(2, "0") + time.slice(2);
// Other open appointments of the same person that overlap this one.
export const clashes = (
  rows: Row[],
  want: Pick<Row, "id" | "rep" | "date"> & {
    start: string;
    end: string;
    allDay: boolean;
  },
) =>
  rows.filter(
    (a) =>
      a.id !== want.id &&
      a.group === "Lịch hẹn" &&
      a.status !== "Hoàn thành" &&
      a.rep === want.rep &&
      a.date === want.date &&
      (want.allDay ||
        a.allDay ||
        ((a.time ?? "00:00") < want.end &&
          (a.end || hourLater(a.time)) > want.start)),
  );

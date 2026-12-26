import { blankHoliday, validateHolidays, type Holiday } from "../leave-options";
import { normalizeCell } from "./workbook";
import { z } from "zod";
export const holidayHeaders = ["Tên ngày lễ", "Từ ngày", "Đến ngày", "Ngày nghỉ bù", "Chức danh", "Ghi chú"];
const valid = (d: string) => z.iso.date().safeParse(d).success;
export function readHolidays(rows: string[][], year: number, current: Holiday[], titles: string[]) {
  if (!rows.length || holidayHeaders.some((v, i) => rows[0][i]?.trim() !== v))
    throw Error("Tiêu đề chưa đúng. Dùng mẫu Excel của mục Nghỉ lễ.");
  const list: Holiday[] = [];
  for (const [index, row] of rows.slice(1).entries()) {
    if (!row.some((v) => v?.trim())) continue;
    const [name, begin, end, comp, title = "", note = ""] = row.map((v) => v?.trim());
    const from = normalizeCell("day", begin || ""),
      to = normalizeCell("day", end || ""),
      substitute = normalizeCell("day", comp || "");
    if (
      !name ||
      !valid(from) ||
      !valid(to) ||
      (substitute && !valid(substitute)) ||
      (title && !titles.includes(title)) ||
      !from.startsWith(year + "-") ||
      !to.startsWith(year + "-") ||
      from > to ||
      (substitute && substitute <= to)
    )
      throw Error("Dòng " + (index + 2) + " · Kiểm tra tên, ngày trong năm, ngày bù và chức danh.");
    list.push({ ...blankHoliday(year, name), from, to, substitute, title, note });
  }
  validateHolidays([...current, ...list]);
  return list;
}
export function copyHolidays(rows: Holiday[], year: number) {
  const copy = (d: string) => (d && valid(year + d.slice(4)) ? year + d.slice(4) : "");
  return rows
    .filter(
      (h) =>
        h.year === year - 1 && !rows.some((x) => x.year === year && x.name === h.name && x.title === h.title),
    )
    .map((h) => {
      const ok = copy(h.from) && copy(h.to);
      return {
        ...h,
        year,
        confirmed: false,
        from: ok ? copy(h.from) : "",
        to: ok ? copy(h.to) : "",
        substitute: "",
      };
    });
}

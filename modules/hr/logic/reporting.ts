import { type Book, type Employee, type Schedule, isLeave, kinds } from "../types";
import { type Day, attendance, summary, workday, visible } from "./calendar";
import { dateAt, endMonth, period, weekDay, monthAt, range } from "./schedule";
import { plannedDays } from "./vacations";
import { grants } from "./access";
export const library = [
  ["Đơn và lịch", "Nghỉ, làm thêm và công tác", "Mỗi đơn đã duyệt có ngày trong kỳ xuất hiện một lần."],
  ["Đi làm", "Muộn và sớm theo nhân viên", "Số ngày có phút muộn hoặc sớm sau dung sai và miễn trừ."],
  ["Đi làm", "Có mặt và vắng theo ca", "Đếm theo ngày phải chấm, cùng cách tính với Tổng quan."],
  ["Đơn và lịch", "Nghỉ phép và kế hoạch", "So sánh từng ngày đăng ký đã duyệt với đơn nghỉ đã duyệt."],
  [
    "Đi làm",
    "Tổng giờ theo nhân viên",
    "Giờ từ phút làm việc hợp lệ của bảng công, tách riêng giờ làm thêm.",
  ],
  ["Đi làm", "Giờ làm theo thời gian", "Cộng phút thực tế theo ngày, tuần bắt đầu thứ Hai hoặc tháng."],
  ["Làm thêm", "Danh sách làm thêm", "Từng ngày có phút làm thêm được công nhận, kể cả phần qua đêm."],
  ["Làm thêm", "Làm thêm theo đơn vị", "Tổng phút được công nhận theo đơn vị và thời gian."],
  ["Làm thêm", "Làm thêm theo nhân viên", "Tách giờ ngày thường, ngày nghỉ và ngày lễ theo bảng công."],
  ["Công tác", "Danh sách công tác", "Chỉ lấy đơn công tác đã duyệt có ngày trong kỳ."],
  ["Công tác", "Tổng hợp công tác", "Đếm mỗi chuyến một lần, dự toán và tạm ứng theo toàn đơn."],
] as const;
export type ReportLine = {
  cells: (string | number)[];
  employee: string;
  day: string;
  request?: string;
  sources?: { day: string; employee: string }[];
};
export function reportView(
  db: Book,
  actor: string,
  selected: Employee[],
  rows: Day[],
  from: string,
  to: string,
  today: string,
  index: number,
  interval = "day",
  shift = "",
) {
  const allowed = new Set(mayReadReports(db, actor) ? visible(db, actor).map((p) => p.id) : []);
  const people = selected.filter((p) => allowed.has(p.id));
  const byId = new Map(people.map((p) => [p.id, p]));
  const items = rows.filter(
    (r) => byId.has(r.p.id) && r.d >= from && r.d <= to && (!shift || r.shift.id === shift),
  );
  const timeKey = (d: string) =>
    interval === "week" ? dateAt(d, -((weekDay(d) + 6) % 7)) : interval === "month" ? period(d) : d;
  const groups = new Map<string, Day[]>();
  for (const r of items) {
    const key = index === 2 ? r.shift.id : index === 5 ? timeKey(r.d) : r.p.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }
  let heads: string[] = [];
  const lines: ReportLine[] = [];
  const add = (p: Employee, d: string, cells: ReportLine["cells"], request?: string, source?: Day[]) =>
    lines.push({
      cells,
      day: d,
      employee: p.id,
      request,
      sources: source?.map((r) => ({ day: r.d, employee: r.p.id })),
    });
  const forms = db.forms.filter(
    (f) =>
      f.status === "Đã duyệt" &&
      byId.has(f.employee) &&
      f.from <= to &&
      f.to >= from &&
      (!shift || items.some((r) => r.p.id === f.employee && r.d >= f.from && r.d <= f.to)),
  );
  if (index === 0 || index === 9 || index === 10) {
    heads =
      index === 0
        ? ["Mã đơn", "Nhân viên", "Loại đơn", "Từ", "Đến", "Nội dung"]
        : index === 9
          ? ["Mã đơn", "Nhân viên", "Điểm", "Từ", "Đến", "Dự toán", "Tạm ứng"]
          : ["Nhân viên", "Mã", "Chuyến", "Ngày công tác", "Dự toán", "Tạm ứng"];
    const trips = forms.filter((f) => f.kind === "CONG_TAC");
    if (index === 10) {
      for (const p of people) {
        const list = trips.filter((f) => f.employee === p.id);
        if (list.length)
          add(
            p,
            list[0].from,
            [
              p.name,
              p.id,
              list.length,
              items.filter((r) => r.p.id === p.id).reduce((n, r) => n + r.trip, 0),
              list.reduce((n, f) => n + f.amount, 0),
              list.reduce((n, f) => n + f.advance, 0),
            ],
            list[0].id,
          );
      }
    } else
      for (const f of index === 9
        ? trips
        : forms.filter((f) => isLeave(f.kind) || ["CONG_TAC", "LAM_THEM"].includes(f.kind))) {
        const p = byId.get(f.employee)!;
        add(
          p,
          f.from,
          index === 9
            ? [f.id, p.name, f.project, f.from, f.to, f.amount, f.advance]
            : [
                f.id,
                p.name,
                kinds[f.kind],
                f.from,
                f.to,
                f.start ? f.start + " – " + f.end : f.days + " ngày",
              ],
          f.id,
        );
      }
  } else if (index === 3) {
    heads = ["Nhân viên", "Ngày", "Kế hoạch", "Đơn duyệt", "Đối chiếu"];
    for (const p of people)
      for (const r of plannedDays(db, p, from, to)) {
        if (shift && !items.some((x) => x.p.id === p.id && x.d === r.day)) continue;
        add(p, r.day, [
          p.name,
          r.day,
          +r.planned,
          +r.actual,
          r.planned ? (r.actual ? "Đúng kế hoạch" : "Chưa nghỉ") : "Ngoài kế hoạch",
        ]);
      }
  } else if (index >= 6 && index <= 8) {
    heads =
      index === 6
        ? ["Nhân viên", "Ngày", "Đơn vị", "Phút OT"]
        : index === 7
          ? ["Đơn vị", "Kỳ", "Phút OT"]
          : ["Nhân viên", "Mã", "Thường (phút)", "Nghỉ (phút)", "Lễ (phút)", "Tổng phút"];
    const sums = new Map<string, { p: Employee; day: string; ot: number[]; sources: Day[] }>();
    for (const p of people) {
      const previous = dateAt(from, -1);
      const prior = p.joined <= previous ? workday(db, p, previous, today) : undefined;
      const source = items.filter((r) => r.p.id === p.id);
      if (prior && (!shift || prior.shift.id === shift)) source.unshift(prior);
      for (const r of source)
        for (const part of r.otParts) {
          if (part.day < from || part.day > to) continue;
          const key =
            index === 6
              ? p.id + "/" + part.day
              : index === 7
                ? (p.unit ?? p.org) + "/" + timeKey(part.day)
                : p.id;
          if (!sums.has(key)) sums.set(key, { p, day: part.day, ot: [0, 0, 0], sources: [] });
          const g = sums.get(key)!;
          g.ot[part.type] += part.minutes;
          if (!g.sources.includes(r)) g.sources.push(r);
        }
    }
    for (const { p, day, ot, sources } of sums.values()) {
      const total = ot.reduce((a, b) => a + b, 0);
      add(
        p,
        day,
        index === 6
          ? [p.name, day, p.unit ?? p.org, total]
          : index === 7
            ? [p.unit ?? p.org, timeKey(day), total]
            : [p.name, p.id, ...ot, total],
        undefined,
        sources,
      );
    }
  } else {
    heads =
      index === 1
        ? ["Nhân viên", "Ngày vi phạm", "Phút muộn", "Phút sớm", "Có đơn", "Không đơn"]
        : index === 2
          ? ["Ca", "Phải chấm", "Có mặt", "Vắng"]
          : index === 4
            ? ["Nhân viên", "Mã", "Phút làm", "Giờ làm"]
            : ["Kỳ", "Phút làm", "Giờ làm"];
    for (const [key, group] of groups) {
      const { p, d } = group[0];
      if (index === 1) {
        const late = group.filter((r) => r.late || r.early),
          justified = late.filter((r) =>
            r.forms.some(
              (f) => f.status === "Đã duyệt" && ["DI_TRE", "VE_SOM", "DI_MUON_VE_SOM"].includes(f.kind),
            ),
          ).length;
        if (late.length)
          add(
            p,
            late[0].d,
            [
              p.name,
              late.length,
              late.reduce((s, x) => s + x.late, 0),
              late.reduce((s, x) => s + x.early, 0),
              justified,
              late.length - justified,
            ],
            undefined,
            late,
          );
      } else if (index === 2) {
        const a = attendance(group);
        add(p, d, [group[0].shift.name, a.total, a.count, a.absent.length], undefined, group);
      } else {
        const minutes = index === 4 ? summary(p, group).minutes : group.reduce((n, r) => n + r.minutes, 0);
        add(p, d, [...(index === 4 ? [p.name, p.id] : [key]), minutes, minutes / 60], undefined, group);
      }
    }
  }
  const totals = heads.map((_, i) =>
    i === 0
      ? "Tổng"
      : lines.length && typeof lines[0].cells[i] === "number"
        ? lines.reduce((s, x) => s + Number(x.cells[i]), 0)
        : "",
  );
  return { heads, lines, totals };
}
export function nextReport(s: Schedule, now: string) {
  if (!s.active) return "";
  const d = now.slice(0, 10);
  for (const day of range(d, dateAt(d, 62))) {
    if (s.frequency === "Hằng tuần" && weekDay(day) !== (s.onDay ?? 1) % 7) continue;
    if (
      s.frequency === "Hằng tháng" &&
      +day.slice(8) !== Math.min(s.onDay ?? 1, +endMonth(period(day)).slice(8))
    )
      continue;
    const target = day + "T" + s.time;
    if (target > now) return target;
  }
  return "";
}
export function reportPeriod(kind: Schedule["window"], today: string) {
  if (kind === "month") {
    const month = monthAt(period(today), -1);
    return [month + "-01", endMonth(month)];
  }
  if (kind === "week") {
    const last = dateAt(today, -((weekDay(today) + 6) % 7) - 1);
    return [dateAt(last, -6), last];
  }
  return [dateAt(today, -1), dateAt(today, -1)];
}
export const mayReadReports = (db: Book, actor: string) =>
  grants(db, actor, "Bảng công", "Xem") && grants(db, actor, "Đơn từ", "Xem");

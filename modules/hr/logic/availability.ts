import { type Book, isLeave } from "../types";
import { lastLink, mayLink } from "./handoff";
import { grants } from "./access";
import { range, scheduleOn, dateAt } from "./schedule";
import { segmentMinutes } from "./projects";
import { type Availability } from "../../../shared/data/logic/field-availability";
export function availability(
  db: Book,
  actor: string,
  today: string,
  from: string,
  to: string,
  ids: string[],
): Availability {
  if (
    !mayLink(db, actor, today) ||
    !grants(db, actor, "Đơn từ", "Xuất") ||
    !range(from, to).length ||
    new Set(ids).size !== ids.length
  )
    throw Error("Kiểm tra quyền, mã và kỳ xuất.");
  const people = ids.map((id) => {
    const p = db.employees.find((x) => x.id === id && x.active),
      code = lastLink(db, id)?.code;
    if (!p || !code) throw Error("Chỉ dùng mã nhân viên đã xác minh.");
    const dates = new Set<string>();
    for (const f of db.forms)
      if (f.employee === id && isLeave(f.kind) && f.status === "Đã duyệt" && f.from <= to && f.to >= from) {
        const days = f.leavePlan
          ? f.leavePlan.filter((x) => x.days > 0).map((x) => x.day)
          : range(f.from, f.to).filter((d) => scheduleOn(db, p, d).scheduled);
        for (const d of days) if (d >= from && d <= to) dates.add(d);
      }
    const away: { from: string; to: string }[] = [];
    for (const d of [...dates].sort()) {
      const last = away.at(-1);
      if (last && dateAt(last.to, 1) === d) last.to = d;
      else away.push({ from: d, to: d });
    }
    return { code, away };
  });
  const projects = (db.sites ?? []).flatMap((s) => {
    const order = db.siteLinks?.findLast((x) => x.site === s.id)?.order;
    if (!order || s.from > to || s.to < from) return [];
    const hit = (r: { project: string; day: string }) => r.project === s.id && r.day >= from && r.day <= to;
    const jobs = (db.jobs ?? []).filter(hit),
      actual = (db.segments ?? []).filter(hit);
    return [
      {
        site: s.id,
        order,
        people: new Set([...jobs, ...actual].map((x) => x.employee)).size,
        planned: jobs.reduce((n, x) => n + x.planned, 0),
        allocated: actual.reduce((n, x) => n + segmentMinutes(x), 0),
      },
    ];
  });
  return { version: "VinaKIN-availability-1", from, to, people, projects };
}

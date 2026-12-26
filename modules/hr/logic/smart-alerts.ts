import { type Book, type Employee } from "../types";
import {
  dateAt,
  range,
  visible,
  roleOf,
  weekDay,
  workday,
  period,
  endMonth,
  vietnam,
  scheduleOn,
} from "./calendar";
import { standardFor, rulesOn } from "./rules";
import { supervises } from "./punch-proof";
import { annualAccount } from "./ledger";

export function smartAlerts(db: Book, actor: string, at: string, o = db.system) {
  const today = vietnam(at).slice(0, 10);
  const entries = new Map<
    string,
    {
      key: string;
      text: string;
      person: string;
      day: string;
      id?: string;
      holiday: boolean;
    }
  >();
  if (!o?.notices.some((n) => n.on)) return [];
  const month = period(today),
    start = month + "-01",
    last = endMonth(month),
    week = dateAt(today, -((weekDay(today) + 6) % 7)),
    nextYear = String(+today.slice(0, 4) + 1);
  const people = visible(db, actor);
  for (const n of o.notices.filter((n) => n.on)) {
    const threshold = n.threshold ?? 0;
    const audience = (p: Employee) =>
      n.recipient === "self"
        ? actor === p.id
        : n.recipient === "hr"
          ? roleOf(actor) === "hr" && (!o.alertUnits.length || o.alertUnits.includes(p.unit ?? p.org))
          : supervises(actor, p);
    for (const p of people.filter(audience)) {
      const add = (message: string, day = today, id = "") => {
        const key = [today, n.code, n.code === "holiday" ? "company" : p.id, id].join("/");
        entries.set(key, {
          key,
          text: (n.code === "holiday" ? "" : p.name + " · ") + message,
          person: p.id,
          day,
          id,
          holiday: n.code === "holiday",
        });
      };
      const rule = rulesOn(db, p, today);
      if (n.code === "holiday") {
        if (
          !rule.leave?.holidays.some((h) => h.from.startsWith(nextYear) && h.confirmed) &&
          !rule.policy.holidays.some((d) => d.startsWith(nextYear))
        )
          add("Chưa xác nhận lịch lễ " + nextYear);
      } else if (n.code === "late") {
        for (const f of db.forms.filter((f) => f.status === "Chờ duyệt" && f.employee === p.id)) {
          const remaining =
            (f.flow?.[f.step]?.hours ?? 24) - (Date.parse(at) - Date.parse(f.stageAt)) / 3600000;
          if (remaining <= threshold)
            add(f.id + (remaining <= 0 ? " · Quá hạn duyệt" : " · Sắp đến hạn duyệt"), f.from, f.id);
        }
      } else if (n.code === "expiry") {
        const account = annualAccount(db, p, today);
        for (const lot of account.expiring)
          if (lot.expires <= dateAt(today, threshold))
            add("Có phép sắp hết hạn ngày " + lot.expires.split("-").reverse().join("/"));
      } else if (n.code === "absence") {
        const limit = threshold || rule.policy.longAbsence;
        let count = 0;
        for (let i = 1; i <= 366 && count < limit; i++) {
          const d = dateAt(today, -i);
          if (d < p.joined) break;
          const r = workday(db, p, d, today);
          if (!r.scheduled) continue;
          if (r.items.length || r.forms.some((f) => ["Chờ duyệt", "Đã duyệt"].includes(f.status))) break;
          count++;
          if (count >= limit) add("Vắng " + count + " ngày làm việc liên tiếp", d);
        }
      } else if (n.code === "shift") {
        const days = range(start, last).map((d) => scheduleOn(db, p, d));
        const sum = days.reduce((a, d) => a + d.scheduled, 0);
        const missing =
          standardFor(
            db,
            p,
            last,
            days.reduce((a, d) => a + d.standardDay, 0),
          ) - sum;
        if (!sum || (missing > 0 && missing >= threshold))
          add(!sum ? "Chưa có ngày làm việc trong tháng" : "Phân thiếu " + missing + " công");
      } else {
        const rows = range(n.code === "week" ? week : start, today).map((d) => workday(db, p, d, today));
        if (n.code === "ot") {
          const total = rows.reduce(
            (a, r) => a + r.otParts.filter((t) => period(t.day) === month).reduce((s, t) => s + t.minutes, 0),
            0,
          );
          const limit = rule.overtime.limits.month;
          if (limit && total * 100 >= limit * threshold)
            add("Làm thêm đạt " + Math.floor((total * 100) / limit) + "% hạn mức tháng");
        } else {
          const hours = rows.reduce((a, r) => a + r.minutes, 0) / 60;
          if (hours >= threshold)
            add("Đạt " + threshold + " giờ làm trong " + (n.code === "month" ? "tháng" : "tuần"));
        }
      }
    }
  }
  return [...entries.values()];
}

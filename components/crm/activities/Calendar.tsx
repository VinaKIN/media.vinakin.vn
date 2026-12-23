import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useSales } from "../useSales";
import { isOpenTask, type Row } from "../../../lib/crm/sales-model";
import { vi } from "../../../lib/crm/sales-calc";
import {
  calendarDays,
  calendarStep,
  isDay,
  type CalendarMode,
} from "../../../lib/crm/calendar";

export const calendarTabs: Record<string, CalendarMode> = {
  "Lịch ngày": "day",
  "Lịch tuần": "week",
  "Lịch tháng": "month",
};
const names = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const hours = Array.from({ length: 14 }, (_, i) => i + 7);

export function Calendar({
  mode,
  rows,
  away = false,
  pick,
}: {
  mode: CalendarMode;
  rows: Row[];
  // On another page, records open on the activities page.
  away?: boolean;
  // Shows one record in place instead of opening its page.
  pick?: (id: string) => void;
}) {
  const m = useSales(),
    anchor = isDay(m.params.day) ? m.params.day : m.today,
    days = calendarDays(anchor, mode);
  const on = (day: string) =>
    rows
      .filter((r) => r.date === day)
      .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  const go = (day: string, tab?: string) =>
    m.set({ day, page: "", ...(tab ? { tab } : {}) });
  const show = (values: Record<string, string>) =>
    away
      ? location.assign(m.href("crm-activities", values))
      : m.set({ type: "", from: "", section: "", op: "", edit: "", ...values });
  const create = (day: string, time = "") => show({ view: "new", day, time });
  const late = (r: Row) => isOpenTask(r) && r.date < m.today;
  const event = (r: Row) => (
    <button
      key={r.id}
      type="button"
      className="sx-slot"
      title={[r.group, r.name, m.db[r.customer ?? ""]?.name, r.rep]
        .filter(Boolean)
        .join(" · ")}
      onClick={() => (pick ? pick(r.id) : show({ view: r.id }))}
    >
      <b>
        {r.allDay ? "Cả ngày" : r.time} {r.name}
      </b>
      <small>
        {r.group}
        {r.status === "Hoàn thành"
          ? " · Xong"
          : r.status === "Đã hủy"
            ? " · Đã hủy"
            : late(r)
              ? " · Quá hạn"
              : ""}
      </small>
    </button>
  );
  const title =
    mode === "day"
      ? names[(new Date(anchor).getUTCDay() + 6) % 7] + ", " + vi(anchor)
      : mode === "week"
        ? vi(days[0]) + " – " + vi(days[6])
        : "Tháng " + Number(anchor.slice(5, 7)) + "/" + anchor.slice(0, 4);
  const word = { day: "ngày", week: "tuần", month: "tháng" }[mode];
  return (
    <div className="sx-stack">
      <div className="sx-line">
        <button
          type="button"
          aria-label={"Lùi một " + word}
          onClick={() => go(calendarStep(anchor, mode, -1))}
        >
          <ChevronLeft size={16} />
        </button>
        <button type="button" onClick={() => go(m.today)}>
          Hôm nay
        </button>
        <button
          type="button"
          aria-label={"Tới một " + word}
          onClick={() => go(calendarStep(anchor, mode, 1))}
        >
          <ChevronRight size={16} />
        </button>
        <b aria-live="polite">{title}</b>
        <small>{rows.filter((r) => days.includes(r.date)).length} việc</small>
      </div>
      {mode === "day" ? (
        <div className="sx-hours">
          {[
            ["Cả ngày", on(anchor).filter((r) => r.allDay)] as const,
            ...hours.map(
              (h) =>
                [
                  String(h).padStart(2, "0") + ":00",
                  on(anchor).filter((r) => {
                    const at = Number((r.time ?? "00").slice(0, 2));
                    // Work before 7 or after 20 sits on the first or last row.
                    return !r.allDay && Math.min(20, Math.max(7, at)) === h;
                  }),
                ] as const,
            ),
          ].map(([label, list]) => (
            <div key={label}>
              <span>{label}</span>
              <div>
                {list.map(event)}
                {label !== "Cả ngày" && (
                  <button
                    type="button"
                    className="sx-add"
                    aria-label={"Thêm việc lúc " + label}
                    onClick={() => create(anchor, label)}
                  >
                    <Plus size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={"sx-calendar " + mode}>
          {names.map((n) => (
            <b key={n} className="sx-weekday" aria-hidden="true">
              {n}
            </b>
          ))}
          {days.map((day, i) => {
            const list = on(day),
              cut = mode === "month" ? 3 : list.length,
              other =
                mode === "month" && day.slice(0, 7) !== anchor.slice(0, 7);
            return (
              <section
                key={day}
                aria-label={names[i % 7] + " " + vi(day)}
                data-empty={!list.length || undefined}
                data-other={other || undefined}
              >
                <header>
                  <button
                    type="button"
                    aria-current={day === m.today ? "date" : undefined}
                    aria-label={"Xem ngày " + vi(day)}
                    onClick={() => go(day, "Lịch ngày")}
                  >
                    <span className="sx-daylabel">{names[i % 7]} </span>
                    {day.slice(8)}
                    <span className="sx-daylabel">/{day.slice(5, 7)}</span>
                  </button>
                  <button
                    type="button"
                    className="sx-add"
                    aria-label={"Thêm việc ngày " + vi(day)}
                    onClick={() => create(day)}
                  >
                    <Plus size={14} />
                  </button>
                </header>
                {list.slice(0, cut).map(event)}
                {list.length > cut && (
                  <button
                    type="button"
                    className="sx-slot"
                    onClick={() => go(day, "Lịch ngày")}
                  >
                    Còn {list.length - cut} việc
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

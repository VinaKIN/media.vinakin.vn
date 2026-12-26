import { CalendarDays, ChevronRight, ClipboardList, FileText } from "lucide-react";
import { dateAt, mins, scheduleOn, stamp, weekDay, workday } from "./logic/calendar";
import { grants } from "./logic/access";
import { rulesOn } from "./logic/rules";
import { useHr } from "./ui";

export function ShiftClock({ now, progress }: { now: string; progress: number }) {
  const minutes = mins(now);
  return (
    <div className="cc-dial">
      <svg viewBox="-62 -62 124 124" aria-hidden="true" fill="none" stroke="currentColor">
        <circle r="60" strokeWidth=".6" />
        <circle r="57" strokeWidth=".4" />
        <circle r="54" strokeWidth="1.7" opacity=".25" />
        <circle
          r="54"
          pathLength="100"
          strokeDasharray={progress + " 100"}
          transform="rotate(-90)"
          strokeWidth="1.7"
        />
        {Array.from({ length: 60 }, (_, i) => (
          <path
            d={i % 5 ? "M0 -50v2" : "M0 -50v6"}
            strokeWidth={i % 5 ? ".7" : "1.5"}
            transform={"rotate(" + i * 6 + ")"}
            key={i}
          />
        ))}
        <path
          d="M0 7V-29"
          strokeLinecap="round"
          strokeWidth="3.4"
          transform={"rotate(" + minutes / 2 + ")"}
        />
        <path
          d="M0 9V-41"
          stroke="#fffaf0"
          strokeLinecap="round"
          strokeWidth="2.1"
          transform={"rotate(" + minutes * 6 + ")"}
        />
        <circle r="3" fill="currentColor" />
      </svg>
      <small>{progress}% ca đã qua</small>
    </div>
  );
}

export function MyWeek() {
  const { me, today, db, forms, go, show } = useHr();
  const monday = dateAt(today, -((weekDay(today) + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => dateAt(monday, i));
  const pending = forms.filter((f) => f.employee === me.id && f.status === "Chờ duyệt").length;
  const { options } = rulesOn(db, me, today);
  const requests = !db.system?.hidden.includes("requests") && grants(db, me.id, "Đơn từ", "Xem");
  const detail = options.detail && grants(db, me.id, "Bảng công", "Xem");
  const calendar = () => go("punch", { status: "calendar" });
  return (
    <div className="cc-personal">
      <section className="cc-card cc-tasks">
        <h3>Cá nhân</h3>
        {requests && (
          <button onClick={() => go("requests", { status: "Của tôi" })}>
            <FileText />
            <span>
              Đơn của tôi<small>{pending} đơn chờ duyệt</small>
            </span>
            <ChevronRight />
          </button>
        )}
        <button onClick={calendar}>
          <CalendarDays />
          <span>
            Lịch làm việc<small>Xem lịch theo tháng</small>
          </span>
          <ChevronRight />
        </button>
        {detail && (
          <button onClick={() => show({ type: "calendar", employee: me.id })}>
            <ClipboardList />
            <span>
              Bảng công tháng<small>{stamp(today).slice(3)}</small>
            </span>
            <ChevronRight />
          </button>
        )}
      </section>
      <section className="cc-card cc-week">
        <h3>Lịch tuần này</h3>
        <div>
          {week.map((day, i) => {
            const row = workday(db, me, day, today);
            const plan = scheduleOn(db, me, day);
            const range = row.scheduled
              ? row.shift.start + " – " + (plan.short ? row.shift.sat : row.shift.end)
              : "Ngày nghỉ";
            return (
              <button
                key={day}
                aria-current={day === today ? "date" : undefined}
                aria-label={stamp(day) + " · " + range + " · " + row.status}
                title={range + " · " + row.status}
                data-work={!!row.scheduled}
                disabled={!detail || day < me.joined}
                onClick={() => show({ type: "day", employee: me.id, day })}
              >
                {i === 6 ? "CN" : "T" + (i + 2)}
                <b>{day.slice(-2)}</b>
                <i />
              </button>
            );
          })}
        </div>
        <button className="cc-month" onClick={calendar}>
          Mở lịch tháng <ChevronRight size={15} />
        </button>
      </section>
    </div>
  );
}

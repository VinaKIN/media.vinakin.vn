import {
  AlarmClock,
  ArrowRight,
  CalendarDays,
  CalendarOff,
  ChevronRight,
  ClipboardList,
  UsersRound,
} from "lucide-react";
import { kinds, organs } from "./types";
import { stamp } from "./logic/calendar";
import { Count, TrendPanel, useTrend } from "./Trends";
import { Resources } from "./Projects";
import { anomalies } from "./logic/projects";
import { Badge, Empty, Panel, Avatar, useHr } from "./ui";
export function Metrics() {
  const spark = useTrend();
  const { rows, selected, go, filter, from, to, db } = useHr();
  const base = { org: filter.org, shift: filter.shift };
  const dates = { ...base, from, to };
  const people = selected.filter((p) => !filter.shift || p.shift === filter.shift);
  const requests = db.forms.filter(
    (f) => people.some((p) => p.id === f.employee) && (!filter.from || (f.from <= to && f.to >= from)),
  );
  const plan = requests.filter(
    (f) =>
      ["NGHI_PHEP", "NGHI_KHONG_LUONG", "OM", "THAI_SAN", "RIENG", "BU"].includes(f.kind) &&
      f.status === "Chờ duyệt",
  );
  const count = (items: typeof rows) => new Set(items.map((r) => r.p.id)).size;
  const metrics = [
    ["Nhân sự", people.length, UsersRound, () => go("people", { ...base, status: "Đang làm" })],
    [
      "Muộn / Sớm",
      count(rows.filter((r) => r.late || r.early)),
      AlarmClock,
      () => go("detail", { ...dates, status: "Muộn hoặc sớm" }),
    ],
    [
      "Thực tế nghỉ",
      count(rows.filter((r) => r.leave)),
      CalendarOff,
      () => go("detail", { ...dates, status: "Nghỉ" }),
    ],
    [
      "Kế hoạch nghỉ",
      plan.length,
      CalendarDays,
      () => go("plan", { ...base, from: filter.from, to: filter.to, status: "Chờ duyệt" }),
    ],
    [
      "Đơn chờ duyệt",
      requests.filter((f) => f.status === "Chờ duyệt").length,
      ClipboardList,
      () => go("requests", { ...base, from: filter.from, to: filter.to, status: "Chờ duyệt" }),
    ],
  ] as const;
  return (
    <section className="metrics h-kpis" aria-label="Chỉ số nhân sự">
      {metrics.map(([t, n, Icon, action], i) => (
        <button
          key={t}
          onClick={action}
          className="panel metric"
          data-tone={n > 0 ? ["base", "late", "base", "good", "wait"][i] : "base"}
        >
          <span className="metric-label">
            <i aria-hidden="true">
              <Icon size={17} />
            </i>
            {t}
          </span>
          <Count value={n} />
          {spark(i, n)}
        </button>
      ))}
    </section>
  );
}
export function Home() {
  const { db, rows, go, show, from, to, filter, today, forms, label } = useHr();
  const expected = rows.filter((r) => r.scheduled > 0);
  const leave = expected.filter((r) => r.leave === r.scheduled).length;
  const present = expected.filter(
    (r) => (r.scheduled > r.leave && r.items.some((v) => v.kind === "in")) || (r.scheduled > r.leave && r.fix),
  ).length;
  const total = expected.length,
    ratio = total ? Math.round((present / total) * 100) : 0;
  const base = { org: filter.org, shift: filter.shift, from, to };
  const issues = rows.filter((r) => anomalies(db, r, today).length);
  const waiting = forms.filter((f) => f.status === "Chờ duyệt");
  const entries = rows
    .flatMap((r) => r.items.map((v) => ({ v, p: r.p })))
    .sort((a, b) => (b.v.day + b.v.time).localeCompare(a.v.day + a.v.time));

  return (
    <>
      <div className="h-overview">
        <Panel
          title="Tình hình chấm công"
          action={
            <button className="h-text" onClick={() => go("detail", base)}>
              Chi tiết
              <ArrowRight size={14} />
            </button>
          }
        >
          <div className="h-chart">
            <div
              className="h-ring"
              style={{
                background: total
                  ? "conic-gradient(var(--h-blue) 0 " +
                    (present * 100) / total +
                    "%, var(--h-gold) 0 " +
                    ((present + leave) * 100) / total +
                    "%, var(--h-line) 0)"
                  : "var(--h-line)",
              }}
            >
              <div>
                <strong>{total ? ratio + "%" : "—"}</strong>
                <small>Đã vào</small>
              </div>
            </div>
            <div className="h-legend">
              {["Đã vào", "Nghỉ cả ca", "Chưa có mốc"].map((t, i) => (
                <button
                  key={t}
                  onClick={() => go("detail", { ...base, status: ["Có mốc vào", "Nghỉ cả ca", "Chưa có mốc"][i] })}
                >
                  <i />
                  {t}
                  <b>{[present, leave, total - present - leave][i]}</b>
                </button>
              ))}
            </div>
          </div>
          <div className="h-bottom">
            Theo lịch · {total} {from === to ? "người" : "lượt"}{" "}
            <span>
              {stamp(from)}
              {from !== to ? " – " + stamp(to) : ""}
            </span>
          </div>
        </Panel>
        <TrendPanel />
      </div>
      <div className="h-overview h-lower">
        <Panel
          title={"Cần đối chiếu · " + issues.length}
          action={
            <button className="h-text" onClick={() => show({ type: "reconcile" })}>
              Xem tất cả
              <ArrowRight size={14} />
            </button>
          }
        >
          {!issues.length ? (
            <Empty>Đã xử lý hết các mục cần xem.</Empty>
          ) : (
            issues.slice(0, 6).map((r) => (
              <button
                key={r.d + r.p.id}
                className="h-line"
                onClick={() => show({ type: "day", employee: r.p.id, day: r.d })}
              >
                <Avatar p={r.p} />
                <div>
                  <b>{r.p.name}</b>
                  <small>
                    {r.shift.id} · {stamp(r.d)} · {r.items[0]?.time ?? "Chưa vào"}
                  </small>
                </div>
                <Badge text={anomalies(db, r, today)[0] ?? r.status} />
                <ChevronRight size={15} />
              </button>
            ))
          )}
        </Panel>
        <div className="h-stack">
          <Panel
            title={"Đơn chờ duyệt · " + waiting.length}
            action={
              <button className="h-text" onClick={() => go("requests", { ...filter, status: "Chờ duyệt" })}>
                Xem đơn
                <ArrowRight size={14} />
              </button>
            }
          >
            {waiting.length ? (
              waiting.slice(0, 3).map((f) => (
                <button className="h-line" key={f.id} onClick={() => show({ type: "thread", id: f.id })}>
                  <span className="h-icon">
                    <ClipboardList size={18} />
                  </span>
                  <div>
                    <b>{kinds[f.kind]}</b>
                    <small>
                      {label(f.employee)} · {stamp(f.from)}
                    </small>
                  </div>
                  <ChevronRight size={16} />
                </button>
              ))
            ) : (
              <Empty>Chưa có đơn chờ duyệt.</Empty>
            )}
          </Panel>
          <Panel
            title="Mới ghi nhận"
            action={
              <button className="h-text" onClick={() => go("logs", base)}>
                Lịch sử
                <ArrowRight size={14} />
              </button>
            }
          >
            {entries.length ? (
              entries.slice(0, 3).map(({ v, p }) => (
                <button key={v.id} className="h-line" onClick={() => show({ type: "review", id: v.id })}>
                  <Avatar p={p} />
                  <div>
                    <b>{p.name}</b>
                    <small>
                      {v.method} · {organs[v.site]}
                    </small>
                  </div>
                  <b>
                    {v.kind === "in" ? "VÀO" : "RA"} {v.time}
                  </b>
                </button>
              ))
            ) : (
              <Empty />
            )}
          </Panel>
        </div>
      </div>
      <Resources />
    </>
  );
}

import { useState } from "react";
import { CalendarRange, ChevronRight } from "lucide-react";
import { type Day, stamp, dateAt, range, endMonth, workday } from "./logic/calendar";
import { anomalies, projectTotals } from "./logic/projects";
import { organs } from "./types";
import { Panel, Grid, Empty, useHr, num } from "./ui";
const views = [
  "Tỷ lệ có mặt",
  "Xu hướng 30 ngày",
  "So sánh đơn vị",
  "Giờ công trình",
  "Lịch nhiệt",
  "Công ty và công tác",
  "Đi trễ và về sớm",
  "Kế hoạch và thực tế",
  "Nguyên nhân bất thường",
  "Mốc theo địa điểm",
];
type Bar = { title: string; value: number; list: Day[]; hint?: string };
function buildBars(rows: Day[], view: number, db: Parameters<typeof projectTotals>[0], today: string) {
  const data: Bar[] = [];
  const count = (title: string, list: Day[]) => data.push({ title, list, value: list.length });
  const scheduled = rows.filter((r) => r.scheduled > r.leave);
  const withIn = scheduled.filter((r) => r.arrive);
  if (view === 0) {
    count("Có mặt", withIn);
    count(
      "Chưa có mốc vào",
      scheduled.filter((r) => !r.arrive),
    );
    count(
      "Nghỉ đủ ca",
      rows.filter((r) => r.leave && r.leave === r.scheduled),
    );
  }
  if (view === 1 || view === 4 || view === 2) {
    const keys = view === 2 ? Object.keys(organs) : Array.from(new Set(rows.map((r) => r.d))).sort();
    for (const k of keys) {
      const match = (r: Day) => (view === 2 ? r.p.org === k : r.d === k);
      const list = scheduled.filter(match),
        n = list.filter((r) => r.arrive).length;
      data.push({
        title: view === 2 ? organs[k as keyof typeof organs] : stamp(k),
        value: list.length ? Math.round((n / list.length) * 100) : 0,
        list,
        hint: list.length
          ? n + "/" + list.length + " · " + Math.round((n / list.length) * 100) + "%"
          : "Không có lịch",
      });
    }
  }
  if (view === 3 || view === 7) {
    for (const group of projectTotals(db, rows)) {
      const keys = new Set([...group.plans, ...group.logged].map((s) => s.employee + s.day));
      const list = rows.filter((r) => keys.has(r.p.id + r.d));
      const title = group.site.name,
        used = +(group.used / 60).toFixed(2),
        planned = +(group.planned / 60).toFixed(2);
      data.push({
        title,
        value: view === 3 ? used : planned ? Math.round((100 * group.used) / group.planned) : 0,
        list,
        hint: view === 3 ? num(used) + " giờ" : num(used) + " / " + num(planned) + " giờ",
      });
    }
  }
  if (view === 5 || view === 9) {
    const map = new Map<string, Day[]>();
    for (const r of rows)
      for (const v of r.items) {
        const title =
          view === 5
            ? v.site === "CT"
              ? "Công tác"
              : "Công ty"
            : v.pointName || v.project || organs[v.site];
        map.set(title, [...(map.get(title) ?? []), r]);
      }
    for (const [title, list] of map)
      data.push({ title, value: list.length, list: [...new Set(list)], hint: list.length + " mốc" });
  }
  if (view === 6) {
    for (const key of ["late", "early"] as const) {
      const list = rows.filter((r) => r[key]),
        value = list.reduce((n, r) => n + r[key], 0);
      data.push({
        title: key === "late" ? "Đi trễ" : "Về sớm",
        value,
        list,
        hint: value + " phút · " + list.length + " lượt",
      });
    }
  }
  if (view === 8) {
    const map = new Map<string, Day[]>();
    for (const r of rows)
      for (const key of anomalies(db, r, today)) {
        const list = map.get(key) ?? [];
        list.push(r);
        map.set(key, list);
      }
    for (const [key, list] of map) count(key, list);
  }
  return data;
}

export function AttendanceInsights() {
  const { rows, selected, db, to, today, filter, show, go } = useHr();
  const [view, set] = useState(0),
    [key, pick] = useState("");
  const dates =
    view === 1
      ? range(dateAt(to, -29), to)
      : view === 4
        ? range(to.slice(0, 7) + "-01", endMonth(to.slice(0, 7)))
        : [];
  const reports = dates.length
    ? dates.flatMap((d) =>
        selected
          .filter((p) => p.joined <= d)
          .map((p) => workday(db, p, d, today))
          .filter((r) => !filter.shift || r.shift.id === filter.shift),
      )
    : rows;
  const data = buildBars(reports, view, db, today);
  const max = Math.max(1, ...data.map((s) => s.value));
  const detail = data.find((x) => x.title === key);
  const planned = data[0]?.value + data[1]?.value;
  const rate = planned ? Math.round((data[0].value * 100) / planned) : 0;
  return (
    <Panel
      title="Phân tích chấm công"
      action={
        <select
          aria-label="Chọn biểu đồ"
          value={view}
          onChange={(e) => {
            set(+e.target.value);
            pick("");
          }}
        >
          {views.map((v, i) => (
            <option key={v} value={i}>
              {v}
            </option>
          ))}
        </select>
      }
    >
      <div className="h-pad h-stack">
        {view === 0 && (
          <div className="h-row">
            <div
              className="vk-ring"
              style={{ background: "conic-gradient(var(--h-blue) " + rate + "%,var(--h-line) 0)" }}
            >
              <b>{planned ? rate + "%" : "—"}</b>
            </div>
            <div>
              <b>
                {data[0].value}/{planned} lượt có mặt theo lịch
              </b>
              <p>Nghỉ đủ ca được thống kê riêng.</p>
            </div>
          </div>
        )}
        {view === 4 && <small>Màu đậm hơn khi tỷ lệ có mặt cao hơn. Chọn ngày để xem chi tiết.</small>}
        {view === 9 && (
          <button className="h-text" onClick={() => show({ type: "map", day: to })}>
            <CalendarRange size={16} />
            Xem bản đồ ngày {stamp(to)}
          </button>
        )}
        {!data.length ? (
          <Empty>Không có dữ liệu phù hợp trong kỳ.</Empty>
        ) : (
          <div className={view === 4 ? "vk-heat" : "vk-bars"}>
            {data.map((s) => (
              <button
                type="button"
                key={s.title}
                onClick={() => pick(key === s.title ? "" : s.title)}
                aria-pressed={key === s.title}
                title={s.title + " · " + (s.hint ?? s.value)}
              >
                <b>{view === 4 ? s.title.slice(0, 2) : s.title}</b>
                <span>
                  <i style={{ width: (s.value / max) * 100 + "%" }} />
                </span>
                <small>{view === 4 ? (s.list.length ? s.value + "%" : "—") : (s.hint ?? s.value)}</small>
              </button>
            ))}
          </div>
        )}
        {detail && (
          <>
            <b>{detail.title} · Chi tiết theo ngày</b>
            <Grid
              heads={["Nhân viên", "Ngày", "Vào", "Ra", "Trạng thái"]}
              rows={detail.list.map((r) => [
                <button
                  className="h-link"
                  key={r.p.id + r.d}
                  onClick={() => show({ type: "day", day: r.d, employee: r.p.id })}
                >
                  {r.p.name}
                  <ChevronRight size={14} />
                </button>,
                stamp(r.d),
                r.arrive || "—",
                r.depart || "—",
                r.status,
              ])}
            />
          </>
        )}
        {view === 8 && <button onClick={() => show({ type: "reconcile" })}>Đối chiếu và xử lý</button>}
        {view === 6 && (
          <button onClick={() => go("requests", { ...filter, status: "" })}>Xem đơn trong kỳ</button>
        )}
      </div>
    </Panel>
  );
}

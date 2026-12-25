import { useEffect, useRef, useState } from "react";
import { dateAt, range, stamp, weekDay, workday } from "./logic/calendar";
import { isLeave } from "./types";
import { Grid, Panel, useHr } from "./ui";

export function Count({ value }: { value: number }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !value || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const start = performance.now();
    function render(now: number) {
      const pct = Math.min(1, (now - start) / 620);
      if (el) el.textContent = String(Math.round(value * (1 - (1 - pct) ** 3)));
      if (pct < 1) frame = requestAnimationFrame(render);
    }
    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <strong aria-label={String(value)} ref={ref}>
      {value}
    </strong>
  );
}

export function useTrend() {
  const { selected, db, filter, today, to, from } = useHr();
  const last = range(dateAt(to, -6), to);
  const period = range(from, to);
  const window = period.length || 1;
  const prior = range(dateAt(from, -window), dateAt(from, -1));
  const people = selected.filter((p) => !filter.shift || p.shift === filter.shift);
  const summary = (days: string[]) => {
    const staff = people.filter((p) => p.joined <= days[days.length - 1]);
    const all = selected
      .flatMap((p) => days.filter((d) => p.joined <= d).map((d) => workday(db, p, d, today)))
      .filter((r) => !filter.shift || r.shift.id === filter.shift);
    const forms = db.forms.filter(
      (f) =>
        f.status === "Chờ duyệt" &&
        staff.some((p) => p.id === f.employee) &&
        f.from <= days[days.length - 1] &&
        f.to >= days[0],
    );
    const n = (list: typeof all) => new Set(list.map((r) => r.p.id)).size;
    return [
      staff.length,
      n(all.filter((r) => r.late || r.early)),
      n(all.filter((r) => r.leave)),
      forms.filter((f) => isLeave(f.kind)).length,
      forms.length,
    ];
  };
  const daily = last.map((d) => summary([d])),
    previous = summary(prior);
  return function renderSpark(index: number, value: number) {
    const values = daily.map((v) => v[index]),
      top = Math.max(1, ...values);
    const diff = value - previous[index];
    const canCompare = previous[0] > 0 && (index < 3 || !!filter.from);
    const label = canCompare
      ? diff === 0
        ? "Bằng kỳ trước"
        : (diff > 0 ? "+" : "") + diff + " so kỳ trước"
      : index > 2
        ? "Theo ngày đơn"
        : "7 ngày";
    return (
      <span className="hx-spark" title={"7 ngày đến " + stamp(to) + " · " + values.join(" / ")}>
        <small>{label}</small>
        <svg aria-hidden="true" viewBox="0 0 78 24" preserveAspectRatio="none">
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={values.map((v, i) => i * 12 + 3 + "," + (21 - (v / top) * 17)).join(" ")}
          />
          <circle cx="75" cy={21 - (values[6] / top) * 17} r="2.6" fill="currentColor" />
        </svg>
      </span>
    );
  };
}

export function TrendPanel() {
  const { selected, db, filter, today, to, go } = useHr();
  const [span, set] = useState("7N"),
    [table, tab] = useState(false),
    [point, focus] = useState("");
  const first = span === "Tháng" ? to.slice(0, 7) + "-01" : dateAt(to, span === "7N" ? -6 : -29);
  const dates = range(first, to);
  const values = dates.map((d) => {
    const list = selected
      .map((p) => workday(db, p, d, today))
      .filter((r) => r.scheduled && (!filter.shift || r.shift.id === filter.shift));
    const n = list.filter((r) => r.scheduled > r.leave && (r.fix || r.items.some((v) => v.kind === "in"))).length;
    return { d, n, total: list.length, pct: list.length ? Math.round((n / list.length) * 100) : null };
  });
  const selectedDay = values.find((v) => v.d === point) ?? values[values.length - 1];
  const show = (d: string) => go("detail", { org: filter.org, shift: filter.shift, from: d, to: d });
  const label = (v: typeof selectedDay) =>
    stamp(v.d) + " · " + (v.total ? v.n + "/" + v.total + " đã vào · " + v.pct + "%" : "Không có lịch");
  const series = values
    .reduce<string[][]>(
      (groups, v, i) => {
        if (v.pct === null) groups.push([]);
        else groups[groups.length - 1].push([(i * 100) / Math.max(1, values.length - 1), 100 - v.pct].join(","));
        return groups;
      },
      [[]],
    )
    .filter((a) => a.length);
  return (
    <Panel
      title="Tỷ lệ có mặt"
      action={
        <div className="hx-period">
          {["7N", "30N", "Tháng"].map((s) => (
            <button
              key={s}
              aria-pressed={s === span}
              onClick={() => {
                set(s);
                focus("");
              }}
            >
              {s}
            </button>
          ))}
          <button aria-pressed={table} onClick={() => tab(!table)}>
            {table ? "Đồ thị" : "Bảng"}
          </button>
        </div>
      }
    >
      {table ? (
        <Grid
          heads={["Ngày", "Đã vào", "Theo lịch", "Tỷ lệ"]}
          rows={values.map((v) => [
            <button className="h-link" key={v.d} onClick={() => show(v.d)}>
              {stamp(v.d)}
            </button>,
            v.n,
            v.total,
            v.pct === null ? "—" : v.pct + "%",
          ])}
        />
      ) : span === "7N" ? (
        <div className="h-bars">
          {values.map((v) => (
            <button
              key={v.d}
              aria-label={label(v)}
              onPointerEnter={() => focus(v.d)}
              onFocus={() => focus(v.d)}
              onClick={() => show(v.d)}
              title={label(v)}
            >
              <small>{v.total ? v.pct + "%" : "—"}</small>
              <i>
                <span style={{ height: (v.pct ?? 0) + "%" }} />
              </i>
              <small>{weekDay(v.d) === 0 ? "CN" : "T" + (weekDay(v.d) + 1)}</small>
            </button>
          ))}
        </div>
      ) : (
        <div className="hx-plot">
          <svg
            viewBox="-2 -4 104 108"
            preserveAspectRatio="none"
            role="img"
            aria-label="Tỷ lệ có mặt từ 0 đến 100 phần trăm"
          >
            <defs>
              <linearGradient id="hr-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity=".35" />
                <stop offset="100%" stopColor="currentColor" stopOpacity=".02" />
              </linearGradient>
            </defs>
            {series.map((a) => (
              <g key={a[0]}>
                <polygon
                  fill="url(#hr-fill)"
                  points={
                    a[0].split(",")[0] + ",100 " + a.join(" ") + " " + a[a.length - 1].split(",")[0] + ",100"
                  }
                />
                <polyline
                  points={a.join(" ")}
                  stroke="currentColor"
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                />
              </g>
            ))}
            {values.map(
              (v, i) =>
                v.pct !== null && (
                  <circle
                    key={v.d}
                    cx={(100 * i) / Math.max(1, values.length - 1)}
                    cy={100 - v.pct}
                    r={v === selectedDay ? 1.7 : 0.8}
                    fill="currentColor"
                  />
                ),
            )}
          </svg>
          <label>
            {stamp(first).slice(0, 5)}
            <input
              type="range"
              min={0}
              max={dates.length - 1}
              value={dates.indexOf(selectedDay.d)}
              aria-label="Chọn ngày trên biểu đồ"
              aria-valuetext={label(selectedDay)}
              onChange={(e) => focus(dates[+e.target.value])}
            />
            {stamp(to).slice(0, 5)}
          </label>
        </div>
      )}
      <div className="h-bottom">
        <small>{label(selectedDay)}</small>
        <button className="h-text" onClick={() => show(selectedDay.d)}>
          Chi tiết
        </button>
      </div>
    </Panel>
  );
}

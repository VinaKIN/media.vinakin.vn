import { useEffect, useRef, useState } from "react";
import { ChartCard, noData, scale, type Point } from "./Charts";
import { cash, num, short, sum, vi } from "../../../lib/crm/sales-calc";
import { calendarSeries, percent } from "../../../lib/crm/workspace-overview";
import type { Figures } from "../../../lib/crm/workspace";
import type { Open } from "../workspace/Boards";

export function Switch({
  label,
  choices,
  second,
  choose,
}: {
  label: string;
  choices: [string, string];
  second: boolean;
  choose: (next: boolean) => void;
}) {
  return (
    <div role="group" className="ws-switch" aria-label={label}>
      {choices.map((text, i) => (
        <button
          type="button"
          key={text}
          aria-pressed={second === Boolean(i)}
          onClick={() => choose(Boolean(i))}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

// Focus takes over when the pointer leaves a chart. The selected period
// is the resting readout, including when the date filter changes.
function useHighlight() {
  const [hover, point] = useState(""),
    [focus, select] = useState("");
  return {
    key: hover || focus,
    point,
    events: (key: string) => ({
      onMouseEnter: () => point(key),
      onMouseLeave: () => point(""),
      onFocus: () => select(key),
      onBlur: () => select(""),
    }),
  };
}

export function Revenue({ f, open }: { f: Figures; open: Open }) {
  const [quarterly, change] = useState(false);
  const data = calendarSeries(f, quarterly);
  const viewport = useRef<HTMLDivElement>(null);
  const period = data.findIndex((d) => d.selected);
  useEffect(() => {
    const box = viewport.current;
    if (!box || period < 0) return;
    // Keep the selected period in view on narrow screens without moving the page.
    const reveal = () => {
      const button = box.querySelectorAll("button")[period];
      if (!button) return;
      const bounds = box.getBoundingClientRect();
      const rect = button.getBoundingClientRect();
      if (rect.left < bounds.left) box.scrollLeft += rect.left - bounds.left;
      if (rect.right > bounds.right) box.scrollLeft += rect.right - bounds.right;
    };
    const resize = new ResizeObserver(reveal);
    resize.observe(box);
    reveal();
    return () => resize.disconnect();
  }, [period, quarterly]);
  const active = useHighlight();
  const current =
    data.find((d) => d.key === active.key) ??
    data.find((d) => d.selected) ??
    data.filter((d) => !d.missing).at(-1) ??
    data[0];
  const s = scale(
    data.flatMap((d) => [d.missing ? 0 : d.value, d.target ?? 0]),
  );
  // Keep the zero line legible when returns are much smaller than sales.
  const marks = [0];
  for (const n of [
    s.top,
    s.bottom,
    s.top / 2,
    s.bottom / 2,
    s.top * 0.75,
    s.top / 4,
  ]) {
    if (marks.every((m) => Math.abs(s.at(m) - s.at(n)) >= 12)) marks.push(n);
  }
  const base = Math.max(s.top, -s.bottom);
  const [divisor, unit] =
    base >= 1e9
      ? [1e9, "Tỷ đồng"]
      : base >= 1e6
        ? [1e6, "Triệu đồng"]
        : base >= 1e3
          ? [1e3, "Nghìn đồng"]
          : [1, "Đồng"];
  const withGoal = data.some((d) => d.target);
  const describe = (d: typeof current) =>
    [
      d.label,
      d.missing ? noData : cash(d.value) + " · " + d.count + " đơn",
      d.target ? "Mục tiêu " + cash(d.target) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <ChartCard
      featured="ws-revenue"
      title={
        withGoal
          ? "Doanh số và mục tiêu"
          : "Doanh số " + (f.brand || "trong năm")
      }
      tools={
        <Switch
          label="Đơn vị thời gian"
          choices={["Tháng", "Quý"]}
          second={quarterly}
          choose={change}
        />
      }
      unit={
        <>
          <span>
            <i className="ws-dot" />
            Doanh số
          </span>
          {withGoal && (
            <span>
              <i className="ws-line" />
              Mục tiêu
            </span>
          )}
          <span>
            {unit} · {f.input.today.slice(0, 4)}
          </span>
        </>
      }
      table={{
        head: [quarterly ? "Quý" : "Tháng", "Thực tế", "Mục tiêu"],
        rows: data.map((d) => [
          d.label,
          d.missing ? noData : cash(d.value),
          d.target ? cash(d.target) : "—",
        ]),
      }}
    >
      <div className="ws-axis">
        {marks.map((n) => (
          <span aria-hidden="true" key={n} style={{ bottom: s.at(n) + "%" }}>
            {num(n / divisor)}
          </span>
        ))}
        <div className="ws-axis-scroll" ref={viewport}>
          <div
            className="ws-columns"
            style={{ minWidth: data.length * 40 }}
            role="group"
            aria-label="Doanh số gồm VAT"
          >
            {data.map((d, i) => (
              <button
                key={d.label}
                type="button"
                disabled={d.missing}
                data-current={current === d || undefined}
                aria-label={describe(d)}
                title={describe(d)}
                {...active.events(d.key)}
                onKeyDown={(e) => {
                  const offset =
                    e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                  if (!offset) return;
                  e.preventDefault();
                  e.currentTarget.parentElement
                    ?.querySelectorAll("button")
                    [i + offset]?.focus();
                }}
                onClick={() => open(quarterly ? "quy" : "thang", d.key)}
              >
                {d.missing ? (
                  "—"
                ) : (
                  <i
                    data-negative={d.value < 0 || undefined}
                    style={{
                      bottom: s.at(Math.min(0, d.value)) + "%",
                      height: Math.abs(s.at(d.value) - s.at(0)) + "%",
                    }}
                  />
                )}
                {!!d.target && <b style={{ bottom: s.at(d.target) + "%" }} />}
                <span>{quarterly ? "Q" + d.key : d.key}</span>
              </button>
            ))}
            {withGoal && (
              <svg
                aria-hidden="true"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {data.map((d, i) => {
                  const previous = data[i - 1]?.target;
                  if (!d.target || !previous) return null;
                  return (
                    <line
                      key={d.key}
                      x1={((i - 0.5) * 100) / data.length}
                      y1={100 - s.at(previous)}
                      x2={((i + 0.5) * 100) / data.length}
                      y2={100 - s.at(d.target)}
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeDasharray="5 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                })}
              </svg>
            )}
          </div>
        </div>
      </div>
      <div className="ws-readout" aria-live="polite">
        <span>
          {current.label} · {current.missing ? noData : current.count + " đơn"}
        </span>
        {!current.missing && (
          <strong>
            {short(current.value)}
            {current.target
              ? " / " +
                short(current.target) +
                " · " +
                percent(current.value, current.target)
              : ""}
          </strong>
        )}
      </div>
    </ChartCard>
  );
}

export function Aging({
  items,
  f,
  open,
}: {
  items: Point[];
  f: Figures;
  open: Open;
}) {
  const active = useHighlight();
  const current = items.find((d) => d.key === active.key);
  const total = sum(items, (d) => d.value),
    late = total - (items[0]?.value ?? 0);
  const title = "Tuổi nợ " + f.scope.toLowerCase();
  const describe = (d: Point) =>
    d.label +
    " · " +
    cash(d.value) +
    (total ? " · " + percent(d.value, total) : "");
  return (
    <ChartCard
      featured="ws-aging"
      title={title}
      tools={<small>Đến {vi(f.input.today).slice(0, 5)}</small>}
      unit={
        "Tất cả đơn còn nợ" + (f.brand ? " · " + f.brand : "") + " · Triệu đồng"
      }
      table={{
        head: ["Nhóm tuổi", "Còn phải thu"],
        rows: total > 0 ? items.map((d) => [d.label, cash(d.value)]) : [],
      }}
    >
      {total > 0 ? (
        <>
          <div className="ws-distribution">
            <div className="ws-ring" aria-hidden="true">
              <svg viewBox="0 0 120 120">
                {items.map((d, i) => {
                  if (!d.value) return null;
                  const start =
                    (100 * sum(items.slice(0, i), (x) => x.value)) / total;
                  const length = (d.value * 100) / total;
                  return (
                    <circle
                      key={d.key}
                      className={"ws-age-" + i}
                      cx="60"
                      cy="60"
                      r="49"
                      pathLength="100"
                      transform="rotate(-90 60 60)"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={current === d ? 20 : 16}
                      strokeDasharray={
                        Math.max(length * 0.95, length - 0.65) + " 100"
                      }
                      strokeDashoffset={-start}
                      opacity={!current || d === current ? 1 : 0.4}
                      onMouseEnter={() => active.point(d.key)}
                      onMouseLeave={() => active.point("")}
                      onClick={() => open("tuoi-no", d.key)}
                    >
                      <title>{describe(d)}</title>
                    </circle>
                  );
                })}
              </svg>
              <div>
                <b>{short(current?.value ?? total)}</b>
                <small>{current?.label ?? "Tổng nợ"}</small>
              </div>
            </div>
            <div className="ws-legend">
              {items.map((d, i) => (
                <button
                  type="button"
                  key={d.key}
                  {...active.events(d.key)}
                  aria-label={describe(d)}
                  title={describe(d)}
                  onClick={() => open("tuoi-no", d.key)}
                >
                  <i className={"ws-dot ws-age-" + i} />
                  {d.label}
                  <strong>
                    {d.value > 0 && d.value < 10000
                      ? "< 0,01"
                      : num(d.value / 1e6)}
                  </strong>
                </button>
              ))}
            </div>
          </div>
          <div className="ws-readout" aria-live="polite">
            <span>{current?.label ?? "Quá hạn"}</span>
            <strong>
              {short(current?.value ?? late)} ·{" "}
              {percent(current?.value ?? late, total)}
            </strong>
          </div>
        </>
      ) : (
        <p className="ws-empty">Không có công nợ trong phạm vi này.</p>
      )}
    </ChartCard>
  );
}

import { Fragment, useState, type ReactNode } from "react";
import { ChartColumn, Inbox, Table2 } from "lucide-react";
import { Mark } from "../Mark";

// Shared dashboard charts. Plain HTML and SVG, axes start at zero. A value below
// zero is drawn hatched on the other side of the zero line, a zero is a short
// mark on that line, and a period without data carries a dash instead.
export type Point = {
  key: string;
  label: string;
  value: number;
  target?: number;
  note?: string;
  href?: string;
  now?: boolean;
  // Nothing has been recorded yet, which is not the same as zero.
  missing?: boolean;
  tone?: "warn" | "late";
};
export const noData = "Chưa có dữ liệu";

export function ChartCard({
  title,
  featured,
  unit,
  tools,
  table,
  children,
}: {
  title: string;
  featured?: string;
  unit: ReactNode;
  tools?: ReactNode;
  table: { head: string[]; rows: string[][] };
  children: ReactNode;
}) {
  const [tabular, setTabular] = useState(false);
  const data = (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {table.head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, i) => (
                <td key={i}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  if (featured) {
    const empty = table.rows.length === 0;
    const mode = tabular ? "Xem biểu đồ" : "Xem dạng bảng";
    return (
      <section
        className={"panel vz-card ws-chart " + featured}
        aria-label={title}
      >
        <div className="ws-title">
          <h3>
            {empty ? (
              <span className="sx-mark" aria-hidden="true">
                <Inbox size={17} />
              </span>
            ) : (
              <Mark of={title} />
            )}
            {title}
          </h3>
          {tools}
          {!empty && (
            <button
              className="ws-view"
              type="button"
              title={mode}
              aria-label={mode + " · " + title}
              onClick={() => setTabular(!tabular)}
            >
              {tabular ? <ChartColumn size={16} /> : <Table2 size={16} />}
            </button>
          )}
        </div>
        <div className="ws-caption">{unit}</div>
        {tabular && !empty ? data : children}
      </section>
    );
  }
  return (
    <section className="panel vz-card" aria-label={title}>
      <div>
        <h3>
          <Mark of={title} />
          {title}
        </h3>
        <small>{unit}</small>
      </div>
      {tools && <div className="sx-line vz-tools">{tools}</div>}
      {children}
      <details className="vz-table">
        <summary>Xem dạng bảng</summary>
        {data}
      </details>
    </section>
  );
}

// The full figure of whatever is hovered, focused or tapped.
function useReadout() {
  const [text, show] = useState("");
  return {
    on: (value: string) => ({
      onMouseEnter: () => show(value),
      onFocus: () => show(value),
      onMouseLeave: () => show(""),
      onBlur: () => show(""),
    }),
    line: (
      <p className="vz-readout" aria-live="polite">
        {text}
      </p>
    ),
  };
}

const ceiling = (values: number[]) => {
  const top = Math.max(0, ...values);
  if (!top) return values.some((v) => v < 0) ? 0 : 1;
  const unit = 10 ** Math.floor(Math.log10(top));
  return (
    [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((n) => n * unit >= top)! * unit
  );
};

// The range of an axis that always contains zero, and where a value sits on it.
export function scale(values: number[]) {
  const top = ceiling(values),
    low = -ceiling(values.map((v) => -Math.min(0, v)).filter(Boolean)),
    bottom = values.some((v) => v < 0) ? low : 0;
  return {
    top,
    bottom,
    at: (v: number) => (100 * (v - bottom)) / (top - bottom),
  };
}
type Scale = ReturnType<typeof scale>;
function Axis({
  scale: s,
  format,
}: {
  scale: Scale;
  format: (n: number) => string;
}) {
  const marks = s.bottom
    ? [...new Set([s.top, 0, s.bottom])]
    : [s.top, s.top / 2, 0];
  return (
    <div className="vz-axis" aria-hidden="true">
      {marks.map((n) => (
        <span key={n} style={{ bottom: s.at(n) + "%" }}>
          {n ? format(n) : "0"}
        </span>
      ))}
    </div>
  );
}
const toneClass = (x: Pick<Point, "tone" | "value">) =>
  [
    x.tone && "vz-warn",
    x.tone === "late" && "vz-late",
    x.value < 0 && "vz-neg",
    !x.value && "vz-nil",
  ]
    .filter(Boolean)
    .join(" ");

export function Columns({
  items,
  format,
  full,
  onPick,
  names = ["Thực tế", "Mục tiêu"],
  labelled = false,
}: {
  items: Point[];
  // Few columns have room for their full name and value underneath.
  labelled?: boolean;
  format: (n: number) => string;
  full: (n: number) => string;
  onPick?: (key: string) => void;
  names?: string[];
}) {
  const read = useReadout();
  const s = scale(items.flatMap((x) => [x.value, x.target ?? 0]));
  const targets = items.some((x) => x.target !== undefined);
  return (
    <>
      <div className="vz-plot">
        <Axis scale={s} format={format} />
        <div
          className={"vz-columns" + (s.bottom ? " vz-signed" : "")}
          style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}
        >
          {items.map((x) => {
            const text =
              x.label +
              " · " +
              (x.missing ? noData : full(x.value)) +
              (x.target ? " / mục tiêu " + full(x.target) : "") +
              (x.note ? " · " + x.note : "");
            return (
              <button
                key={x.key}
                type="button"
                data-now={x.now || undefined}
                aria-label={text}
                onClick={() => onPick?.(x.key)}
                {...read.on(text)}
              >
                <span className="vz-track">
                  {s.bottom < 0 && (
                    <span
                      className="vz-zero"
                      style={{ bottom: s.at(0) + "%" }}
                    />
                  )}
                  {x.missing ? (
                    <em style={{ bottom: s.at(0) + "%" }}>—</em>
                  ) : (
                    <i
                      className={toneClass(x)}
                      style={{
                        bottom: s.at(Math.min(0, x.value)) + "%",
                        height: s.at(Math.abs(x.value)) - s.at(0) + "%",
                      }}
                    />
                  )}
                  {x.target !== undefined && (
                    <b style={{ bottom: s.at(x.target) + "%" }} />
                  )}
                </span>
                <small>{labelled || x.key.length > 6 ? x.label : x.key}</small>
                {labelled && (
                  <strong>{x.missing ? "—" : format(x.value)}</strong>
                )}
              </button>
            );
          })}
        </div>
      </div>
      {targets && (
        <p className="vz-legend">
          <span className="vz-k1">{names[0]}</span>
          <span className="vz-kline">{names[1]}</span>
        </p>
      )}
      {read.line}
    </>
  );
}

export function Bars({
  items,
  format,
  empty = "Chưa có dữ liệu.",
  onPick,
}: {
  items: (Point & { display?: string })[];
  format: (n: number) => string;
  empty?: string;
  onPick?: (key: string) => void;
}) {
  // Bars fill the rail: the longest one sets the scale, not a round number.
  const all = items.flatMap((x) => [x.value, x.target ?? 0]),
    low = Math.min(0, ...all),
    span = Math.max(low ? 0 : 1, ...all) - low,
    at = (v: number) => (100 * (v - low)) / span;
  if (!items.length) return <p>{empty}</p>;
  return (
    <div className="vz-bars">
      {items.map((x) => {
        const body = (
          <>
            <span className="vz-name">
              {x.label}
              {x.note && <small>{x.note}</small>}
            </span>
            <span className="vz-rail">
              {low < 0 && (
                <span className="vz-zero" style={{ left: at(0) + "%" }} />
              )}
              {!x.missing && (
                <i
                  className={toneClass(x)}
                  style={{
                    left: at(Math.min(0, x.value)) + "%",
                    width: at(Math.abs(x.value)) - at(0) + "%",
                  }}
                />
              )}
              {x.target !== undefined && (
                <b style={{ left: at(x.target) + "%" }} />
              )}
            </span>
            <strong>
              {x.missing ? noData : (x.display ?? format(x.value))}
            </strong>
          </>
        );
        return onPick ? (
          <button key={x.key} type="button" onClick={() => onPick(x.key)}>
            {body}
          </button>
        ) : x.href ? (
          <a key={x.key} href={x.href}>
            {body}
          </a>
        ) : (
          <div key={x.key}>{body}</div>
        );
      })}
    </div>
  );
}

export function Lines({
  items,
  format,
  full,
  onPick,
  goal,
}: {
  items: { key: string; label: string; value: number; prior: number | null }[];
  goal?: number;
  format: (n: number) => string;
  full: (n: number) => string;
  onPick?: (key: string) => void;
}) {
  const read = useReadout();
  if (!items.length) return <p>Chưa có dữ liệu.</p>;
  const s = scale([
    goal ?? 0,
    ...items.flatMap((x) => [x.value, x.prior ?? 0]),
  ]);
  const x = (i: number) =>
    items.length === 1 ? 50 : (100 * (i + 0.5)) / items.length;
  const y = (v: number) => 100 - s.at(v);
  const compared = items.every((p) => p.prior !== null);
  const path = (pick: (p: (typeof items)[number]) => number) =>
    items.map((p, i) => x(i) + "," + y(pick(p))).join(" ");
  return (
    <>
      <div className="vz-plot">
        <Axis scale={s} format={format} />
        <div className={"vz-lines" + (s.bottom ? " vz-signed" : "")}>
          {s.bottom < 0 && (
            <span className="vz-zero" style={{ bottom: s.at(0) + "%" }} />
          )}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {compared && (
              <polyline className="vz-prior" points={path((p) => p.prior!)} />
            )}
            <polyline points={path((p) => p.value)} />
          </svg>
          {!!goal && (
            <b className="vz-goal" style={{ top: y(goal) + "%" }} aria-hidden />
          )}
          {items.map((p, i) => {
            const text =
              "Đến " +
              p.label +
              " · " +
              full(p.value) +
              (p.prior === null
                ? " · Chưa có kỳ so sánh"
                : " · kỳ trước " + full(p.prior));
            return (
              <button
                key={p.key}
                type="button"
                aria-label={text}
                style={{
                  left: x(i) - 50 / items.length + "%",
                  width: 100 / items.length + "%",
                }}
                onClick={() => onPick?.(p.key)}
                {...read.on(text)}
              >
                <i style={{ top: y(p.value) + "%" }} />
              </button>
            );
          })}
        </div>
      </div>
      <div
        className="vz-ticks"
        style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}
        aria-hidden="true"
      >
        {items.map((p) => (
          <small key={p.key}>{p.label.slice(0, 5)}</small>
        ))}
      </div>
      <p className="vz-legend">
        <span className="vz-k1">Kỳ này</span>
        {compared ? (
          <span className="vz-kdash">Kỳ trước</span>
        ) : (
          <span className="vz-none">Chưa có kỳ so sánh</span>
        )}
        {!!goal && <span className="vz-kline">Mục tiêu {format(goal)}</span>}
      </p>
      {read.line}
    </>
  );
}

// Small columns in a grid: one row per kind, one column per day. Every cell
// carries its number, so nothing depends on colour.
export function Matrix({
  columns,
  rows,
  onPick,
}: {
  columns: { key: string; label: string }[];
  rows: { label: string; cells: { key: string; value: number }[] }[];
  onPick: (key: string) => void;
}) {
  const max = Math.max(1, ...rows.flatMap((r) => r.cells.map((c) => c.value)));
  const total = (i: number) => rows.reduce((n, r) => n + r.cells[i].value, 0);
  return (
    <div
      className="vz-matrix"
      style={{
        gridTemplateColumns: `minmax(62px, auto) repeat(${columns.length}, minmax(0, 1fr))`,
      }}
    >
      {rows.map((r) => (
        <Fragment key={r.label}>
          <span>{r.label}</span>
          {r.cells.map((c, i) => (
            <button
              key={c.key}
              type="button"
              aria-label={r.label + " " + columns[i].label + ": " + c.value}
              onClick={() => onPick(c.key)}
            >
              <span>{c.value}</span>
              <i style={{ height: (24 * c.value) / max + "px" }} />
            </button>
          ))}
        </Fragment>
      ))}
      <span>Cả ngày</span>
      {columns.map((d, i) => (
        <button
          key={d.key}
          type="button"
          aria-label={"Cả ngày " + d.label + ": " + total(i)}
          onClick={() => onPick(d.key)}
        >
          <b>{total(i)}</b>
          <small>{d.label}</small>
        </button>
      ))}
    </div>
  );
}

// One 100% bar per question, each part labelled with its count.
export function Shares({
  rows,
  onPick,
}: {
  rows: { label: string; parts: [string, number][] }[];
  onPick?: (row: number, part: number) => void;
}) {
  return (
    <div className="vz-shares">
      {rows.map((row) => {
        const all = row.parts.reduce((n, p) => n + p[1], 0);
        return (
          <div key={row.label}>
            <b>{row.label}</b>
            <span className="vz-stack" aria-hidden="true">
              {row.parts.map(([name, n], i) =>
                n ? (
                  <i
                    key={name}
                    className={"vz-s" + i}
                    style={{ flexGrow: n }}
                  />
                ) : null,
              )}
            </span>
            <p className="vz-legend">
              {row.parts.map(([name, n], i) => (
                <button
                  key={name}
                  type="button"
                  className={"vz-k" + (i + 1)}
                  onClick={() => onPick?.(rows.indexOf(row), i)}
                >
                  {name} {n}
                  {all ? " (" + Math.round((100 * n) / all) + "%)" : ""}
                </button>
              ))}
            </p>
          </div>
        );
      })}
    </div>
  );
}

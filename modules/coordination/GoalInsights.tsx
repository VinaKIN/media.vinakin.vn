import { useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  SlidersHorizontal,
  ChartNoAxesCombined,
  ChartBar,
  TriangleAlert,
  ScanLine,
  BookOpen,
} from "lucide-react";
import { type Desk, amount, number, Empty } from "./Review";
import {
  people,
  score,
  weighted,
  actual,
  measured,
  behind,
  faces,
  percent,
  projected,
  waitingOn,
  canSee,
  type Goal,
} from "./logic/model";
import { evaluateRule, span, first, sampleOrders } from "./logic/performance";
import { period, when, groupName } from "./GoalForms";

const dateAt = (s: string, n: number) =>
  when(new Date(Date.parse(s) + n * 86400000).toISOString().slice(0, 10)).slice(
    0,
    5,
  );
const round = (v: number) => Math.round(v * 10) / 10;
export function Risk({ d, g }: { d: Desk; g: Goal }) {
  const needs = waitingOn(d.m, g);
  if (g.locked) return <mark>Đã khóa</mark>;
  if (!measured(d.m, g)) return <mark className="gold">Thiếu số</mark>;
  if (needs.length) return <mark className="gold">Chờ {needs.length} KPI</mark>;
  if (behind(d.m, g))
    return (
      <mark className="warn">
        {g.mode === "Nghịch" ? "Vượt hạn mức" : "Chậm mốc"}
      </mark>
    );
  return <mark>{score(d.m, g) >= 100 ? "Đã đạt" : "Đúng nhịp"}</mark>;
}
export function issues(d: Desk, gs: Goal[]) {
  const list: { g: Goal; t: string; why: string; mode: string }[] = [];
  const groups = new Map<string, Goal[]>();
  for (const g of gs) {
    if (g.locked) continue;
    const add = (t: string, why: string, mode = "") =>
      list.push({ g, t, why, mode });
    if (!measured(d.m, g) && !g.split)
      add("Thiếu dữ liệu", "Cần số thực hiện và minh chứng", "checkin");
    else if (behind(d.m, g))
      add(
        "Chậm tiến độ",
        g.mode === "Nghịch"
          ? "Kiểm tra giới hạn"
          : "Đối chiếu mốc và việc đang mở",
      );
    const blocked = waitingOn(d.m, g);
    if (blocked.length)
      add("Vướng phụ thuộc", blocked.length + " chỉ tiêu chưa đạt");
    if (d.m.proposals.some((x) => x.goal === g.id && x.state === "Chờ duyệt"))
      add("Chờ duyệt", "Công thức chưa áp dụng");
    if (
      !g.split &&
      g.source &&
      g.id !== "CTM-1" &&
      measured(d.m, g) &&
      !d.m.credits.some((c) => c.goal === g.id) &&
      !d.m.log.some((l) => l.id === g.id && l.text.startsWith("Check-in"))
    )
      add("Thiếu minh chứng", "Chỉ có số liệu đầu kỳ");
    if (
      g.source &&
      gs.some(
        (t) =>
          t.id !== g.id &&
          t.owner === g.owner &&
          t.source === g.source &&
          t.title === g.title,
      )
    )
      add("Kiểm tra trùng", "Cùng chỉ tiêu, người nhận và nguồn");
    if (!d.m.goals.some((x) => x.parent === g.id)) {
      const k = g.parent || people[g.owner].team;
      groups.set(k, [...(groups.get(k) || []), g]);
    }
  }
  for (const [name, group] of groups) {
    const sum = group.reduce((n, g) => n + g.weight, 0);
    if (sum !== 100 && group.length > 1)
      list.push({
        g: group[0],
        t: "Kiểm tra trọng số",
        why: name + " · " + sum + " điểm, đang chuẩn hóa về 100%",
        mode: "",
      });
  }
  return list;
}
export function Exceptions({ d, gs }: { d: Desk; gs: Goal[] }) {
  const items = issues(d, gs);
  return (
    <section className="kg-card gx-pop">
      <h2>
        <TriangleAlert /> Cần xử lý · {items.length}
      </h2>
      {!items.length && <p>Chưa có vướng mắc trong phạm vi đang xem.</p>}
      {items.map(({ g, t, why, mode }, i) => (
        <button
          className="kg-line"
          key={i}
          onClick={() => d.open(g.id, canSee(d.user, g.owner) ? mode : "")}
        >
          <span>
            <b>{g.title}</b> · {t}
            <br />
            <small>{why}</small>
          </span>
          <ArrowRight />
        </button>
      ))}
    </section>
  );
}
function Trend({ d, g }: { d: Desk; g: Goal }) {
  const p = period(d),
    n = actual(d.m, g),
    forecast = projected(d.m, g),
    elapsed = span(p.start, p.asOf),
    days = span(p.start, p.end);
  const showHistory = g.trend.some(Boolean);
  const prior = showHistory
    ? g.trend.map((v, i) => ({
        day:
          p.id === first.id ? (i + 1) * 7 : Math.round((elapsed * (i + 1)) / 4),
        v,
      }))
    : [];
  const observed = [...prior, { day: elapsed, v: n }],
    plan = [
      { day: 1, v: 0 },
      { day: elapsed, v: g.milestone },
      { day: days, v: g.target },
    ];
  const y = (value: number) =>
    125 - (105 * value) / Math.max(...g.trend, forecast, g.target, n, 1);
  const x = (day: number) => 5 + (89 * (day - 1)) / Math.max(days - 1, 1);
  const path = (vs: typeof observed) =>
    vs.map(({ day, v }) => x(day) + "," + y(v)).join(" ");
  const unit = g.unit === "đ" && g.target >= 1e9 ? "tỷ đ" : g.unit;
  const marker = (value: number) =>
    number(g.unit === "đ" && g.target >= 1e9 ? round(value / 1e9) : value);
  const select = () =>
    d.go({ isolate: g.id === d.q.get("isolate") ? "" : g.id, pg: "" });
  return (
    <section className="kg-card gx-trend">
      <div className="kg-row">
        <h2>
          <ChartNoAxesCombined /> {g.title}
        </h2>
        <button onClick={() => d.open(g.id)} className="kg-link">
          {people[g.owner].name}
          <ArrowUpRight />
        </button>
      </div>
      <div className="kg-figure">
        <b>{measured(d.m, g) ? amount(n, g.unit) : "Chưa cập nhật"}</b> /{" "}
        {amount(g.target, g.unit)} <Risk d={d} g={g} />
      </div>
      {g.mode === "Nghịch" ? (
        <div className="gx-counter">
          <p>Mức sử dụng so với giới hạn</p>
          <progress max={Math.max(g.target, n)} value={n} />
          <strong>{percent(n, g.target)}%</strong>
          <button className="kg-link" onClick={select}>
            Lọc theo giới hạn
          </button>
        </div>
      ) : (
        <div className="kg-trend" aria-label={"Tiến độ " + g.title}>
          {[20, 55, 90, 125].map((v) => (
            <i key={v} style={{ top: v }} />
          ))}
          <svg
            width="100%"
            height="140"
            viewBox="0 0 100 140"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="gxShade" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".20" />
                <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
              </linearGradient>
            </defs>
            <polygon
              fill="url(#gxShade)"
              points={
                x(observed[0].day) +
                ",125 " +
                path(observed) +
                " " +
                x(elapsed) +
                ",125"
              }
            />
            {[
              [path(plan), "var(--gold)", "5 4"],
              [path(observed), "currentColor", ""],
              [
                path([
                  { day: elapsed, v: n },
                  { day: days, v: forecast },
                ]),
                "currentColor",
                "2 3",
              ],
            ].map(([points, color, dash], i) => (
              <polyline
                key={i}
                points={points}
                fill="none"
                stroke={color}
                strokeWidth={i === 1 ? 2.8 : 2}
                vectorEffect="non-scaling-stroke"
                strokeDasharray={dash}
                strokeLinejoin="round"
              />
            ))}
          </svg>
          {observed.map(({ day, v }) => (
            <button
              key={day}
              title={
                when(p.asOf).slice(-4) +
                " · " +
                dateAt(p.start, day - 1) +
                " · " +
                amount(v, g.unit) +
                " · Lọc bảng"
              }
              onClick={select}
              style={{ left: x(day) + "%", top: y(v) }}
            >
              <strong>{marker(v)}</strong>
            </button>
          ))}
          {observed.map(({ day }) => (
            <span key={day} style={{ left: x(day) + "%" }}>
              {dateAt(p.start, day - 1)}
            </span>
          ))}
          {x(days) - x(elapsed) > 10 && (
            <span style={{ left: "94%" }}>{dateAt(p.start, days - 1)}</span>
          )}
        </div>
      )}
      <div className="kg-legend">
        <span>Thực tế · {unit}</span>
        <span>{g.mode === "Nghịch" ? "Giới hạn" : "Kế hoạch"}</span>
        <button className="kg-link" onClick={select}>
          {g.mode === "Nghịch"
            ? "Lọc bảng"
            : measured(d.m, g)
              ? "Dự báo " + amount(forecast, g.unit)
              : "Chưa đủ số liệu"}
        </button>
      </div>
    </section>
  );
}
function Scenario({ d, g }: { d: Desk; g: Goal }) {
  const [value, set] = useState(0),
    n = actual(d.m, g),
    reverse = g.mode === "Nghịch",
    next = n + (reverse ? -value : value),
    diff = (g.target - next) * (reverse ? -1 : 1);
  let preview = "—";
  try {
    preview = evaluateRule(g, next, g.milestone) + "%";
  } catch {}
  return (
    <div className="kg-sim">
      <div className="kg-row">
        <label htmlFor="extra">
          {reverse ? "Mức giảm" : "Kết quả tăng thêm"}
        </label>
        <b>
          {reverse ? "−" : "+"}
          {amount(value, g.unit)}
        </b>
      </div>
      <input
        id="extra"
        type="range"
        value={value}
        min={0}
        max={reverse ? n : Math.max(1, Math.round(g.target * 1.25) - n)}
        step={g.unit === "đ" ? Math.max(1, Math.floor(g.target / 100)) : 1}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
      <div className="kg-scenario">
        <b>{preview}</b> {amount(next, g.unit)}
        <p>
          {diff > 0
            ? (reverse ? "Cần giảm " : "Cần thêm ") + amount(diff, g.unit)
            : "Đạt mức yêu cầu"}
        </p>
      </div>
      <button className="kg-link" onClick={() => d.open(g.id, "pay")}>
        Thử thu nhập <ArrowRight />
      </button>
    </div>
  );
}
export function Ranks({
  d,
  gs,
  compact = false,
}: {
  d: Desk;
  gs: Goal[];
  compact?: boolean;
}) {
  const group = d.q.get("group") || "person";
  const list = new Map<string, Goal[]>();
  for (const g of gs) {
    const key =
      group === "team"
        ? people[g.owner].team
        : group === "scope"
          ? groupName(g)
          : people[g.owner].name;
    list.set(key, [...(list.get(key) || []), g]);
  }
  return (
    <div className="gx-ranks">
      {[...list]
        .map(([k, v]) => ({ k, v, s: weighted(d.m, v) }))
        .sort((a, b) => b.s - a.s)
        .slice(0, compact ? 5 : undefined)
        .map(({ k, v, s }, i) => (
          <button
            key={k}
            onClick={() => {
              const fields = {
                owner: group === "person" ? String(v[0].owner) : "",
                area:
                  group === "team"
                    ? "Phòng ban · " + k
                    : group === "scope"
                      ? "Tên · " + k
                      : "",
                pg: "",
                isolate: "",
                filter: "",
              };
              d.go(compact ? fields : { ...fields, page: "score" });
            }}
          >
            <small>{String(i + 1).padStart(2, "0")}</small>
            <span>{k}</span>
            <i>
              <span style={{ width: Math.min(s, 100) + "%" }} />
            </i>
            <b>{s}%</b>
          </button>
        ))}
      {!gs.length && <Empty />}
    </div>
  );
}
export function Insight({ d, g, gs }: { d: Desk; g: Goal; gs: Goal[] }) {
  const [sim, change] = useState(![0, 2, 5, 6, 9].includes(d.user));
  return (
    <div className="kg-two gx-charts">
      <Trend d={d} g={g} />
      <section className="kg-card gx-sidechart">
        <div className="kg-row">
          <h2>
            {sim ? (
              <>
                <SlidersHorizontal /> Mô phỏng
              </>
            ) : (
              <>
                <ChartBar /> Xếp hạng
              </>
            )}
          </h2>
          <button className="kg-link" onClick={() => change(!sim)}>
            {sim ? "Xếp hạng" : "Mô phỏng cuối kỳ"} <ArrowRight />
          </button>
        </div>
        {sim ? (
          <Scenario d={d} g={g} key={g.id} />
        ) : (
          <>
            <Ranks d={d} gs={gs} compact />
            <small>Điểm có trọng số · Bấm để lọc bảng</small>
          </>
        )}
      </section>
    </div>
  );
}
function Radar({ d, gs }: { d: Desk; gs: Goal[] }) {
  const values = faces.map((_, i) => gs.filter((g) => g.face === i));
  const points = (numbers: number[]) =>
    numbers
      .map((v, i) =>
        [
          100 + v * Math.sin((i * Math.PI) / 2),
          100 - v * Math.cos((i * Math.PI) / 2),
        ].join(","),
      )
      .join(" ");
  return (
    <section className="kg-card">
      <h2>
        <ScanLine /> Năng lực theo BSC
      </h2>
      <div className="gx-radar">
        <svg viewBox="0 0 200 200" role="img" aria-label="Bốn trục BSC">
          <path d="M100 5V195 M5 100H195" stroke="var(--line)" />
          {[22, 45, 68, 90].map((n) => (
            <polygon
              key={n}
              points={points(faces.map(() => n))}
              stroke="var(--line)"
              fill="none"
            />
          ))}
          <polygon
            points={points(
              values.map((xs) => Math.min(100, weighted(d.m, xs)) * 0.9),
            )}
            fill="var(--sea)"
            fillOpacity=".19"
            stroke="var(--sea)"
            strokeWidth={2}
          />
          {values.map((vs, i) => (
            <circle
              key={i}
              r="4"
              fill="var(--sea)"
              cx={
                100 +
                Math.min(100, weighted(d.m, vs)) *
                  0.9 *
                  Math.sin((i * Math.PI) / 2)
              }
              cy={
                100 -
                Math.min(100, weighted(d.m, vs)) *
                  0.9 *
                  Math.cos((i * Math.PI) / 2)
              }
            />
          ))}
        </svg>
        <div>
          {faces.map((f, i) => (
            <button
              key={f}
              className="kg-line"
              disabled={!values[i].length}
              onClick={() =>
                d.go({
                  face: String(i) === d.q.get("face") ? "" : String(i),
                  pg: "",
                  isolate: "",
                })
              }
            >
              {f}
              <b>{values[i].length ? weighted(d.m, values[i]) + "%" : "—"}</b>
            </button>
          ))}
        </div>
      </div>
      <small>Điểm theo bốn góc nhìn · Bấm tên trục để lọc</small>
    </section>
  );
}
export function Analysis({ d, gs, g }: { d: Desk; gs: Goal[]; g: Goal }) {
  const p = period(d),
    q = d.q.get("compare") || (g.id === "CTM-1" ? "Tháng" : p.kind);
  const linked = d.m.periods
    .filter((k) => k.kind === q && (k.id === p.id || k.end < p.start))
    .flatMap((k) => {
      const t = d.m.goals.find(
        (x) =>
          (x.lineage || x.id) === (g.lineage || g.id) &&
          x.cycle === k.id &&
          x.owner === g.owner,
      );
      return t && measured(d.m, t)
        ? [{ title: k.name, value: actual(d.m, t), date: k.start, id: t.id }]
        : [];
    });
  const monthlySales = g.id === "CTM-1" && q === "Tháng";
  const rows = monthlySales
    ? [10, 11, 12].map((month) => ({
        title: "T" + month + "/2026",
        date: "2026-" + month + "-01",
        id: g.id,
        value: sampleOrders
          .filter(
            (o) => +o.date.slice(3, 5) === month && o.approved && o.delivered,
          )
          .reduce((n, o) => n + o.value, 0),
      }))
    : [
        ...(q === "Tháng" && p.id === first.id && g.past.some(Boolean)
          ? g.past.map((v, i) => ({
              title: "T" + (10 + i) + "/2026",
              value: v,
              date: "2026-" + (10 + i) + "-01",
              id: "",
            }))
          : []),
        ...linked,
      ]
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-6);
  const delta =
    rows.length > 1 ? rows.at(-1)!.value - rows.at(-2)!.value : null;
  const credits = d.m.credits
    .filter((c) => c.goal === g.id)
    .reduce((s, c) => s + c.qty, 0);
  return (
    <div className="kg-two gx-analysis">
      <section className="kg-card">
        <div className="kg-row">
          <h2>
            <ChartBar /> Biến động · {g.title}
          </h2>
          <select
            aria-label="So sánh kỳ"
            value={q}
            onChange={(e) => d.go({ compare: e.target.value })}
          >
            {["Tuần", "Tháng", "Quý", "Năm", "Tùy chỉnh"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        <div className="gx-ranks">
          {!rows.length && <small>Chưa có dữ liệu cho loại kỳ này.</small>}
          {rows.map((r) => (
            <button
              key={r.date + r.id}
              onClick={() =>
                d.go({
                  isolate: g.id === d.q.get("isolate") ? "" : g.id,
                  pg: "",
                })
              }
            >
              <span>{r.title}</span>
              <i>
                <span
                  style={{
                    width:
                      (100 * r.value) /
                        Math.max(...rows.map((x) => x.value), 1) +
                      "%",
                  }}
                />
              </i>
              <b>{amount(r.value, g.unit)}</b>
            </button>
          ))}
        </div>
        <p>
          {delta === null
            ? "Chưa có kỳ đối chiếu cùng nguồn. Sao chép cấu trúc khi tạo kỳ mới."
            : (delta === 0
                ? "Không đổi"
                : (delta < 0 ? "Giảm " : "Tăng ") +
                  amount(Math.abs(delta), g.unit)) +
              " so với " +
              rows.at(-2)!.title +
              "."}{" "}
          {g.id === "CTM-1"
            ? "Ba đơn giao đủ, đã duyệt và một khoản trả hàng. Tổng quý 1,4 tỷ đồng."
            : g.split
              ? "Tổng hợp từ cấp dưới."
              : "Nhập tay và đầu kỳ " +
                number(g.base) +
                " · Workflow +" +
                number(credits)}
        </p>
        <button className="kg-link" onClick={() => d.open(g.id)}>
          Đối chiếu nguồn <ArrowUpRight />
        </button>
      </section>
      <Radar d={d} gs={gs} />
    </div>
  );
}
export function Heat({ d, rows }: { d: Desk; rows: Goal[] }) {
  const p = period(d);
  return (
    <section className="kg-card">
      <h2>
        <BookOpen /> Bản đồ nhiệt hiệu suất
      </h2>
      <p>
        Tỷ lệ so với kế hoạch. Bấm ô để lọc bảng, bấm lại để bỏ lọc. Dấu — là
        chưa có số liệu.
      </p>
      <div className="kg-matrix">
        <b>Chỉ tiêu</b>
        {[1, 2, 3, 4].map((t) => (
          <small key={t}>
            {dateAt(
              p.start,
              Math.max(0, Math.round((span(p.start, p.asOf) * t) / 4) - 1),
            )}
          </small>
        ))}
      </div>
      {rows.map((g) => (
        <div key={g.id} className="kg-matrix">
          <b>{g.title}</b>
          {[...g.trend, actual(d.m, g)].map((n, i) => {
            const target = Math.round((g.milestone * (i + 1)) / 4),
              known = i === 3 ? measured(d.m, g) : g.trend.some(Boolean);
            const v =
              g.mode === "Nghịch"
                ? evaluateRule(g, n, target)
                : percent(n, target);
            return (
              <button
                key={i}
                disabled={!known || !target}
                title={number(n) + " / " + number(target)}
                onClick={() =>
                  d.go({
                    isolate: d.q.get("isolate") === g.id ? "" : g.id,
                    pick: g.id,
                    pg: "",
                  })
                }
                className={
                  !known || !target
                    ? ""
                    : v >= 100
                      ? "ok"
                      : v >= 85
                        ? "mid"
                        : "low"
                }
              >
                {known && target ? v + "%" : "—"}
              </button>
            );
          })}
        </div>
      ))}
    </section>
  );
}

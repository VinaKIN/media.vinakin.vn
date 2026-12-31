import { phaseOf } from "../logic/workforce";
import { useState, type ReactNode } from "react";
import {
  Users,
  UserCheck,
  CalendarClock,
  FileWarning,
  ArrowUpRight,
  FileDown,
  Printer,
  Maximize2,
  Table2,
  GripHorizontal,
  Settings2,
} from "lucide-react";
import { useDesk, Empty, dt } from "./Desk";
import { Drawer, download } from "../Forms";
import { units } from "../logic/model";
import { offices } from "../logic/people-data";
import { type Row, shiftDay } from "../logic/directory";
import { labels, metrics, tableRows } from "./DirectoryList";
export function Alerts({ mini = false }: { mini?: boolean }) {
  const { alerts, editor, save, open, go, rows, params } = useDesk(),
    [done, show] = useState(false),
    [kind, pick] = useState("");
  const branch = params.get("branch") || "";
  const org = params.get("org") || "";
  const ids = new Set(
    rows
      .filter(
        (p) => (!branch || p.branch === branch) && (!org || p.org === org),
      )
      .map((p) => p.id),
  );
  const scoped = alerts.filter((a) => ids.has(a.id));
  const filtered = scoped.filter(
    (a) => done === a.done && (!kind || kind === a.kind),
  );
  return (
    <>
      <div className="pp-bar">
        <b className="pp-grow">
          {filtered.length} {done ? "đã xử lý" : "cần xử lý"}
        </b>
        {mini ? (
          <button
            className="pp-link"
            onClick={() => go({ tab: "alerts", branch, org })}
          >
            Xem tất cả ↗
          </button>
        ) : (
          <>
            {(branch || org) && (
              <button
                className="pp-link"
                onClick={() => {
                  pick("");
                  go({ tab: "alerts" });
                }}
              >
                Bỏ lọc đơn vị
              </button>
            )}
            <select
              aria-label="Lọc cảnh báo"
              value={kind}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">Tất cả cảnh báo</option>
              {Array.from(new Set(scoped.map((x) => x.kind))).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <button className="ts-btn" onClick={() => show(!done)}>
              {done ? "Chưa xử lý" : "Đã xử lý"}
            </button>
          </>
        )}
      </div>
      {filtered.slice(0, mini ? 4 : undefined).map((a, i) => (
        <div className="pp-line" key={a.key + i}>
          <button className="pp-text" onClick={() => open(a.id, a.tab)}>
            <b>
              {a.name} · {a.kind}
            </b>
            <small>
              {a.note} {a.date && " · " + dt(a.date)}
            </small>
          </button>
          {!mini && editor && !done && (
            <button
              className="ts-btn"
              onClick={() => void save(a.id, { kind: "notice", key: a.key })}
            >
              Đánh dấu đã xử lý
            </button>
          )}
        </div>
      ))}
      {!filtered.length && <Empty>Không còn cảnh báo trong nhóm này.</Empty>}
    </>
  );
}
type Item = {
  label: string;
  n: number;
  filter: Record<string, string>;
  target?: number;
};
const colors = [
  "#1e60cc",
  "#0b9986",
  "#d59130",
  "#7866cf",
  "#c75873",
  "#2481b7",
];
function Chart({
  items,
  ring = false,
  line = false,
  table = false,
}: {
  items: Item[];
  ring?: boolean;
  line?: boolean;
  table?: boolean;
}) {
  const { go } = useDesk();
  const total = items.reduce((n, x) => n + x.n, 0),
    max = Math.max(1, ...items.map((x) => Math.max(x.n, x.target ?? 0)));
  function choose(x: Item) {
    go({ tab: "list", ...x.filter });
  }
  if (!items.length) return <Empty />;
  if (table)
    return (
      <div className="pp-scroll">
        <table>
          <tbody>
            {items.map((x) => (
              <tr key={x.label} onClick={() => choose(x)}>
                <td>
                  <button>{x.label}</button>
                </td>
                <td>{x.n}</td>
                <td>{x.target === undefined ? "" : "/ " + x.target}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  const points = items.map(({ n }, i) => [
    10 + (i * 380) / Math.max(items.length - 1, 1),
    120 - (105 * n) / max,
  ]);
  if (line)
    return (
      <div className="pp-chart">
        <svg
          viewBox="0 0 400 136"
          aria-label="Nhân viên vào làm theo tháng"
          role="img"
        >
          {[15, 50, 85, 120].map((y) => (
            <path
              key={y}
              d={"M0 " + y + "H400"}
              stroke="currentColor"
              strokeOpacity=".12"
              strokeDasharray="3 4"
            />
          ))}
          <polygon
            points={
              "10,120 " + points.map((p) => p.join(",")).join(" ") + " 390,120"
            }
            fill="currentColor"
            opacity=".10"
          />
          <polyline
            points={points.map((p) => p.join(",")).join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
          />
          {points.map(([cx, cy], i) => (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r="5"
              onClick={() => choose(items[i])}
              fill="white"
              stroke="currentColor"
              strokeWidth="3"
            >
              <title>{items[i].label + " · " + items[i].n}</title>
            </circle>
          ))}
        </svg>
        <div className="pp-axis">
          {items.map((x) => (
            <button key={x.label} onClick={() => choose(x)}>
              <b>{x.n}</b>
              <small>{x.label}</small>
            </button>
          ))}
        </div>
      </div>
    );
  return (
    <div className={ring ? "pp-ringwrap" : ""}>
      {ring && (
        <svg
          viewBox="0 0 130 130"
          className="pp-ring"
          aria-label="Tỷ trọng nhân sự"
          role="img"
        >
          {items.map((x, i) => {
            const length = (100 * x.n) / (total || 1),
              offset =
                (100 *
                  items.slice(0, i).reduce((sum, item) => sum + item.n, 0)) /
                (total || 1);
            return (
              <circle
                key={x.label}
                cx="65"
                cy="65"
                r="51"
                fill="none"
                strokeWidth="18"
                stroke={colors[i % colors.length]}
                pathLength="100"
                strokeDasharray={length + " " + (100 - length)}
                strokeDashoffset={-offset}
                transform="rotate(-90 65 65)"
                onClick={() => choose(x)}
              >
                <title>{x.label + " · " + x.n}</title>
              </circle>
            );
          })}
          <text
            x="65"
            y="71"
            textAnchor="middle"
            fill="currentColor"
            fontSize="22"
            fontWeight="700"
          >
            {total}
          </text>
        </svg>
      )}
      <div className="pp-bars">
        {items.map((x, i) => (
          <button
            className="pp-barline"
            key={x.label}
            onClick={() => choose(x)}
          >
            <span>
              <i style={{ background: colors[i % colors.length] }} />
              {x.label}
            </span>
            <b>
              {x.n}
              {x.target === undefined
                ? ""
                : " / " + x.target + " · Thiếu " + Math.max(0, x.target - x.n)}
            </b>
            {!ring && (
              <em>
                <i
                  style={{
                    background: colors[i % colors.length],
                    width: Math.min(100, (x.n / (x.target || max)) * 100) + "%",
                  }}
                />
              </em>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
const titles = [
  "Nhân viên mới theo tháng",
  "Cơ cấu theo khối",
  "Trạng thái làm việc",
  "Tuyển mới và nghỉ việc",
  "Phân bổ theo chi nhánh",
  "Định biên theo đơn vị",
  "Lịch hết hạn hợp đồng",
  "Thâm niên · năm gia nhập",
  "Tài sản chưa thu hồi",
  "Cảnh báo và việc cần làm",
];
function layout(key: string) {
  try {
    const a: unknown = JSON.parse(localStorage.getItem(key) || "null");
    if (
      Array.isArray(a) &&
      a.length &&
      a.every((v: unknown) => typeof v === "string" && titles.includes(v))
    )
      return titles
        .filter((t) => a.includes(t))
        .sort((x, y) => a.indexOf(x) - a.indexOf(y));
  } catch {}
  return titles;
}
export function Overview() {
  const { rows, role, today, d, go, params, editor, save, open } = useDesk();
  const key = "vk.people.layout." + role;
  const [order, update] = useState(() => layout(key)),
    [table, toggle] = useState<string[]>([]),
    [large, zoom] = useState(""),
    [span, months] = useState(6),
    [date, pick] = useState(today.slice(0, 7)),
    [config, setup] = useState(false);
  const start = date + "-01";
  const month = (n: number) => {
    const m = new Date(start);
    m.setUTCMonth(m.getUTCMonth() + n);
    return m.toISOString().slice(0, 7);
  };
  const end = shiftDay(month(1) + "-01", -1);
  const branch = params.get("branch") || "",
    org = params.get("org") || "";
  const scope = { branch, org };
  const people = rows.filter(
    (p) => !d.rosterBin?.some(r => r.id === p.id) && (!branch || branch === p.branch) && (!org || org === p.org),
  );
  const period = Array.from({ length: span }, (_, i) => month(i - span + 1));
  const n = (match: (p: Row) => boolean) => people.filter(match).length;
  const newcomers = period.map((m) => ({
    label: m.slice(5) + "/" + m.slice(2, 4),
    n: n((p) => p.joined.startsWith(m)),
    filter: { ...scope, month: m },
  }));
  function group(k: "branch" | "org" | "status", s = people): Item[] {
    return Array.from(new Set(s.map((p) => p[k]))).map((x) => ({
      label:
        k === "org" && Object.hasOwn(units, x)
          ? Object.entries(units).find(([a]) => a === x)![1]
          : x,
      n: s.filter((r) => r[k] === x).length,
      filter: { ...scope, [k]: x },
    }));
  }
  const targets: Item[] = offices
    .flatMap((o) =>
      Object.entries(units).map(([k, name]) => ({
        label: o + " · " + name,
        n: n((p) => p.active && p.branch === o && p.org === k),
        filter: { branch: o, org: k, metric: "1" },
        target: editor ? d.targets[o + "-" + k] : undefined,
      })),
    )
    .filter(
      (x) =>
        (!branch || x.filter.branch === branch) &&
        (!org || x.filter.org === org),
    );
  const joined = (a: string, b: string) =>
    n((p) => p.joined >= a && p.joined <= b);
  const current = joined(period[0] + "-01", end),
    previous = joined(
      month(-2 * span + 1) + "-01",
      shiftDay(period[0] + "-01", -1),
    );
  const counts = metrics.map((fn) => people.filter(fn).length);
  const expiring = Array.from({ length: 6 }, (_, i) => month(i)).map((m) => ({
    label: m,
    n: n((p) => !!p.contract?.end.startsWith(m)),
    filter: { ...scope, contractMonth: m },
  }));
  const years = Array.from(new Set(people.map((p) => p.joined.slice(0, 4))))
    .sort()
    .map((year) => ({
      label: year,
      n: n((p) => p.joined.startsWith(year)),
      filter: { ...scope, year },
    }));
  const data = [
    newcomers,
    group("org"),
    group("status"),
    period.flatMap((m, i) => [
      { ...newcomers[i], label: "Vào " + newcomers[i].label },
      {
        label: "Nghỉ " + newcomers[i].label,
        n: n((p) => !!p.quit?.on.startsWith(m)),
        filter: { ...scope, left: m },
      },
    ]),
    group("branch"),
    targets,
    expiring,
    years,
  ];
  function render(title: string): ReactNode {
    const index = titles.indexOf(title);
    if (index === 9) return <Alerts mini />;
    if (index === 8) {
      const debt = people.filter((p) => p.debt.length);
      return (
        <>
          <button
            className="pp-link"
            onClick={() => go({ tab: "list", ...scope, assets: "1" })}
          >
            {debt.length} người đang giữ tài sản ↗
          </button>
          {debt.slice(0, 5).map((p) => (
            <button
              key={p.id}
              className="pp-line"
              onClick={() =>
                open(p.id, p.debt.some((g) => g.kind === "Tài sản") ? 5 : 3)
              }
            >
              {p.name} · {p.debt.length} mục
            </button>
          ))}
          {!debt.length && <Empty>Chưa có cấp phát cần thu hồi.</Empty>}
        </>
      );
    }
    return (
      <>
        {index === 0 && (
          <small>
            {current} người vào làm · {current - previous >= 0 ? "+" : ""}
            {current - previous} so với kỳ trước
          </small>
        )}
        {index === 5 && (
          <small>
            Đang làm / chỉ tiêu · Chưa cấu hình nếu chỉ có số thực tế
          </small>
        )}
        <Chart
          items={data[index]}
          line={index === 0}
          ring={index === 1 || index === 4}
          table={table.includes(title)}
        />
      </>
    );
  }
  function reorder(next: string[]) {
    if (!next.length) return;
    localStorage.setItem(key, JSON.stringify(next));
    update(next);
  }
  return (
    <>
      <div className="pp-bar pp-filter">
        <select
          aria-label="Chi nhánh"
          value={branch}
          onChange={(e) => go({ branch: e.target.value })}
        >
          <option value="">Tất cả chi nhánh</option>
          {offices.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <select
          aria-label="Khối"
          value={org}
          onChange={(e) => go({ org: e.target.value })}
        >
          <option value="">Tất cả khối</option>
          {Object.entries(units).map(([k, t]) => (
            <option value={k} key={k}>
              {t}
            </option>
          ))}
        </select>
        <input
          aria-label="Tháng báo cáo"
          type="month"
          value={date}
          onChange={(e) => {
            if (/^20\d\d-\d\d$/.test(e.target.value)) pick(e.target.value);
          }}
        />
        <select
          aria-label="Khoảng thời gian"
          value={span}
          onChange={(e) => months(Number(e.target.value))}
        >
          {[1, 3, 6, 12].map((v) => (
            <option key={v} value={v}>
              {v} tháng
            </option>
          ))}
        </select>
        <span className="pp-grow" />
        <button className="ts-btn" onClick={() => setup(!config)}>
          <Settings2 size={16} />
          Bố cục
        </button>
        <button
          className="ts-btn"
          aria-label="In báo cáo"
          disabled={!editor}
          onClick={async () => {
            if (await save("", { kind: "print", count: people.length }))
              window.print();
          }}
        >
          <Printer size={16} />
        </button>
        {editor && (
          <button
            className="ts-btn"
            onClick={async () => {
              if (await save("", { kind: "export", count: people.length }))
                download("Bao-cao-nhan-su.xlsx", [
                  ["Dữ liệu giả định", "Nhân sự", date],
                  labels,
                  counts.map(String),
                  ...data.flatMap((items, i) => [
                    [titles[i]],
                    ...items.map((x) => [x.label, String(x.n)]),
                  ]),
                  ...tableRows(people),
                ]);
            }}
          >
            <FileDown size={16} />
            Excel
          </button>
        )}
      </div>
      {config && (
        <div className="pp-box pp-bar">
          {titles.map((t) => (
            <label key={t} className="pp-check">
              <input
                type="checkbox"
                checked={order.includes(t)}
                onChange={() =>
                  reorder(
                    order.includes(t)
                      ? order.filter((x) => x !== t)
                      : [...order, t],
                  )
                }
              />
              {t}
            </label>
          ))}
          <button className="pp-link" onClick={() => reorder(titles)}>
            Đặt lại
          </button>
        </div>
      )}
      <div className="pp-kpis">
        {labels.map((t, i) => {
          const Icon = [Users, UserCheck, CalendarClock, FileWarning][i];
          return (
            <button
              key={t}
              onClick={() => go({ tab: "list", ...scope, metric: String(i) })}
            >
              <span>
                <Icon size={17} />
                {t}
                <ArrowUpRight size={15} />
              </span>
              <strong key={counts[i]}>{counts[i]}</strong>
              <small>
                {
                  [
                    current + " vào làm trong kỳ",
                    n((p) => p.active && phaseOf(p,today) === "trial") +
                      " thử việc",
                    "Trong 30 ngày tới",
                    "Cần bổ sung giấy tờ",
                  ][i]
                }
              </small>
            </button>
          );
        })}
      </div>
      <div className="pp-charts">
        {order.map((t) => (
          <section
            key={t}
            className="pp-box"
            draggable
            onDragStart={(e) => e.dataTransfer.setData("widget", t)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const value = e.dataTransfer.getData("widget");
              if (order.includes(value)) {
                const next = order.filter((x) => x !== value);
                next.splice(order.indexOf(t), 0, value);
                reorder(next);
              }
            }}
          >
            <div className="pp-bar">
              <GripHorizontal size={17} />
              <h3 className="pp-grow">{t}</h3>
              {titles.indexOf(t) < 8 && (
                <button
                  className="pp-link"
                  title="Đổi biểu đồ và bảng"
                  aria-label={"Đổi kiểu xem " + t}
                  onClick={() =>
                    toggle(
                      table.includes(t)
                        ? table.filter((x) => x !== t)
                        : [...table, t],
                    )
                  }
                >
                  <Table2 size={17} />
                </button>
              )}
              <button
                className="pp-link"
                aria-label={"Phóng to " + t}
                onClick={() => zoom(t)}
              >
                <Maximize2 size={16} />
              </button>
            </div>
            {render(t)}
          </section>
        ))}
      </div>
      {large && (
        <Drawer title={large} dirty={false} close={() => zoom("")} error="">
          <div className="pp-box pp-wide">{render(large)}</div>
        </Drawer>
      )}
      <small>
        Biến động theo kỳ · Các chỉ số hồ sơ tính tại ngày hiện tại.
      </small>
    </>
  );
}

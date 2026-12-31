import { BoardLayout } from "../../../shared/ui/BoardLayout";
import { PhotoCover } from "../../../shared/ui/ProjectPhotos";
import { photoKey } from "../../../shared/ui/project-photo";
import { type ReactNode, useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Users,
  ContactRound,
  Timer,
  Radio,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  CalendarDays,
  Layers3,
  Presentation,
  Route,
  LucideIcon,
} from "lucide-react";
import {
  type Lead,
  type State,
  type Criteria,
  stages,
  products,
  channels,
  issues,
  filterRows,
  sourceGroup,
  actors,
  action,
  type Case,
  type Brand,
  brands,
} from "./logic";

export type Explore = (title: string, f: Criteria) => void;
const palette = [
  "#2260e9",
  "#17b79c",
  "#8761e6",
  "#f5ac3a",
  "#51bce5",
  "#e65e80",
];
function series(data: Lead[], days: number) {
  return Array.from(
    { length: days },
    (_, i) => data.filter((r) => r.day === 29 - days + i).length,
  );
}
function points(v: number[], w: number, h: number, max: number) {
  const xy = v.map((n, i) => [(i * w) / (v.length - 1), h - (n * h) / max]);
  return xy.reduce((p, [x, y], i) => {
    if (!i) return "M0," + y;
    const [a, b] = xy[i - 1],
      dx = (x - a) * 0.43;
    return p + " C" + [a + dx, b, x - dx, y, x, y].join(",");
  }, "");
}
function Metric({
  label,
  value,
  caption,
  icon: Icon,
  i,
  values,
  open,
}: {
  label: string;
  value: number;
  caption: string;
  icon: LucideIcon;
  i: number;
  values: number[];
  open: () => void;
}) {
  const color = "currentColor";
  const path = points(values, 98, 31, Math.max(...values, 1));
  return (
    <button className={"card metric m" + i} onClick={open}>
      <span className="flex">
        <i className="mark">
          <Icon size={19} />
        </i>
        {label}
        <ArrowUpRight className="push" size={16} />
      </span>
      <strong className="number">{value}</strong>
      <small>{caption}</small>
      {i === 3 ? (
        <div className="twoLights">
          {brands.map((b) => (
            <i key={b} />
          ))}
        </div>
      ) : (
        <svg className="spark" aria-hidden="true" viewBox="0 -2 99 38">
          <defs>
            <linearGradient id={"mini" + i} x2="0" y2="1">
              <stop stopColor={color} stopOpacity=".23" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={path + " L98,36 L0,36 Z"} fill={"url(#mini" + i + ")"} />
          <path d={path} strokeWidth="2" fill="none" stroke={color} />
        </svg>
      )}
    </button>
  );
}
export function Trend({
  data,
  period,
  open,
}: {
  data: Lead[];
  period: number;
  open: Explore;
}) {
  const [at, hover] = useState<number | null>(null);
  const all = series(data, period),
    sales = series(
      data.filter((r) => r.stage >= 4),
      period,
    );
  const max = Math.max(4, Math.ceil(Math.max(...all) / 4) * 4);
  const style = (n: number) => ({ left: (100 * n) / (period - 1) + "%" });
  return (
    <article className="card trend">
      <div className="blocktitle">
        <h3>Xu hướng tiếp nhận</h3>
        <div className="flex legend">
          <span>
            <i />
            Lead
          </span>
          <span>
            <i />
            Đã bàn giao
          </span>
        </div>
      </div>
      <div style={{overflowX:"auto",maxWidth:"100%"}}><div style={{minWidth:period*42+60}}>
      <div className="chart" onMouseLeave={() => hover(null)}>
        {[4, 3, 2, 1, 0].map((n) => (
          <div key={n} style={{ bottom: n * 25 + "%" }} className="gridline">
            <span>{(max * n) / 4}</span>
          </div>
        ))}
        <svg
          className="curves"
          viewBox="0 0 650 180"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="area" x2="0" y2="1">
              <stop stopColor="#2666ff" stopOpacity=".25" />
              <stop offset="1" stopColor="#2666ff" stopOpacity=".015" />
            </linearGradient>
          </defs>
          <path
            d={points(all, 650, 180, max) + "L650 180H0Z"}
            fill="url(#area)"
          />
          {[all, sales].map((v, i) => (
            <path
              key={i}
              className="line"
              vectorEffect="non-scaling-stroke"
              d={points(v, 650, 180, max)}
              pathLength={1}
              fill="none"
              stroke={palette[i]}
              strokeWidth="2.8"
            />
          ))}
        </svg>
        {all.map((val, i) => {
          const day = 29 - period + i;
          return (
            <button
              type="button"
              className="dotarea"
              style={{ ...style(i), width: 100 / period + "%" }}
              key={day}
              onFocus={() => hover(i)}
              onBlur={() => hover(null)}
              onPointerEnter={() => hover(i)}
              onClick={() => open("Ngày " + day + "/12", { day: String(day) })}
              aria-label={
                day + "/12 · " + val + " Lead, " + sales[i] + " đã bàn giao"
              }
            >
              {(i === period - 1 || i === at || period === 7) &&
                [val, sales[i]].map((v, j) => (
                  <i
                    key={j}
                    style={{
                      background: palette[j],
                      bottom: (v / max) * 100 + "%",
                    }}
                  />
                ))}
              {((i % Math.ceil(period / 7) === 0 && i < period - 2) ||
                i === period - 1 ||
                period === 7) && <span>{String(day).padStart(2, "0")}/12</span>}
            </button>
          );
        })}
        {at !== null && at < period && (
          <div
            className="tip"
            style={{
              left: Math.min(77, Math.max(23, (100 * at) / (period - 1))) + "%",
            }}
          >
            <b>Ngày {29 - period + at}/12</b>
            <br />
            {all[at]} Lead · {sales[at]} bàn giao
          </div>
        )}
      </div>
      </div></div>
      <select
        className="vk-trend-day"
        aria-label="Xem khách theo ngày trên biểu đồ"
        value=""
        onChange={(e) => {
          const day = e.currentTarget.value;
          if (day) open("Ngày " + day + "/12", { day });
        }}
      >
        <option value="" disabled>Chọn ngày để xem khách hàng</option>
        {all.map((n, i) => {
          const day = 29 - period + i;
          return (
            <option key={day} value={day}>
              {day}/12 · {n} Lead · {sales[i]} đã bàn giao
            </option>
          );
        })}
      </select>
    </article>
  );
}
export function Sources({ data, open }: { data: Lead[]; open: Explore }) {
  const [highlight, set] = useState(-1);
  const n = data.length;
  const sources = data.some((r) => sourceGroup(r) === "Khác")
    ? [...channels, "Khác"]
    : channels;
  const values = sources.map(
    (s) => data.filter((r) => sourceGroup(r) === s).length,
  );
  return (
    <article className="card sources">
      <div className="blocktitle">
        <h3>Nguồn khách hàng</h3>
        <button
          className="icon"
          aria-label="Mở tất cả nguồn"
          onClick={() => open("Tất cả nguồn", {})}
        >
          <ArrowUpRight size={17} />
        </button>
      </div>
      <div className="donutFlex" onMouseLeave={() => set(-1)}>
        <div className="ring">
          <svg viewBox="0 0 132 132" aria-hidden="true">
            <circle
              cx="66"
              cy="66"
              r="54"
              fill="none"
              stroke="var(--edge)"
              strokeWidth="16"
            />
            {values.map(
              (v, i) =>
                v > 0 && (
                  <circle
                    key={i}
                    cx="66"
                    cy="66"
                    r="54"
                    pathLength={100}
                    fill="none"
                    stroke={palette[i]}
                    strokeWidth={highlight === i ? 20 : 16}
                    strokeDasharray={
                      Math.max(0.2, (v * 100) / n - 0.65) + " 100"
                    }
                    strokeDashoffset={
                      (-100 * values.slice(0, i).reduce((x, y) => x + y, 0)) / n
                    }
                    opacity={highlight === -1 || highlight === i ? 1 : 0.35}
                    onPointerEnter={() => set(i)}
                    onClick={() => open(sources[i], { source: sources[i] })}
                  />
                ),
            )}
          </svg>
          <div>
            <b>{highlight < 0 ? n : values[highlight]}</b>
            <small>{highlight < 0 ? "Tổng Lead" : sources[highlight]}</small>
          </div>
        </div>
        <div className="sourcelist">
          {sources.map((s, i) => (
            <button
              key={s}
              onPointerEnter={() => set(i)}
              onFocus={() => set(i)}
              onBlur={() => set(-1)}
              onClick={() => open(s, { source: s })}
            >
              <i style={{ background: palette[i] }} />
              {s}
              <b>{values[i]}</b>
              <small>{n ? Math.round((values[i] * 100) / n) + "%" : "—"}</small>
            </button>
          ))}
        </div>
      </div>
    </article>
  );
}
export function Dash({
  profile,
  overview,
  mascot,
  portals,
  notify,
  waiting,
  portal,
  data,
  s,
  open,
  logs,
  present,
  table,
  filter,
  setFilter,
}: {
  profile?: string;
  overview: ReactNode;
  mascot: string;
  portals: boolean;
  notify: () => void;
  waiting: Case[];
  portal: (b: Brand) => void;
  data: Lead[];
  s: State;
  open: Explore;
  logs: () => void;
  present: () => void;
  table: () => void;
  filter: Criteria;
  setFilter: (f: Criteria) => void;
}) {
  const days = Number(filter.days || 28),
    filtered = filterRows(data, { ...filter, days: String(days) }),
    late = filtered.filter((r) => r.late),
    dealt = filtered.filter((r) => r.stage >= 4);
  const errors = issues(s);
  const awaiting = filtered.filter((t) => t.stage === 4);
  const areas = Array.from(new Set(filtered.map((t) => t.region)))
    .map((region) => ({
      region,
      count: filtered.filter((t) => t.region === region).length,
    }))
    .sort((a, b) => b.count - a.count);
  const max = areas[0]?.count || 1;
  const inspect: Explore = (title, f) => open(title, { ...filter, ...f });
  const draw = JSON.stringify(filter);
  const albumKey = photoKey(["marketing",profile || "local","dashboard"]);

  return (
    <>

      <section className="marketingHero" aria-labelledby="marketingTitle">
        <PhotoCover key={albumKey} albumKey={albumKey}/>
        <svg className="circuit" viewBox="0 0 560 150" fill="none" aria-hidden="true">
          <path d="M156 12h92l25 25h98l24 24h163M8 45h130l22 22h95l21-21h80l25 25h177M0 95h110l16 16h74M280 94h80l18-18h180M62 136h112l26-26h116l14 14h90l24-24h114" />
          <path stroke="#ffe099" d="M220 143h98l32-32h90l18-18h100" />
          {[[156,12],[8,45],[200,111],[280,94],[62,136],[220,143]].map(([x,y]) => (
            <circle key={x} cx={x} cy={y} r="3" fill={x === 220 ? "#ffe099" : "#b4d6ff"} stroke="none" />
          ))}
        </svg>
        <i
          aria-hidden="true"
          className="heroMascot"
          style={{ backgroundImage: "url(" + mascot + ")" }}
        />
        <div className="heroText">
          <span><CalendarDays size={15} /> Đến 28/12/2026 · {filter.brand || "Tất cả thương hiệu"}</span>
          <h1 id="marketingTitle" title="Tổng quan Marketing">Dashboard</h1>
          {filtered.length ? (
            <p>Đã bàn giao <b>{dealt.length}/{filtered.length}</b> Lead cho Kinh doanh trong {days} ngày.</p>
          ) : (
            <p>Không có Lead phù hợp trong {days} ngày.</p>
          )}
        </div>
        <div className="heroActions">
          <button onClick={() => inspect("Lead quá hạn", { late: true })}>
            {late.length} Lead quá hạn <ArrowUpRight size={15} />
          </button>
          {portals && (
            <button onClick={present}>Hành trình đại lý <Presentation size={16} /></button>
          )}
        </div>
      </section>
      {overview}
      <div className="rowtitle leadFilters">
        <h2>Tiếp nhận và bàn giao Lead</h2>
        <div className="tools">
          <label className="select">
            <Layers3 size={16} />
            <select
              aria-label="Thương hiệu"
              value={filter.brand || ""}
              onChange={(e) => setFilter({ ...filter, brand: e.target.value })}
            >
              <option value="">Tất cả thương hiệu</option>
              {products.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="select">
            <CalendarDays size={16} />
            <select
              aria-label="Khoảng thời gian"
              value={days}
              onChange={(e) => setFilter({ ...filter, days: e.target.value })}
            >
              {[28, 14, 7].map((n) => (
                <option value={n} key={n}>
                  {String(29 - n).padStart(2, "0")} – 28/12/2026
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <section className="kpis">
        <Metric
          label="Tổng Lead"
          value={filtered.length}
          caption={days + " ngày trong kỳ"}
          icon={Users}
          i={0}
          values={series(filtered, days)}
          open={() => inspect("Tất cả Lead", {})}
        />
        <Metric
          label="Đã bàn giao"
          value={dealt.length}
          caption={
            filtered.length
              ? ((100 * dealt.length) / filtered.length).toLocaleString(
                  "vi-VN",
                  { maximumFractionDigits: 1 },
                ) + "% tổng Lead"
              : "Chưa có dữ liệu"
          }
          icon={ContactRound}
          i={1}
          values={series(dealt, days)}
          open={() => inspect("Đã bàn giao", { focus: "sales" })}
        />
        <Metric
          label="Quá hạn"
          value={late.length}
          caption={late.length ? "Cần xử lý" : "Đúng hạn"}
          icon={Timer}
          i={2}
          values={series(late, days)}
          open={() => inspect("Lead quá hạn", { late: true })}
        />
        {portals ? (
          <Metric
            label="Lỗi kết nối"
            value={errors.length}
            caption={
              errors.length ? "Cần đối soát" : "Hai cổng thử · toàn hệ thống"
            }
            icon={Radio}
            i={3}
            values={[]}
            open={logs}
          />
        ) : (
          <Metric
            label="Chờ nhận"
            value={awaiting.length}
            caption="Chờ Sale tiếp nhận"
            i={3}
            icon={Timer}
            values={series(awaiting, days)}
            open={() => inspect("Chờ nhận", { stage: "4" })}
          />
        )}
      </section>
      <BoardLayout board="marketing" user={profile||"local"} admin={profile==="Giám đốc" || profile==="Quản trị"} title="CRM Marketing"
        cards={[
          {id:"trend",title:"Lead và bàn giao",width:4,content:<Trend key={draw} data={filtered} period={days} open={inspect}/>},
          {id:"sources",title:"Nguồn Lead",width:2,content:<Sources key={draw} data={filtered} open={inspect}/>},
          {id:"areas",title:"Lead theo địa bàn",content:(
        <article className="card">
          <div className="blocktitle">
            <h3>Lead theo địa bàn</h3>
            <small>{filtered.length} hồ sơ</small>
          </div>
          <div className="areaBars">
            {areas.map(({ region, count }) => (
              <button key={region} onClick={() => inspect(region, { region })}>
                <span>{region}</span>
                <span>
                  <i style={{ width: (100 * count) / max + "%" }} />
                </span>
                <b>{count}</b>
              </button>
            ))}
            {!areas.length && <p>Chưa có Lead trong kỳ.</p>}
          </div>
        </article>
          )},
          {id:"handover",title:"Theo dõi bàn giao",content:(
        <article className="card">
          <div className="blocktitle">
            <h3>Theo dõi bàn giao</h3>
            <button className="link" onClick={notify}>
              Thông báo <ArrowRight size={15} />
            </button>
          </div>
          {(
            [
              ["Thiếu địa bàn", { region: "Chưa có địa bàn" }],
              ["Chưa bàn giao", { focus: "active" }],
              ["Chờ Sale nhận", { stage: "4" }],
              ["Chờ ghi kết quả", { stage: "5" }],
            ] as const
          ).map(([title, criteria]) => (
            <button
              key={title}
              className="task"
              onClick={() => inspect(title, criteria)}
            >
              {title}
              <b className="push">{filterRows(filtered, criteria).length}</b>
              <ChevronRight />
            </button>
          ))}
        </article>
          )},
          {id:"process",title:"Quy trình Marketing",width:6,content:(
      <article className="card process">
        <div className="blocktitle">
          <h3>Quy trình Marketing</h3>
          <button className="link" onClick={table}>
            Bảng Lead <ArrowRight size={16} />
          </button>
        </div>
        <div className="pipeline">
          {stages.map((label, i) => {
            const batch = filtered.filter((r) => r.stage === i),
              due = batch.filter((r) => r.late).length;
            return (
              <button
                key={i}
                onClick={() => inspect(label, { stage: String(i) })}
              >
                <span>0{i + 1}</span>
                {label}
                <b>{batch.length}</b>
                {due > 0 ? (
                  <small>{due} quá hạn</small>
                ) : (
                  <small className="muted">
                    {batch.length ? "Đúng hạn" : "Chưa có"}
                  </small>
                )}
              </button>
            );
          })}
        </div>
      </article>
          )},
          {id:"pending",title:"Việc cần xử lý",content:(
        <article className="card">
          <div className="blocktitle">
            <h3>Việc cần xử lý</h3>
            <span className="badge amber">
              {late.length + errors.length + waiting.length}
            </span>
          </div>
          {waiting.map((c) => (
            <button
              key={c.brand}
              className="task"
              onClick={() => portal(c.brand)}
            >
              <Route />
              {c.brand} · {action[c.step]}
              <b className="push">{actors[c.step]}</b>
              <ChevronRight />
            </button>
          ))}
          {errors.map((c) => (
            <button key={c.brand} className="task" onClick={logs}>
              <AlertTriangle />
              {c.brand} · {c.fault}
              <ChevronRight className="push" />
            </button>
          ))}
          {stages.map((label, i) => {
            const count = late.filter((r) => r.stage === i).length;
            return (
              count > 0 && (
                <button
                  key={label}
                  className="task"
                  onClick={() =>
                    inspect(label + " quá hạn", {
                      late: true,
                      stage: String(i),
                    })
                  }
                >
                  <Timer />
                  {label}
                  <b className="push">{count} quá hạn</b>
                  <ChevronRight />
                </button>
              )
            );
          })}
          {!late.length && !errors.length && !waiting.length && (
            <p className="flex">
              <CheckCircle2 />
              Không có việc quá hạn hay lỗi cổng.
            </p>
          )}
        </article>
          )},
          {id:"portal",title:portals?"Xét hạng đại lý":"Hồ sơ cần nhận",content:portals ? (
          <article className="showBanner">
            <span className="flex">
              <Route size={17} /> CRM & CỔNG ĐẠI LÝ
            </span>
            <h2>Hành trình xét hạng đại lý</h2>
            <p>Từ yêu cầu trên web đến khi hai bên khớp hạng.</p>
            <button onClick={present}>
              <Presentation size={17} />
              Chạy thử hành trình
            </button>
          </article>
        ) : (
          <article className="card">
            <h3>Hồ sơ cần nhận</h3>
            <button
              className="task"
              onClick={() => inspect("Chờ nhận", { stage: "4" })}
            >
              Mở danh sách <b className="push">{awaiting.length}</b>
              <ChevronRight />
            </button>
          </article>
          )},
        ]}/>
    </>
  );
}

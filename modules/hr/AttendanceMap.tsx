import { useId, useState } from "react";
import {
  Building2,
  BriefcaseBusiness,
  MapPinned,
  Minus,
  Plus,
  LocateFixed,
  ArrowUpRight,
  UsersRound,
} from "lucide-react";
import { type Punch, type Org, organs } from "./types";
import { chosen, reviewState, stamp, workday } from "./logic/calendar";
import { assigned, activeSite, siteFor, anomalies } from "./logic/projects";
import { fold } from "./logic/import";
import { Drawer, Empty, useHr, Badge } from "./ui";

export function SiteMap({
  name,
  site,
  radius,
  record,
  big = false,
}: {
  name: string;
  site: Org;
  radius: number;
  record?: Pick<Punch, "distance" | "accuracy">;
  big?: boolean;
}) {
  const [zoom, scale] = useState(1);
  const uid = useId().replaceAll(":", "");
  const field = site === "CT",
    px = field ? 213 : site === "KHO" ? 275 : 244;
  const far = record && record.distance > radius;
  const range = record ? Math.min(1.65, record.distance / radius) * 54 : 0;
  const x = px + range * 0.83,
    y = 111 + range * 0.56;
  const fill = far ? "#c33929" : "#075ad1";
  return (
    <div className={"vk-map" + (big ? " vk-map-big" : "")}>
      <svg
        viewBox="0 0 500 220"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={"Bản đồ minh họa " + name + " · Bán kính " + radius + " m"}
      >
        <defs>
          <pattern
            id={uid + "grid"}
            patternUnits="userSpaceOnUse"
            width="105"
            height="73"
            patternTransform="rotate(-16)"
          >
            <rect width="105" height="73" fill="#e3e9ef" />
            <path
              d="M0 0H105V73H0ZM0 31H105M36 0V31M73 0V73M24 31V73"
              fill="none"
              stroke="white"
              strokeWidth="4"
            />
            <path
              d="M8 10h20m17 10h20M34 56h27m20-10h16"
              stroke="#cedae4"
              strokeWidth="7"
              strokeLinecap="round"
            />
          </pattern>
        </defs>
        <g transform={"translate(" + px + " 111) scale(" + zoom + ") translate(" + -px + " -111)"}>
          <rect x="-450" y="-300" width="1400" height="820" fill={"url(#" + uid + "grid)"} />
          <path
            d="M66 82l45 -13 19 59 -55 16zM280 174l51 -15 20 63 -55 8zM385 32l59 -22 15 38 -68 25z"
            fill="#abe0bb"
            stroke="white"
            strokeWidth="3"
          />
          <path
            d="M382 -220 C314 -54 459 28 374 112 S392 252 340 458"
            fill="none"
            stroke="#abdae5"
            strokeWidth="58"
          />
          <path
            d="M382 -220 C314 -54 459 28 374 112 S392 252 340 458"
            fill="none"
            stroke="#84ceea"
            strokeWidth="49"
          />
          {[
            "M-80 228L181 149 252 126 385 89 638 -6",
            "M103 -123L173 128Q184 151 206 182L252 364",
            "M248 -85L314 129 402 360",
            "M-70 123L294 22 411 -11",
            "M12 294L620 118",
          ].map((d, i) => (
            <g key={i}>
              <path d={d} fill="none" stroke="#c8d4db" strokeWidth={i ? 11 : 16} />
              <path d={d} fill="none" stroke="#fff" strokeWidth={i ? 8 : 13} />
              {!i && <path d={d} fill="none" stroke="#ffce72" strokeWidth="6" />}
            </g>
          ))}
          <g
            fill="#52687b"
            stroke="#f8fbff"
            strokeWidth="3"
            paintOrder="stroke"
            fontSize="11"
            fontWeight="700"
          >
            <text x="74" y="98" transform="rotate(-16 74 98)">
              Công viên
            </text>
            <text x="285" y="45" transform="rotate(-16 285 45)">
              Khu dân cư
            </text>
            <text x="80" y="184" transform="rotate(-16 80 184)">
              Đường số 2
            </text>
            <text x="309" y="108" transform="rotate(-16 309 108)">
              Cầu Đông
            </text>
            <text x="405" y="172">
              Bờ Đông
            </text>
          </g>
          <circle
            cx={px}
            cy="111"
            r="54"
            fill="#0d7ceb"
            fillOpacity=".14"
            stroke="#126bd5"
            strokeWidth="1.8"
            strokeDasharray="5 3"
          />
          <g transform={"translate(" + px + " 111)"}>
            <ellipse rx="10" ry="4" fill="#123675" opacity=".22" />
            <path
              d="M0 0Q-18 -18 -18 -28A18 18 0 1 1 18 -28Q18 -18 0 0"
              fill={field ? "#087d76" : "#0f56bb"}
              stroke="white"
              strokeWidth="2.3"
            />
            <circle cy="-28" r="7" fill="white" />
          </g>
          {record && (
            <g>
              <circle
                cx={x}
                cy={y}
                r={Math.min(58, Math.max(11, (54 * record.accuracy) / radius))}
                fill={fill}
                fillOpacity=".17"
                stroke={fill}
                strokeOpacity=".45"
              />
              <circle cx={x} cy={y} r="7" fill={fill} stroke="white" strokeWidth="3" />
            </g>
          )}
        </g>
      </svg>
      <span className="vk-map-note">
        <MapPinned size={14} />
        Bản đồ mẫu
      </span>
      <div className="vk-zoom">
        {(
          [
            [Plus, "Phóng to", 0.25],
            [Minus, "Thu nhỏ", -0.25],
            [LocateFixed, "Căn giữa", 0],
          ] as const
        ).map(([Icon, label, delta]) => (
          <button
            key={label}
            type="button"
            title={label}
            aria-label={label}
            onClick={() => scale(delta ? Math.min(2, Math.max(0.75, zoom + delta)) : 1)}
          >
            <Icon size={16} />
          </button>
        ))}
      </div>
      <div className="vk-position">
        <b>{name}</b>
        <span>
          {record ? "Cách " + record.distance + " m · ±" + record.accuracy + " m · " : ""}
          Bán kính {radius} m
        </span>
      </div>
    </div>
  );
}

export function MapReview({ v }: { v: Punch }) {
  const { db } = useHr();
  const point = siteFor(db, v.project);
  return (
    <SiteMap
      name={v.pointName || point?.name || organs[v.site]}
      site={v.site}
      radius={v.radius ?? point?.radius ?? db.policy.radius[v.site]}
      record={v}
    />
  );
}

export function ModePicker({ trip, change }: { trip: boolean; change: (t: boolean) => void }) {
  return (
    <div className="vk-modes" role="group" aria-label="Nơi chấm công">
      <button type="button" aria-pressed={!trip} onClick={() => change(false)}>
        <Building2 size={18} />
        Công ty
      </button>
      <button type="button" aria-pressed={trip} onClick={() => change(true)}>
        <BriefcaseBusiness size={18} />
        Công tác
      </button>
    </div>
  );
}

export function placeFor(db: Parameters<typeof siteFor>[0], employee: string, site: Org, day: string) {
  const points = (db.sites ?? []).filter((p) => p.site === site && activeSite(p, day));
  const trip = db.forms.find(
    (f) =>
      f.employee === employee &&
      f.from <= day &&
      day <= f.to &&
      f.kind === "CONG_TAC" &&
      f.status === "Đã duyệt" &&
      points.some((p) => p.id === f.project),
  );
  return points.find((p) => p.id === trip?.project) ?? points.find((p) => assigned(db, employee, p.id, day));
}

const modes = ["Tất cả", "Công ty", "Công tác", "Chưa chấm", "Cần xác minh", "Nghỉ phép", "Muộn / sớm"];
export function TeamMap() {
  const { db, staff, show, today, overlay, leader } = useHr();
  const [day, date] = useState(overlay?.day || today),
    [term, search] = useState(""),
    [kind, pick] = useState(0),
    [person, select] = useState(""),
    [org, area] = useState(""),
    [point, choose] = useState("");
  const rows = staff
    .filter(
      (p) =>
        p.joined <= day &&
        (!org || p.org === org) &&
        fold(p.id + " " + p.name + " " + p.code).includes(fold(term)),
    )
    .map((p) => {
      const r = workday(db, p, day, today);
      const v = [...r.items].sort((a, b) => b.time.localeCompare(a.time))[0];
      const pending = r.items.some((i) => reviewState(db, i) === "Chờ duyệt");
      const type = !v
        ? r.leave
          ? "Nghỉ phép"
          : r.scheduled
            ? "Chưa chấm"
            : "Ngày nghỉ"
        : v.site === "CT"
          ? "Công tác"
          : "Công ty";
      const tags = anomalies(db, r, today);
      return { p, r, v, pending, type, tags };
    })
    .filter((x) => !point || x.r.items.some((i) => i.project === point));
  const groups = modes.map((m, i) =>
    rows.filter((x) =>
      i === 0 ? true : i === 4 ? x.pending : i === 6 ? !!(x.r.late || x.r.early) : x.type === m,
    ),
  );
  const list = groups[kind],
    active = list.find((x) => x.p.id === person) ?? list[0];
  const v = active?.v;
  return (
    <Drawer title={leader ? "Theo dõi chấm công" : "Bản đồ chấm công của tôi"} wide>
      <div className="vk-map-filter">
        <input
          aria-label="Ngày theo dõi"
          type="date"
          value={day}
          max={today}
          onChange={(e) => {
            if (e.target.value && e.target.value <= today) date(e.target.value);
          }}
        />
        <input
          type="search"
          placeholder="Tìm tên, mã nhân viên"
          aria-label="Tìm nhân viên trên bản đồ"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Đơn vị" value={org} onChange={(e) => area(e.target.value)}>
          <option value="">Tất cả đơn vị</option>
          {Object.entries(organs).map(([k, s]) => (
            <option key={k} value={k}>
              {s}
            </option>
          ))}
        </select>
        <select aria-label="Điểm chấm công" value={point} onChange={(e) => choose(e.target.value)}>
          <option value="">Tất cả điểm</option>
          {Array.from(new Set(rowsForPoints())).map((k) => (
            <option key={k} value={k}>
              {siteFor(db, k)?.name || k}
            </option>
          ))}
        </select>
      </div>
      <div className="h-wrap vk-chip-list">
        {modes.map((m, i) => (
          <button type="button" key={m} aria-pressed={kind === i} onClick={() => pick(i)}>
            {m} · {groups[i].length}
          </button>
        ))}
      </div>
      {!active ? (
        <Empty>Không có nhân viên phù hợp.</Empty>
      ) : (
        <div className="vk-team">
          <div className="vk-directory">
            {list.map(({ p, v, pending, type }) => (
              <button
                type="button"
                key={p.id}
                aria-pressed={p.id === active.p.id}
                onClick={() => select(p.id)}
              >
                <i data-mode={pending ? "Chờ" : type} />
                <span>
                  <b>{p.name}</b>
                  <small>
                    {v?.time || "—"} · {type}
                    {pending ? " · Cần xác minh" : ""}
                  </small>
                </span>
              </button>
            ))}
          </div>
          <div className="h-stack">
            {v ? <MapReview v={v} /> : <Empty>Chưa có vị trí ghi nhận cho ngày này.</Empty>}
            <div className="h-row">
              <b>
                {active.p.name} · {active.p.id}
              </b>
              <Badge text={active.r.status} />
            </div>
            <small>
              {stamp(day)} · {chosen(db, active.p, day).name} · {active.type}
            </small>
            {v && <small>Vị trí mẫu lúc {v.time}, không theo dõi trực tiếp.</small>}
            {active.r.items.map((i) => (
              <button
                key={i.id}
                type="button"
                className="h-line"
                onClick={() => show({ type: "review", id: i.id })}
              >
                <b>
                  {i.kind === "in" ? "VÀO" : "RA"} {i.time}
                </b>{" "}
                {i.project || organs[i.site]} · {reviewState(db, i)}
                <ArrowUpRight size={16} />
              </button>
            ))}
            {active.tags.length > 0 && <div className="h-warn">{active.tags.join(" · ")}</div>}
            <button type="button" onClick={() => show({ type: "day", employee: active.p.id, day })}>
              Chi tiết ngày công
            </button>
          </div>
        </div>
      )}
    </Drawer>
  );
  function rowsForPoints() {
    return db.punches
      .filter((v) => v.day === day && v.project && staff.some((p) => p.id === v.employee))
      .map((v) => v.project);
  }
}

export function ViewMap() {
  const { show, leader } = useHr();
  return (
    <button type="button" onClick={() => show({ type: "map" })}>
      {leader ? <UsersRound size={17} /> : <MapPinned size={17} />}{" "}
      {leader ? "Theo dõi trên bản đồ" : "Bản đồ của tôi"}
    </button>
  );
}

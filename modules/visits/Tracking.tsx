import { useState } from "react";
import {
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  Image as Photo,
  LocateFixed,
  MapPin,
  RefreshCw,
  Route,
  Search,
  UserRound,
  Users,
} from "lucide-react";
import {
  members,
  searchTeam,
  statusNames,
  stopKey,
  markerState,
  type Member,
  type Status,
} from "./logic/tracking";
import { dateText, timeText, type Row } from "./logic/summary";
import { state, issues, flags } from "./logic/routes";
import { TrackingMap } from "./TrackingMap";
import { SamplePhoto, type Target } from "./VisitDialog";
import type { BoardProps } from "./types";
type Props = { p: BoardProps; open: (t: Target) => void; go: (id: string) => void };
const sections = [
  ["team", "Danh sách", Users],
  ["route", "Lộ trình", Route],
  ["watch", "Sơ đồ", LocateFixed],
  ["photos", "Hình ảnh", Photo],
] as const;
const statuses = Object.keys(statusNames) as Status[];
const clock = (value: string) =>
  new Date(value).toLocaleTimeString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
  });
function shift(day: string, n: number) {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function Person({ m }: { m: Member }) {
  const last = m.latest?.s.events.at(-1);
  return (
    <>
      <span className="tr-avatar" data-marker={m.status}>
        {m.name
          .split(/\s+/)
          .slice(-2)
          .map((x) => x[0])
          .join("")
          .toUpperCase()}
        <i />
      </span>
      <div className="tr-identity">
        <strong>{m.name}</strong> <small>{m.code}</small>
        <div className="tr-latest">
          {last ? (
            <>
              {clock(last.at)} · {last.kind === "in" ? "Đến" : "Rời"} {m.latest?.s.site}
            </>
          ) : m.rows.length ? (
            "Hẹn " + m.rows[0].s.time + " · " + m.rows[0].s.site
          ) : (
            "Chưa có tuyến đã duyệt"
          )}
        </div>
        <div className="tr-count">
          <span>{m.rows.length - m.arrived} chưa ghé</span>
          <span>{m.arrived} đã đến</span>
        </div>
      </div>
    </>
  );
}
export function Tracking({ p, open, go }: Props) {
  const initial = p.tracking;
  const [day, date] = useState(
    initial?.day && /^\d{4}-\d\d-\d\d$/.test(initial.day) && Number.isFinite(Date.parse(initial.day))
      ? initial.day
      : p.today,
  );
  const [id, pick] = useState(initial?.person || ""),
    [area, filter] = useState(initial?.area || "");
  const [section, tab] = useState(
    initial?.section && sections.some(([k]) => k === initial.section) ? initial.section : "team",
  );
  const [status, group] = useState<Status | "">(""),
    [term, search] = useState(""),
    [working, wait] = useState(false),
    [feedback, show] = useState("");
  const staff = p.staff ?? [],
    routes = p.actor.leader ? p.routes : p.routes.filter((r) => r.owner === p.actor.id);
  const roster = members(
    routes,
    p.actor.leader ? staff : staff.filter((x) => x.id === p.actor.id),
    p.clients,
    day,
    area,
    !!p.demo,
  );
  const matched = searchTeam(roster, term);
  const visible = matched.filter((x) => !status || x.status === status);
  const person = visible.find((x) => x.id === id) ?? (visible.length === 1 ? visible[0] : undefined);
  const overview = section === "team";
  const selected = !overview && person ? [person] : visible;
  const rows = selected.flatMap((m) => m.rows);
  const visited = selected.reduce((n, m) => n + m.arrived, 0),
    done = selected.reduce((n, m) => n + m.done, 0);
  const names = new Map(roster.map((m) => [m.id, m.name]));
  const photos = rows
    .flatMap((row) => row.s.events.filter((e) => e.photo).map((e) => ({ row, e })))
    .sort((a, b) => Date.parse(b.e.at) - Date.parse(a.e.at));
  const cities = [...new Set(p.clients.map((c) => c.city).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "vi"),
  );
  const select = (who: string) => {
    pick(who);
    p.onTrack?.({ tperson: who });
  };
  const switchTab = (name: string) => {
    tab(name);
    if (name === "team") pick("");
    p.onTrack?.(name === "team" ? { tsection: name, tperson: "" } : { tsection: name });
  };
  const changeDay = (value: string) => {
    if (!value || value.length !== 10) return;
    date(value);
    p.onTrack?.({ tday: value });
    show("");
  };
  function reset() {
    search("");
    group("");
    filter("");
    pick("");
    p.onTrack?.({ tperson: "", tarea: "" });
  }
  function result({ r, s }: Row) {
    return (
      <article key={r.id + s.id} className="tr-stop" data-marker={markerState({ r, s })}>
        <b className="tr-time">{s.time}</b>
        <div>
          <strong>{s.site}</strong>
          <small>
            {names.get(r.owner)} · {r.title}
          </small>
          {s.events.map((e) => (
            <div key={e.id} className="tr-event">
              <span>
                {e.kind === "in" ? "Đến" : "Rời"} {clock(e.at)} ·{" "}
                {e.accuracy === null ? "Thiếu GPS" : "±" + Math.round(e.accuracy) + " m"}{" "}
                {e.distance !== null && "· Cách điểm " + Math.round(e.distance) + " m"}
              </span>
              {(e.photo || e.accuracy !== null) && (
                <button onClick={() => open({ mode: "proof", r, s, proof: e })}>
                  <Camera size={14} />
                  {e.photo ? "Ảnh" : "GPS"}
                </button>
              )}
            </div>
          ))}
          {issues(s).length > 0 && (
            <small>
              {issues(s)
                .map((x) => flags[x])
                .join(" · ")}
            </small>
          )}
          {s.report && <p>{s.report.result}</p>}
          {s.review && <small>Đối chiếu · {s.review.reason}</small>}
        </div>
        <div className="tr-stop-actions">
          <b>{state(s)}</b>
          {p.actor.leader && p.actor.id !== r.owner && state(s) === "Chờ xác minh" && (
            <button onClick={() => open({ mode: "review", r, s })}>Xác minh</button>
          )}
          <button onClick={() => go(r.id)}>
            Xem tuyến <ChevronRight size={14} />
          </button>
        </div>
      </article>
    );
  }
  return (
    <section className={overview ? "tr tr-summary" : "tr"} aria-label="Theo dõi nhân viên">
      <header className="tr-head">
        <h2>{p.actor.leader ? "Nhân viên đi tuyến" : "Tuyến của tôi"}</h2>
        <nav aria-label="Theo dõi nhân viên">
          {sections.map(([key, label, Icon]) => (
            <button key={key} aria-current={section === key ? "page" : undefined} onClick={() => switchTab(key)}>
              <Icon size={16} />
              {label}
              {key === "photos" ? <span>{photos.length}</span> : null}
            </button>
          ))}
        </nav>
        <div className="tr-date">
          <button aria-label="Ngày trước" onClick={() => changeDay(shift(day, -1))}>
            <ChevronLeft size={16} />
          </button>
          <label>
            <CalendarDays size={15} />
            <input type="date" value={day} aria-label="Ngày hẹn" onChange={(e) => changeDay(e.target.value)} />
          </label>
          <button aria-label="Ngày sau" onClick={() => changeDay(shift(day, 1))}>
            <ChevronRight size={16} />
          </button>
          {day !== p.today && <button onClick={() => changeDay(p.today)}>Hôm nay</button>}
        </div>
      </header>
      <div className="tr-layout">
        <section className="tr-left" aria-label="Danh sách nhân viên">
          <div className="tr-area">
            <MapPin size={17} />
            <select
              aria-label="Lọc khu vực điểm đến"
              value={area}
              onChange={(e) => {
                filter(e.target.value);
                pick("");
                p.onTrack?.({ tarea: e.target.value, tperson: "" });
              }}
            >
              <option value="">Mọi khu vực</option>
              {cities.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="tr-filters">
            <button
              aria-label={"Tất cả · " + matched.length}
              aria-pressed={!status}
              onClick={() => {
                group("");
                select("");
              }}
            >
              <Users size={17} />
              {overview && <span>Tất cả</span>}
              {matched.length}
            </button>
            {statuses.map((k) => {
              const n = matched.filter((m) => m.status === k).length;
              return (
                <button
                  aria-pressed={status === k}
                  key={k}
                  data-marker={k}
                  title={statusNames[k]}
                  aria-label={statusNames[k] + " · " + n}
                  onClick={() => {
                    group(k === status ? "" : k);
                    select("");
                  }}
                >
                  <UserRound fill="currentColor" size={17} />
                  {overview && <span>{statusNames[k]}</span>}
                  {n}
                </button>
              );
            })}
          </div>
          <label className="tr-search">
            <Search size={17} />
            <input
              type="search"
              value={term}
              onChange={(e) => {
                search(e.target.value);
                select("");
              }}
              aria-label="Tìm nhân viên"
              placeholder="Tìm tên hoặc mã"
            />
          </label>
          <div className="tr-people">
            {overview && (
              <div className="tr-columns">
                <span>Nhân viên</span>
                <span>Trạng thái</span>
                <span>Đã đến / Hẹn</span>
                <span>Hợp lệ</span>
                <span>Mốc gần nhất hoặc lịch hẹn</span>
                <span />
              </div>
            )}
            {visible.map((m) => (
              <button
                key={m.id}
                className="tr-person"
                aria-pressed={!overview && m.id === person?.id}
                onClick={() => {
                  if (!overview) return select(id === m.id ? "" : m.id);
                  pick(m.id);
                  tab("route");
                  p.onTrack?.({ tperson: m.id, tsection: "route" });
                }}
              >
                {overview ? <TeamRow member={m} /> : <Person m={m} />}
              </button>
            ))}
            {!visible.length && (
              <div className="tr-empty">
                <p>Không có nhân viên phù hợp.</p>
                <button onClick={reset}>Bỏ lọc</button>
              </div>
            )}
          </div>
          <footer>
            <b>{visible.length} nhân viên</b>
            {overview && (
              <span>
                {rows.length} điểm hẹn · {visited} đã đến · {done} hợp lệ
              </span>
            )}
            {!!(id || term || status || area) && <button onClick={reset}>Bỏ lọc</button>}
            {p.refresh && (
              <button
                aria-label="Làm mới tuyến"
                title="Làm mới tuyến"
                disabled={working}
                onClick={async () => {
                  wait(true);
                  try {
                    await p.refresh?.();
                    show("Đã yêu cầu làm mới");
                  } catch {
                    show("Chưa làm mới được");
                  } finally {
                    wait(false);
                  }
                }}
              >
                <RefreshCw size={16} />
              </button>
            )}
          </footer>
        </section>
        {!overview && (
          <section className="tr-right">
            <div className="tr-total">
              <b>{person?.name ?? "Tất cả nhân viên"}</b>
              <span>{rows.length} điểm hẹn</span>
              <span>{visited} đã đến</span>
              <span>{done} hợp lệ</span>
              {person && visible.length > 1 && <button onClick={() => select("")}>Xem tất cả</button>}
            </div>
            {section === "watch" && (
              <TrackingMap
                key={[day, area, person?.id, visible.map((m) => m.id).join(","), rows.map(stopKey).join(",")].join(
                  "/",
                )}
                p={p}
                people={visible}
                person={person}
                select={select}
                details={(row) => {
                  select(row.r.owner);
                  switchTab("route");
                }}
              />
            )}
            {section === "route" && (
              <div className="tr-log">
                {rows.map(result)}
                {!rows.length && <p className="tr-empty">Chưa có điểm hẹn đã duyệt ngày {dateText(day)}.</p>}
              </div>
            )}
            {section === "photos" && (
              <div className="tr-log">
                {photos.length ? (
                  <>
                    <small>Ảnh đến và rời điểm. Việc mở bằng chứng cần lý do và được ghi nhật ký.</small>
                    <div className="tr-photos">
                      {photos.map(({ row: { r, s }, e }) => (
                        <button key={e.id} onClick={() => open({ mode: "proof", r, s, proof: e })}>
                          {p.demo ? (
                            <SamplePhoto />
                          ) : (
                            <span className="tr-protected">
                              <Camera size={24} /> Mở bằng chứng
                            </span>
                          )}
                          <b>{s.site}</b>
                          <span>{names.get(r.owner)}</span>
                          <small>
                            {e.kind === "in" ? "Đến" : "Rời"} · {timeText(e.at)}
                          </small>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="tr-empty">Chưa có ảnh ghé thăm cho bộ lọc này.</p>
                )}
              </div>
            )}
            <div className="tr-legend">
              {statuses.map((k) => (
                <span key={k} data-marker={k}>
                  <i />
                  {statusNames[k]}
                </span>
              ))}
            </div>
          </section>
        )}
      </div>
      <small className="tr-note" role="status">
        {feedback && feedback + " · "}
        {p.demo ? "GPS và ảnh mô phỏng. " : ""}Chỉ ghi nhận mốc đến và rời điểm theo ngày hẹn.
      </small>
    </section>
  );
}
function TeamRow({ member: m }: { member: Member }) {
  const event = m.latest?.s.events.at(-1);
  const next = m.rows[0]?.s;
  return (
    <>
      <span className="tr-who">
        <span className="tr-avatar" data-marker={m.status}>
          {m.name
            .split(/\s+/)
            .slice(-2)
            .map((s) => s[0])
            .join("")
            .toUpperCase()}
          <i />
        </span>
        <span>
          <strong>{m.name}</strong>
          <small>{m.code}</small>
        </span>
      </span>
      <span className="tr-badge" data-marker={m.status}>
        {m.rows.length ? statusNames[m.status] : "Chưa có tuyến"}
        {m.pending > 0 ? " · " + m.pending : ""}
      </span>
      <span className="tr-progress">
        <b>
          {m.arrived}/{m.rows.length}
        </b>
        <progress aria-label="Điểm đã đến" max={m.rows.length || 1} value={m.arrived} />
      </span>
      <span className="tr-valid">
        <span>Hợp lệ </span>
        {m.done}
      </span>
      <span className="tr-place">
        {event
          ? (event.kind === "in" ? "Đến " : "Rời ") + clock(event.at) + " · " + m.latest?.s.site
          : next
            ? "Hẹn " + next.time + " · " + next.site
            : "Chưa có điểm hẹn"}
      </span>
      <ChevronRight size={16} />
    </>
  );
}

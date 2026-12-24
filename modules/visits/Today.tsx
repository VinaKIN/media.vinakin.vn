import { useEffect, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Flag,
  ListChecks,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
} from "lucide-react";
import { dayOf, state } from "./logic/routes";
import { dateText, type Row } from "./logic/summary";
import { normalize, stopKey } from "./logic/tracking";
import { byOwner, labelOf, personalOrder, timeVN, todayOf, type DailyQuery } from "./logic/today";
import { TodayPanel, type DayActions, type Selection } from "./TodayPanel";

const modes = [
  ["staff", "Theo nhân viên", Users],
  ["time", "Theo giờ", Clock3],
  ["alerts", "Cần xử lý", ListChecks],
] as const;
const metrics = [
  ["plan", "Điểm kế hoạch", Flag],
  ["done", "Hoàn thành", CheckCircle2],
  ["active", "Đang gặp", MapPin],
  ["pending", "Chờ xác minh", ShieldAlert],
] as const;
const pageSize = 20;
const at = (items: string[], index?: string) => items[Number(index) - 1] ?? "";
const indexOf = (items: string[], value: string) => (value ? String(items.indexOf(value) + 1) : "");
const readable = (s: string) =>
  s
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((t) => t[0])
    .join("")
    .toUpperCase();
const clockOf = (x: Row) =>
  x.s.events.length ? timeVN(x.s.events[0].at) + " – " + (x.s.events[1] ? timeVN(x.s.events[1].at) : "…") : "—";

export function Today({ p, open, go, message }: DayActions & { message: string }) {
  const [now, tick] = useState("");
  useEffect(() => {
    const sync = () => tick(new Date().toISOString());
    sync();
    const timer = setInterval(sync, 30000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  const day = p.demo || !now ? p.today : dayOf(now),
    clock = now ? timeVN(now) : "";
  const staff = p.staff ?? [],
    leader = p.actor.leader;
  const data = todayOf(p.routes, p.actor, staff, p.clients, day, clock);
  const owners = Array.from(
    new Set([...staff.map((s) => s.id), ...data.byPerson.keys(), ...data.previous.map((x) => x.r.owner)]),
  );
  const cities = Array.from(new Set(p.clients.map((c) => c.city.trim()).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, "vi"),
  );
  const initial = p.daily ?? {};
  const [mode, tab] = useState(
    leader ? (modes.some(([k]) => k === initial.view) ? initial.view! : "staff") : "time",
  );
  const [owner, chooseOwner] = useState(() => (leader ? at(owners, initial.person) : ""));
  const [area, chooseArea] = useState(() => at(cities, initial.area));
  const [metric, chooseMetric] = useState(() =>
    mode !== "alerts" && metrics.some(([k]) => k === initial.metric) ? initial.metric! : "",
  );
  const [term, search] = useState(""),
    [page, changePage] = useState(1);
  const [selected, select] = useState<Selection | undefined>(() => {
      const row =
        p.focusStop &&
        [...data.rows, ...data.previous].find(({ r, s }) => r.id === p.initial && s.id === p.focusStop);
      return row ? { owner: row.r.owner, stop: stopKey(row) } : undefined;
    }),
    [busy, refreshing] = useState(false);
  const person = owners.includes(owner) ? owner : "",
    city = cities.includes(area) ? area : "";
  function update(changes: Partial<Record<"mode" | "owner" | "area" | "metric" | "term", string>>) {
    const view = changes.mode ?? mode,
      filter = changes.metric ?? metric,
      who = changes.owner ?? person,
      where = changes.area ?? city;
    tab(view);
    chooseMetric(filter);
    chooseOwner(who);
    chooseArea(where);
    if (changes.term !== undefined) search(changes.term);
    changePage(1);
    if (changes.term === undefined || Object.keys(changes).length > 1) {
      const query: DailyQuery = {
        view,
        metric: filter,
        person: indexOf(owners, who),
        area: indexOf(cities, where),
      };
      p.onDaily?.(query);
    }
  }
  const clear = () => update({ metric: "", area: "", owner: "", term: "" });
  const filtered = data.filter({ owner: person, city, search: term });
  const filteredRows = filtered.rows;
  const match = (row: Row, key: string) => {
    const label = state(row.s);
    return key === "plan"
      ? !row.s.extra
      : key === "done"
        ? label === "Hoàn thành"
        : key === "active"
          ? label === "Đang gặp"
          : key === "pending"
            ? label === "Chờ xác minh"
            : true;
  };
  const results = filteredRows.filter((x) => match(x, metric));
  if (!leader) results.sort((a, b) => personalOrder(a, day, clock) - personalOrder(b, day, clock));
  const byStaff = Array.from(byOwner(results));
  const total = mode === "staff" ? byStaff.length : mode === "alerts" ? filtered.alerts.length : results.length;
  const pages = Math.max(1, Math.ceil(total / pageSize)),
    current = Math.min(pages, page);
  const slice = <T,>(items: T[]) => items.slice((current - 1) * pageSize, current * pageSize);
  const titleOf = (row: Row) => labelOf(row, day, clock);
  const showPoint = (row: Row) => select({ owner: row.r.owner, stop: stopKey(row) });
  const showTeam = (owner: string) => select({ owner });
  const who = (id: string) => {
    const name = data.name(id);
    return (
      <span className="td-who">
        <i data-shade={owners.indexOf(id) % 4}>{readable(name)}</i>
        <strong>{name}</strong>
      </span>
    );
  };
  const ongoing = data.open.find((x) => x.r.owner === p.actor.id);
  const next = results.find((x) => x.r.owner === p.actor.id && x.r.status === "Đã duyệt" && !x.s.events.length);
  const hasFilters = !!(term || metric || person || city);
  function timeRow(row: Row) {
    const { s, r } = row;
    const active = p.actor.id === r.owner && r.status === "Đã duyệt";
    const arriving = active && !s.events.length && !ongoing;
    const leaving = active && state(s) === "Đang gặp";
    const label = titleOf(row),
      client = data.lookup.get(s.customer);
    const ownerName = data.name(r.owner);
    const action = arriving || leaving;
    const highlight = leaving || (arriving && next === row);
    return (
      <div key={stopKey(row)} className="td-time-row vt-stop" data-current={leaving}>
        <button className="td-grid td-entry" onClick={() => showPoint(row)}>
          <span className="td-desktop td-hour">{s.time}</span>
          <span className="td-primary">
            <b>
              <span className="td-mobile">{s.time} · </span>
              {s.site}
            </b>
            {s.extra ? (
              <small>Ngoài kế hoạch</small>
            ) : (
              client && normalize(client.name) !== normalize(s.site) && <small>{client.name}</small>
            )}
          </span>
          {leader && <span className="td-desktop">{who(r.owner)}</span>}
          <span className="td-desktop">{data.city(row) || "—"}</span>
          <span className="td-secondary">
            <span className="td-mobile">
              {[leader ? ownerName : "", data.city(row), r.title].filter(Boolean).join(" · ")}
            </span>
            <span className="td-desktop">{r.title}</span>
          </span>
          <span className="td-when">{clockOf(row)}</span>
          <span className="td-state" data-label={label}>
            {label}
          </span>
        </button>
        {action ? (
          <button
            className={"td-check" + (highlight ? " vt-main" : "")}
            onClick={() => open({ mode: leaving ? "out" : "in", r, s })}
          >
            {leaving ? "Check-out và báo cáo" : "Check-in"}
          </button>
        ) : (
          <ChevronRight className="td-arrow" size={16} />
        )}
      </div>
    );
  }
  const timeList = (
    <>
      <div className="td-grid td-head">
        <span>Giờ hẹn</span>
        <span>Điểm ghé</span>
        {leader && <span>Nhân viên</span>}
        <span>Khu vực</span>
        <span>Tuyến</span>
        <span>Đến – Rời</span>
        <span>Trạng thái</span>
      </div>
      {slice(results).map(timeRow)}
    </>
  );
  const teamList = (
    <>
      <div className="td-grid td-head">
        <span>Nhân viên</span>
        <span>Hợp lệ / Hẹn</span>
        <span>Điểm ghé theo giờ hẹn</span>
      </div>
      {slice(byStaff).map(([id, rows]) => {
        const all = data.byPerson.get(id)!;
        const scheduled = all.filter((x) => !x.s.extra);
        const valid = scheduled.filter((x) => state(x.s) === "Hoàn thành").length;
        return (
          <div key={id} className="td-grid td-staff">
            <button className="td-person" onClick={() => showTeam(id)}>
              {who(id)}
            </button>
            <span className="td-progress">
              <b>
                {valid}/{scheduled.length}
              </b>
              <progress aria-label="Tỷ lệ điểm hẹn hợp lệ" value={valid} max={scheduled.length || 1} />
            </span>
            <div className="td-slots">
              {rows.slice(0, 3).map((x) => (
                <button
                  key={stopKey(x)}
                  data-label={titleOf(x)}
                  onClick={() => showPoint(x)}
                  title={x.s.site + " · " + (data.city(x) || x.r.title)}
                >
                  <span>
                    <time>{x.s.time}</time> {x.s.site}
                  </span>
                  <small>
                    {titleOf(x)}
                    {x.s.extra ? " · Phát sinh" : ""}
                  </small>
                </button>
              ))}
            </div>
            <button
              className="td-more"
              aria-label={"Xem toàn tuyến của " + data.name(id)}
              onClick={() => showTeam(id)}
            >
              {rows.length > 3 ? "+" + (rows.length - 3) : null}
              <ChevronRight size={15} />
            </button>
          </div>
        );
      })}
    </>
  );
  const attention = (
    <>
      <div className="td-grid td-head">
        <span>Đối chiếu</span>
        <span>Phụ trách</span>
        <span>Lịch hẹn</span>
        <span>Nội dung</span>
      </div>
      {slice(filtered.alerts).map((item) => {
        const first = item.rows[0],
          group = item.kind === "area" || item.kind === "collision";
        return (
          <button
            className="td-grid td-entry td-alert"
            key={item.kind + stopKey(first)}
            onClick={() => (group ? showTeam(first.r.owner) : showPoint(first))}
          >
            <strong>{item.title}</strong>
            {who(first.r.owner)}
            <span>
              {group
                ? item.rows.length + " điểm trong ngày"
                : (first.s.day !== day ? dateText(first.s.day) + " · " : "") + first.s.time + " · " + first.s.site}
            </span>
            <span>{item.detail}</span>
            <ChevronRight size={15} />
          </button>
        );
      })}
    </>
  );
  return (
    <section className="td" aria-label="Tuyến hôm nay" data-view={mode} data-leader={leader}>
      <div className="td-tools">
        <div className="td-date">
          <CalendarDays size={16} />
          <b>{dateText(day)}</b>
          <span>{clock}</span>
          {p.demo && <small>GPS và ảnh mô phỏng</small>}
        </div>
        <div className="td-filters">
          <label className="td-search">
            <Search size={15} />
            <input
              type="search"
              aria-label="Tìm điểm ghé"
              placeholder={leader ? "Tìm điểm, khách, nhân viên…" : "Tìm điểm, khách…"}
              value={term}
              onChange={(e) => update({ term: e.target.value })}
            />
          </label>
          {leader && (
            <select value={person} aria-label="Nhân viên" onChange={(e) => update({ owner: e.target.value })}>
              <option value="">Tất cả nhân viên</option>
              {owners.map((id) => (
                <option key={id} value={id}>
                  {data.name(id)}
                </option>
              ))}
            </select>
          )}
          <select value={city} aria-label="Khu vực" onChange={(e) => update({ area: e.target.value })}>
            <option value="">Mọi khu vực</option>
            {cities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          {hasFilters && <button onClick={clear}>Bỏ lọc</button>}
          {p.refresh && (
            <button
              aria-label="Làm mới tuyến"
              title="Làm mới tuyến"
              disabled={busy}
              onClick={async () => {
                refreshing(true);
                try {
                  await p.refresh?.();
                } finally {
                  refreshing(false);
                }
              }}
            >
              <RefreshCw size={15} />
            </button>
          )}
        </div>
      </div>
      <div className="td-metrics">
        {metrics.map(([key, label, Icon]) => (
          <button
            key={key}
            aria-pressed={metric === key}
            onClick={() => update({ mode: "time", metric: key === metric ? "" : key })}
          >
            <Icon size={16} />
            {label}
            <b>{filteredRows.filter((x) => match(x, key)).length}</b>
          </button>
        ))}
      </div>
      {message && (
        <div role="status" className="vt-note">
          {message}
        </div>
      )}
      {ongoing && (ongoing.s.day !== day || !results.includes(ongoing)) && (
        <button className="td-resume" onClick={() => showPoint(ongoing)}>
          Đang gặp · {ongoing.s.site} · {dateText(ongoing.s.day)} · Mở để Check-out
        </button>
      )}
      <div className="td-table">
        <div className="td-table-nav">
          {leader ? (
            <nav aria-label="Cách xem tuyến hôm nay">
              {modes.map(([key, label, Icon]) => (
                <button key={key} aria-pressed={mode === key} onClick={() => update({ mode: key, metric: "" })}>
                  <Icon size={15} />
                  {label}
                  {key === "alerts" && <b>{filtered.alerts.length}</b>}
                </button>
              ))}
            </nav>
          ) : (
            <h3>Lịch của tôi</h3>
          )}
          <small aria-live="polite">
            {mode === "alerts"
              ? total + " việc"
              : results.length + " điểm" + (leader ? " · " + byStaff.length + " nhân viên" : "")}
          </small>
        </div>
        {!total ? (
          <div className="td-empty">
            <strong>
              {mode === "alerts" ? "Không có việc cần xử lý trong phạm vi này." : "Chưa có điểm hẹn phù hợp."}
            </strong>
            {hasFilters ? (
              <button onClick={clear}>Bỏ lọc</button>
            ) : (
              <button onClick={() => go("week", "")}>Xem kế hoạch tuần</button>
            )}
          </div>
        ) : mode === "staff" ? (
          teamList
        ) : mode === "time" ? (
          timeList
        ) : (
          attention
        )}
        {pages > 1 && (
          <div className="vt-actions td-pager">
            <button disabled={current === 1} onClick={() => changePage(current - 1)}>
              Trước
            </button>
            {current}/{pages}
            <button disabled={current === pages} onClick={() => changePage(current + 1)}>
              Sau
            </button>
          </div>
        )}
        <small className="td-legend">
          {mode === "staff"
            ? "Tỷ lệ hợp lệ tính trên toàn bộ điểm hẹn trong ngày của từng người. Bấm tên để xem cả tuyến."
            : mode === "alerts"
              ? "Cảnh báo để đối chiếu, không tự trừ KPI. Lịch nhiều tỉnh và trùng giờ xét toàn tuyến, kể cả khi lọc khu vực."
              : "Quá giờ hẹn nghĩa là chưa nhận được Check-in sau giờ hẹn. Chọn điểm ghé để xem chi tiết."}
        </small>
      </div>
      {selected && (
        <TodayPanel
          {...{ p, open, go, data, clock, selected, message }}
          select={(item) => {
            select(item);
            if (!item && p.focusStop) go("today", "");
          }}
        />
      )}
    </section>
  );
}

import { useState } from "react";
import {
  CalendarDays,
  Route,
  MapPinned,
  LocateFixed,
  Clock3,
  Wallet,
  ClipboardCheck,
  ChartNoAxesCombined,
  ChevronRight,
  MapPin,
  Plus,
  CheckCircle2,
  Users,
  ShieldAlert,
  Flag,
} from "lucide-react";
import { flags, state, issues, elapsed, totalCost, hasOpen, type Trip } from "./logic/routes";
import { dateText, timeText, percent, entries, measure, money, type Row } from "./logic/summary";
import { VisitDialog, EventLine, type Target } from "./VisitDialog";
import type { BoardProps } from "./types";
import { Tracking } from "./Tracking";
import { Today } from "./Today";
const tabs = [
  ["track", "Theo dõi tuyến", LocateFixed],
  ["today", "Tuyến hôm nay", Route],
  ["week", "Kế hoạch tuần", CalendarDays],
  ["map", "Bản đồ tuyến", MapPinned],
  ["history", "Lịch sử ghé thăm", Clock3],
  ["cost", "Công tác phí", Wallet],
  ["manage", "Quản lý tuyến", ClipboardCheck],
  ["report", "Báo cáo", ChartNoAxesCombined],
] as const;
const verbs: Record<string, string> = {
  plan: "Lưu kế hoạch",
  submit: "Trình duyệt",
  decide: "Phản hồi kế hoạch",
  in: "Check-in",
  out: "Check-out",
  extra: "Thêm điểm",
  expense: "Ghi chi phí",
  review: "Xác minh",
  finish: "Kết thúc",
  link: "Liên kết hồ sơ",
};
function MapView({ rows, open }: { rows: Row[]; open: (row: Row) => void }) {
  return (
    <section className="vt-box vt-stack">
      <h3>Bản đồ tuyến · Sơ đồ theo thứ tự hẹn</h3>
      <small>
        Chọn điểm để đối chiếu thời gian, ảnh và khoảng cách. Đường nối chỉ thể hiện thứ tự ghé, không phải hành
        trình GPS.
      </small>
      {[...new Set(rows.map((x) => x.r))].map((route) => (
        <div className="vt-stack" key={route.id}>
          <b>
            {route.title} · {route.owner}
          </b>
          <div className="vt-map">
            {rows
              .filter((x) => x.r === route)
              .map(({ r, s }, i) => (
                <button type="button" key={r.id + s.id} onClick={() => open({ r, s })}>
                  <b data-state={state(s)}>{i + 1}</b>
                  <span>
                    {s.site}
                    <small>
                      {dateText(s.day)} · {s.time} · {state(s)}
                    </small>
                    {s.events.map((e) => (
                      <small key={e.id}>
                        {e.kind === "in" ? "Đến" : "Rời"} {timeText(e.at)}{" "}
                        {e.distance === null ? "" : "· " + Math.round(e.distance) + " m"}
                      </small>
                    ))}
                  </span>
                </button>
              ))}
          </div>
        </div>
      ))}
    </section>
  );
}
function Reports({ rows, p, routes }: { rows: Row[]; p: BoardProps; routes: Trip[] }) {
  const a = measure(rows, p.links, routes);
  const stats = [
    ["Hoàn thành kế hoạch", percent(a.validPlan, a.plan)],
    ["Khách đã gặp", a.clients],
    ["Phút / lượt hợp lệ", a.minutes],
    ["Lượt ghé có đơn", percent(a.sold, a.done)],
    ["Cơ hội", a.deals],
    ["Báo giá", a.quotes],
    ["Đơn liên quan", a.orders],
    ["Doanh số đã ghi", money(a.revenue)],
    ["Tổng chi phí tuyến", money(a.cost)],
    ["Chi phí / lượt", a.done ? money(a.average) : "—"],
  ];
  return (
    <div className="vt-stack">
      <section className="vt-box vt-stack">
        <h3>Hiệu quả tuyến</h3>
        <div className="vt-stats">
          {stats.map(([k, n]) => (
            <div key={k}>
              <small>{k}</small>
              <strong>{n}</strong>
            </div>
          ))}
        </div>
        <small>
          Tính trên lượt hợp lệ, mỗi đơn chỉ tính một lần. Chi phí tính cho cả tuyến trong tuần đã chọn, chưa phải
          quyết toán.
        </small>
      </section>
      {(["Nhân viên", "Khu vực"] as const).map((type) => {
        const by = ({ s, r }: Row) =>
          type === "Nhân viên" ? r.owner : p.clients.find((x) => x.id === s.customer)?.city || "Chưa xác định";
        return (
          <section className="vt-stack vt-box" key={type}>
            <h3>{type}</h3>
            {[...new Set(rows.map(by))].map((k) => {
              const items = rows.filter((x) => by(x) === k),
                m = measure(items, p.links, []);
              return (
                <div className="vt-row" key={k}>
                  <b>{k}</b>
                  <small>
                    {m.done} hợp lệ · {m.pending} cần xác minh · {m.orders} đơn · {money(m.revenue)}
                  </small>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
export function Board(p: BoardProps) {
  const [page, tab] = useState(
      tabs.some(([k]) => k === p.defaultPage && (k !== "manage" || p.actor.leader)) ? p.defaultPage! : "today",
    ),
    [selected, select] = useState(p.initial || ""),
    [target, show] = useState<Target | undefined>(
      p.legacy || p.defaultPage === "new" ? { mode: "plan" } : undefined,
    );
  const [owner, setOwner] = useState(""),
    [city, setCity] = useState(""),
    [week, setWeek] = useState(""),
    [filter, choose] = useState(""),
    [msg, say] = useState(""),
    [pending, wait] = useState(false);
  const me = p.actor,
    own = (r: Trip) => me.id === r.owner;
  const clients = new Map(p.clients.map((x) => [x.id, x]));
  const open = ({ mode, r, s, proof }: Target) => {
    say("");
    show({ mode, r, s, proof });
  };
  const routes = p.routes.filter(
    (r) =>
      (!owner || r.owner === owner) &&
      (!week || r.week === week) &&
      (!city || r.stops.some((x) => clients.get(x.customer)?.city === city)),
  );
  const picked = routes.find((r) => r.id === selected);
  const current = picked ? [picked] : routes;
  const rows = entries(current).filter(({ s }) => !city || clients.get(s.customer)?.city === city);
  const summary = measure(rows, p.links, current);
  const visible = rows
    .filter(
      ({ s }) =>
        (page !== "history" || filter === "plan" || s.events.length > 0) &&
        (!filter || (filter === "plan" ? !s.extra : state(s) === filter)),
    )
    .sort((a, b) => Number(own(b.r)) - Number(own(a.r)));
  const navigate = (name: string, id = "") => {
    select(id);
    tab(name);
    choose("");
    p.onNavigate?.(id, name);
  };
  const saved = (r: Trip, mode: Target["mode"]) => {
    show(undefined);
    setOwner("");
    setCity("");
    setWeek("");
    say(
      mode === "plan"
        ? "Đã lưu nháp. Trình quản lý duyệt trước khi đi."
        : mode === "in"
          ? "Đã Check-in. Khi rời điểm, chọn Check-out và báo cáo."
          : mode === "out"
            ? "Đã ghi lượt ghé. Xem trạng thái xác minh bên dưới."
            : "Đã ghi nhận thay đổi.",
    );
    if (page === "today" && ["in", "out", "link", "expense", "review"].includes(mode)) return;
    navigate(
      mode === "expense" ? "cost" : mode === "out" || mode === "link" || mode === "review" ? "history" : "week",
      r.id,
    );
  };
  async function submit(r: Trip) {
    if (pending) return;
    wait(true);
    try {
      await p.send({ route: r.id, version: r.version, key: crypto.randomUUID(), op: { action: "submit" } });
      say("Đã gửi quản lý duyệt tuyến.");
    } catch (e) {
      say(e instanceof Error ? e.message : "Chưa gửi được.");
    } finally {
      wait(false);
    }
  }
  function card({ s, r }: Row) {
    const label = state(s),
      client = clients.get(s.customer),
      href = p.clientHref?.(s.customer),
      active = own(r) && r.status === "Đã duyệt";
    const links = s.links.map((id) => p.links.find((l) => l.id === id)).filter((l) => !!l);
    return (
      <article key={r.id + s.id} className="vt-box vt-stop vt-stack">
        <div className="vt-row">
          <div className="vt-name">
            <span className="vt-pin">
              <MapPin size={19} />
            </span>
            <div>
              <small>
                {s.time} · {dateText(s.day)} {s.extra ? " · Ngoài kế hoạch" : ""}
              </small>
              <h3>{s.site}</h3>
            </div>
          </div>
          <span className="vt-status" data-state={label}>
            {label}
          </span>
        </div>
        <div className="vt-actions">
          {href ? (
            <a href={href}>
              {client?.name ?? "Khách hàng"} <ChevronRight size={14} />
            </a>
          ) : (
            client?.name
          )}
          <small>
            {client?.city} · {r.owner}
          </small>
          <button className="vt-txt" type="button" onClick={() => navigate("week", r.id)}>
            {r.title}
          </button>
        </div>
        {s.events.map((e) => (
          <EventLine key={e.id} event={e} open={() => open({ mode: "proof", r, s, proof: e })} />
        ))}
        {!!issues(s).length && (
          <div className="vt-note">
            {issues(s)
              .map((k) => flags[k])
              .join(" · ")}
          </div>
        )}
        {s.report && (
          <details open={page === "history" || label === "Chờ xác minh"}>
            <summary>
              {Math.round(elapsed(s))} phút · {s.report.result}
            </summary>
            <p>
              {[
                s.report.person && "Gặp " + s.report.person,
                s.report.stock && "Tồn " + s.report.stock,
                s.report.needs,
                s.report.brand,
                s.report.feedback,
                s.report.next && "Hẹn lại " + dateText(s.report.next),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </details>
        )}
        {s.review && (
          <small>
            {s.review.by} · {s.review.reason}
          </small>
        )}
        {active && label === "Chưa ghé" && (
          <button className="vt-main" type="button" onClick={() => open({ mode: "in", r, s })}>
            <MapPin size={16} /> Check-in
          </button>
        )}
        {active && label === "Đang gặp" && (
          <button type="button" className="vt-main" onClick={() => open({ mode: "out", r, s })}>
            Check-out và báo cáo
          </button>
        )}
        {label === "Chờ xác minh" && me.leader && !own(r) && (
          <button type="button" className="vt-main" onClick={() => open({ mode: "review", r, s })}>
            Xác minh lượt ghé
          </button>
        )}
        {s.report && (
          <div className="vt-actions">
            {links.map((l) =>
              l.href ? (
                <a href={l.href} key={l.id}>
                  {l.id}
                </a>
              ) : (
                <span key={l.id}>{l.id}</span>
              ),
            )}
            {own(r) && (
              <>
                <button type="button" onClick={() => open({ mode: "link", r, s })}>
                  Gắn hồ sơ
                </button>
                {(["deal", "quote", "order", "again"] as const).map((k, i) => {
                  const href = p.create?.(k, s);
                  return href ? (
                    <a href={href} key={k}>
                      {["Tạo cơ hội", "Lập báo giá", "Sinh đơn hàng", "Hẹn gặp lại"][i]}
                    </a>
                  ) : null;
                })}
              </>
            )}
          </div>
        )}
      </article>
    );
  }
  function routeCard(r: Trip) {
    const confirmed = r.status === "Đã duyệt";
    const waiting = r.stops.filter((s) => state(s) === "Chờ xác minh");
    const complete = r.stops.filter((s) => state(s) === "Hoàn thành").length;
    return (
      <section key={r.id} className="vt-stack vt-box">
        <div className="vt-row">
          <div>
            <small>
              Tuần {dateText(r.week)} · {r.owner}
            </small>
            <h3>{r.title}</h3>
          </div>
          <span className="vt-status">{r.status}</span>
        </div>
        <div className="vt-row">
          <progress max={r.stops.length} value={complete} />
          <small>
            {complete}/{r.stops.length} điểm hoàn thành
          </small>
        </div>
        {r.summary && <p>{r.summary}</p>}
        {r.status === "Trả lại" && <p className="vt-note">{r.history.at(-1)?.reason}</p>}
        <div className="vt-actions">
          {!picked && (
            <button type="button" onClick={() => navigate("week", r.id)}>
              Xem tuyến
            </button>
          )}
          {own(r) && ["Nháp", "Trả lại"].includes(r.status) && (
            <>
              <button onClick={() => open({ mode: "plan", r })}>Sửa kế hoạch</button>
              <button className="vt-main" disabled={pending} onClick={() => submit(r)}>
                Trình duyệt
              </button>
            </>
          )}
          {me.leader && !own(r) && r.status === "Chờ duyệt" && (
            <button className="vt-main" onClick={() => open({ mode: "decide", r })}>
              Duyệt tuyến
            </button>
          )}
          {own(r) && confirmed && (
            <>
              <button onClick={() => open({ mode: "extra", r })}>Thêm điểm phát sinh</button>
              <button onClick={() => navigate("cost", r.id)}>Công tác phí</button>
              <button
                onClick={() => open({ mode: "finish", r })}
                disabled={hasOpen(r) || !!waiting.length || !r.stops.some((x) => x.report)}
              >
                Kết thúc tuyến
              </button>
            </>
          )}
          {!!waiting.length && (
            <button
              onClick={() => {
                navigate("history", r.id);
                choose("Chờ xác minh");
              }}
            >
              {waiting.length} cần xác minh
            </button>
          )}
        </div>
        <details>
          <summary>Lịch sử tuyến</summary>
          {r.history.map((v, i) => (
            <p key={i}>
              {timeText(v.at)} · {verbs[v.action]} · {v.actor} {v.reason && " · " + v.reason}
            </p>
          ))}
        </details>
      </section>
    );
  }
  const counts = [
    ["Điểm kế hoạch", summary.plan, "plan", Flag],
    ["Hoàn thành", summary.done, "Hoàn thành", CheckCircle2],
    ["Đang gặp", summary.active, "Đang gặp", Users],
    ["Cần kiểm tra", summary.pending, "Chờ xác minh", ShieldAlert],
  ] as const;
  const zones = [...new Set(p.clients.map((c) => c.city).filter(Boolean))].sort();
  const byOwner = [...new Set(p.routes.map((r) => r.owner))];
  const secondary = tabs.filter(([key]) => ["cost", "map", "history"].includes(key));
  const available = tabs.filter(([key]) => key !== "manage" || me.leader);
  function choosePage(key: string) {
    if (key === "tasks" && p.activitiesHref) {
      location.assign(p.activitiesHref);
      return;
    }
    navigate(key);
    setWeek("");
    say("");
  }
  const pendingCount = p.routes.filter((r) => r.owner !== me.id && r.status === "Chờ duyệt").length;
  return (
    <div className="vt vt-stack vt-board">
      <nav aria-label="Đi tuyến" className="vt-tabs">
        {available
          .filter(([k]) => !secondary.some(([key]) => key === k))
          .map(([k, label, Icon]) => (
            <button key={k} aria-current={page === k ? "page" : undefined} onClick={() => choosePage(k)}>
              <Icon size={16} />
              {label}
              {k === "manage" && pendingCount > 0 && <b>{pendingCount}</b>}
            </button>
          ))}
        <select
          aria-label="Chức năng đi tuyến khác"
          value={secondary.some(([key]) => key === page) ? page : ""}
          onChange={(e) => choosePage(e.target.value)}
        >
          <option value="" disabled>
            Khác
          </option>
          {secondary.map(([key, label]) => (
            <option value={key} key={key}>
              {label}
            </option>
          ))}
          {p.activitiesHref && <option value="tasks">Lịch hẹn, cuộc gọi và nhiệm vụ</option>}
        </select>
        <select
          className="vt-mobile-pages"
          aria-label="Chọn mục đi tuyến"
          value={page}
          onChange={(e) => choosePage(e.target.value)}
        >
          {available.map(([key, label]) => (
            <option value={key} key={key}>
              {label}
              {key === "manage" && pendingCount ? " (" + pendingCount + ")" : ""}
            </option>
          ))}
          {p.activitiesHref && <option value="tasks">Lịch hẹn, cuộc gọi và nhiệm vụ</option>}
        </select>
        <button className="vt-main" onClick={() => open({ mode: "plan" })}>
          <Plus size={16} /> Lập tuyến
        </button>
      </nav>
      {page !== "track" && page !== "today" && (
        <small>
          {dateText(p.today)} · {p.demo ? "Mô phỏng GPS và ảnh" : "Ghi vị trí khi đến và rời điểm"}
        </small>
      )}
      {page === "today" ? (
        <Today
          p={p}
          open={open}
          message={msg}
          go={(name, id) => {
            setCity("");
            setOwner("");
            setWeek("");
            navigate(name, id);
          }}
        />
      ) : page === "track" ? (
        <Tracking
          p={p}
          open={open}
          go={(id) => {
            setCity("");
            setOwner("");
            setWeek("");
            navigate("week", id);
          }}
        />
      ) : (
        <>
          <div className="vt-actions">
            {me.leader && (
              <select
                aria-label="Nhân viên"
                value={owner}
                onChange={(e) => {
                  setOwner(e.target.value);
                  select("");
                }}
              >
                <option value="">Tất cả nhân viên</option>
                {byOwner.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            )}
            <select
              aria-label="Tuần"
              value={week}
              onChange={(e) => {
                setWeek(e.target.value);
                select("");
              }}
            >
              <option value="">Tất cả tuần</option>
              {[...new Set(p.routes.map((x) => x.week))]
                .sort()
                .reverse()
                .map((x) => (
                  <option key={x} value={x}>
                    Tuần {dateText(x)}
                  </option>
                ))}
            </select>
            <select
              aria-label="Khu vực"
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                select("");
              }}
            >
              <option value="">Tất cả khu vực</option>
              {zones.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            {picked && <button onClick={() => navigate(page)}>{picked.title} ×</button>}
          </div>
          <div className="vt-counts">
            {counts.map(([k, n, v, Icon]) => (
              <button
                key={k}
                className="panel"
                aria-pressed={filter === v}
                onClick={() => {
                  if (!["history", "map"].includes(page)) navigate("history", selected);
                  choose(filter === v ? "" : v);
                }}
              >
                <span>
                  <Icon size={16} />
                  {k}
                </span>
                <b>{n}</b>
              </button>
            ))}
          </div>
          {msg && (
            <div role="status" className="vt-note">
              {msg}
            </div>
          )}
          {page === "week" && current.map(routeCard)}
          {page === "manage" && (
            <>
              <div className="vt-box vt-stack">
                <h3>Đối chiếu tuyến</h3>
                <small>
                  Phạm vi {p.config.radius ?? "chưa đặt"} m · Sai số GPS {p.config.accuracy ?? "chưa đặt"} m · Tối
                  thiểu {p.config.minimum ?? "chưa đặt"} phút {p.demo ? "· Thông số mẫu" : ""}
                </small>
              </div>
              {current
                .filter(
                  (r) =>
                    r.status === "Chờ duyệt" ||
                    r.stops.some((x) => (issues(x).length && !x.review) || x.events.length === 1),
                )
                .map(routeCard)}
              {!rows.some(
                ({ r, s }) => r.status === "Chờ duyệt" || (issues(s).length && !s.review) || s.events.length === 1,
              ) && <p>Không có tuyến chờ duyệt hoặc cần kiểm tra.</p>}
            </>
          )}
          {page === "cost" &&
            current.map((r) => (
              <section key={r.id} className="vt-box vt-stack">
                <div className="vt-row">
                  <h3>{r.title}</h3>
                  <b>{money(totalCost(r))}</b>
                </div>
                {r.costs.map((c) => (
                  <div key={c.id} className="vt-row">
                    <span>
                      {c.category} · {money(c.amount)}
                      <small>{c.note}</small>
                    </span>
                    {c.receipt ? (
                      <button onClick={() => open({ mode: "proof", r, proof: c })}>Chứng từ</button>
                    ) : (
                      <small>Thiếu chứng từ</small>
                    )}
                  </div>
                ))}
                {own(r) && r.status === "Đã duyệt" && (
                  <button onClick={() => open({ mode: "expense", r })}>Thêm chi phí</button>
                )}
                <small>
                  {r.status === "Đã kết thúc"
                    ? "Đã chốt báo cáo tuyến · Chờ đối chiếu riêng"
                    : "Chi phí dự kiến quyết toán khi kết thúc tuyến"}
                </small>
              </section>
            ))}
          {page === "map" && <MapView rows={visible} open={({ r }) => navigate("week", r.id)} />}
          {page === "report" && <Reports p={p} rows={rows} routes={current} />}
          {(["history", "map"].includes(page) || (page === "week" && picked)) && (
            <div className="vt-cards">{visible.map(card)}</div>
          )}
          {(!current.length || (!visible.length && ["history", "map"].includes(page))) && (
            <section className="vt-box vt-stack">
              <h3>Chưa có điểm phù hợp</h3>
              <span>Chọn tuần khác, bỏ lọc hoặc lập kế hoạch mới.</span>
              <button
                onClick={() => {
                  setCity("");
                  setOwner("");
                  setWeek("");
                  navigate("week");
                }}
              >
                Tất cả kế hoạch
              </button>
            </section>
          )}
        </>
      )}
      {target && <VisitDialog p={p} t={target} close={() => show(undefined)} saved={saved} />}
    </div>
  );
}

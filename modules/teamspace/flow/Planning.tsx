import { useEffect, useState } from "react";
import {
  Plus,
  ArrowRight,
  CheckCircle2,
  CalendarDays,
  List,
  Columns3,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from "lucide-react";
import { Drawer } from "../Forms";
import { dateVN, units, steps, schema as bookSchema } from "../logic/model";
import { useDesk, Empty, Find } from "./shared";
import {
  changePlan,
  seeJob,
  canSee,
  reviewer,
  approvers,
  type Plan,
  type PlanAction,
} from "./logic/plan";
import { Kanban, orderCard, simple, type Card } from "./Kanban";
import {
  RequestPanel,
  Requests,
  JobPanel,
  type ActionProps,
} from "./RequestPanel";
import { quoteCTA } from "./WorkMenu";
import { ProjectDesk } from "./ProjectDesk";

import {load,store,storePlan} from "./logic/plan-store";
export function Planning({ portable }: { portable: boolean }) {
  const { v, today, b, s, nav } = useDesk();
  const [state, set] = useState<Plan | null>(null),
    [error, warn] = useState(""),
    [note, say] = useState(""),
    [dirty, mark] = useState(false);
  const { role, view, tab } = v;
  const requests = tab === "requests",
    jobView = tab === "work" && (view === "new" || view.startsWith("CV-"));
  const panel = !!view && (requests || jobView);
  useEffect(() => {
    function read() {
      try {
        set(load(today));
        warn("");
      } catch {
        warn("Không đọc được việc và đề xuất. Dữ liệu cũ được giữ nguyên.");
      }
    }
    function changed(e: StorageEvent) {
      if (e.key !== store) return;
      if (view) warn("Dữ liệu đã đổi ở trang khác. Đóng và mở lại.");
      else read();
    }
    read();
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [today, view]);
  if (!state) return <p role="status">{error || "Đang mở công việc…"}</p>;
  const jobs = state.jobs.filter((t) => seeJob(t, role));
  const list = state.requests.filter((r) => canSee(r, role));
  const close = () => {
    mark(false);
    warn("");
    nav({ view: "", ...(v.unit === "dispatch" ? {unit:""} : {}) });
  };
  async function run(a: PlanAction) {
    if (!state) return;
    function commit() {
      if (!state) return;
      if (a.kind === "reassign" || (a.kind === "job" && a.slot)) {
        const raw = localStorage.getItem("vk.teamspace.preview.1");
        if ((raw ? bookSchema.parse(JSON.parse(raw)).rev : 0) !== b.rev)
          throw Error("Danh sách nhân sự đã thay đổi. Tải lại trước khi điều phối.");
      }
      const n = changePlan(load(today), a, role, today, state.rev, b, s);
      storePlan(n);
      set(n);
      close();
      if (a.kind === "request" || a.kind === "job")
        nav({
          view: "",
          metric: "",
          q: "",
          unit: a.kind === "request" ? (a.draft ? "draft" : "sent") : "",
        });
      const done =
        a.kind === "approve" &&
        n.requests.find((r) => r.id === a.id)?.status === "done";
      say(
        done
          ? "Đã duyệt đủ các cấp. Đã giao " +
              n.jobs[0].id +
              " cho người đề xuất."
          : a.kind === "job"
            ? "Đã tạo việc " + n.jobs[0].id
            : a.kind === "request"
              ? a.draft
                ? "Đã lưu bản nháp."
                : "Đã gửi trưởng bộ phận."
              : a.kind === "step"
                ? a.id + " · " + simple[a.stage]
                : a.kind === "approve"
                  ? "Đã duyệt · Chờ " +
                    approvers[reviewer(n.requests.find((r) => r.id === a.id)!)!]
                  : "Đã cập nhật " + a.id + ".",
      );
    }
    try {
      if (navigator.locks) await navigator.locks.request(store, commit);
      else commit();
    } catch (e) {
      warn(
        e instanceof Error && !(e instanceof TypeError) && e.name === "Error"
          ? e.message
          : "Kiểm tra tên, số tiền và ngày. Chưa lưu thay đổi.",
      );
    }
  }
  const props: ActionProps = { run, jobs, list, dirty: () => mark(true) };
  const waiting = list.filter((r) => reviewer(r) === role).length;
  if (tab === "desk" || tab === "projects") {
    const linked =
      tab === "projects"
        ? [...jobs, ...list].filter(
            (t) => t.source === (v.unit || s.orders[0]?.id),
          )
        : [];
    const mine = jobs.filter((t) =>
      t.stage === 2 ? role === "manager" : t.stage < 2 && t.owner === role,
    );
    return (
      <div className="wf">
        {tab === "desk" && (
          <div className="w3-shortcuts">
            <button
              onClick={() =>
                nav({ tab: "work", unit: "mine", metric: "", q: "" })
              }
            >
              <Columns3 size={17} />
              Việc dự án đến lượt tôi · {mine.length}
            </button>
            <button
              onClick={() =>
                nav({ tab: "requests", unit: "pending", metric: "", q: "" })
              }
            >
              <CheckCircle2 size={17} />
              Đề xuất cần duyệt · {waiting}
            </button>
            <button
              onClick={() =>
                nav({ tab: "work", unit: "calendar", metric: "", q: "" })
              }
            >
              <CalendarDays size={17} />
              Lịch công việc
            </button>
          </div>
        )}
        <ProjectDesk portable={portable} />
        {linked.length > 0 && (
          <section className="wf-card">
            <h3>Liên kết cùng đơn hàng</h3>
            {linked.map((t) => (
              <button
                key={t.id}
                className="wf-line"
                onClick={() =>
                  nav({
                    tab: "category" in t ? "requests" : "work",
                    view: t.id,
                    unit: "",
                    metric: "",
                    q: "",
                  })
                }
              >
                {t.id} · {t.title}
                <ArrowRight size={16} />
              </button>
            ))}
          </section>
        )}
      </div>
    );
  }
  return (
    <div className="wf w3-plan">
      {note && (
        <div className="w3-msg" role="status">
          {note}
          <button onClick={() => say("")}>Đóng</button>
        </div>
      )}
      {error && !panel && (
        <p className="ts-error" role="alert">
          {error}
        </p>
      )}
      {requests ? (
        <Requests {...props} />
      ) : (
        <Work key={tab + ":" + state.jobs.length} {...props} />
      )}
      {panel && (
        <Drawer
          key={view}
          title={
            requests
              ? view === "new"
                ? "Tạo đề xuất"
                : "Phiếu đề xuất"
              : view === "new"
                ? v.unit === "dispatch" && role === "manager" ? "Điều phối nhân lực" : "Thêm công việc"
                : "Chi tiết công việc"
          }
          close={close}
          error={error}
          dirty={dirty}
        >
          <div
            className="wf w3-form"
            onChange={() => {
              mark(true);
              warn("");
            }}
          >
            {requests ? <RequestPanel {...props} /> : <JobPanel {...props} />}
          </div>
        </Drawer>
      )}
    </div>
  );
}
function Work({ jobs, list, run }: ActionProps) {
  const { s, b, v, admin, manager, nav, who, today, hit } = useDesk();
  const [project, choose] = useState(""),
    [org, pick] = useState(""),
    [owner, person] = useState("");
  const { role, unit } = v;
  const quotes = v.tab === "board",
    agenda = unit === "calendar";
  const go = (tab: string, view = "", extra = "") =>
    nav({ tab, view, unit: extra, q: "", metric: "" });
  const tasks = b.tasks.filter(
    (t) => admin || t.tech === role || t.sales === role,
  );
  const cards: (Card & {
    mine?: boolean;
    holder?: string;
    project?: string;
    given?: boolean;
    watch?: boolean;
  })[] = [];
  if (!quotes) {
    for (const j of jobs) {
      const mine = j.stage === 2 ? manager : j.owner === role;
      const done = j.stage === 3,
        allowed = (mine || (manager && j.stage < 2)) && !done;
      const open = () => nav({ view: j.id });
      const next = () => run({ kind: "step", id: j.id, stage: j.stage + 1 });
      cards.push({
        id: j.id,
        title: j.title,
        sub: (j.slot ? j.slot.start + "–" + j.slot.end + " · " : "") + who(j.owner) + " · " + j.project,
        due: j.due,
        lane: j.stage,
        done,
        reason:
          j.stage === 2
            ? "Chờ trưởng bộ phận"
            : j.repeat !== "none"
              ? j.repeat === "week"
                ? "Lặp hằng tuần"
                : "Lặp hằng tháng"
              : j.source,
        to: allowed ? j.stage + 1 : undefined,
        action: allowed
          ? ["Bắt đầu", "Trình duyệt", "Xem và duyệt"][j.stage]
          : "Xem chi tiết",
        run: allowed ? (j.stage === 2 ? open : next) : undefined,
        open,
        mine: mine && !done,
        holder: j.owner,
        project: j.project,
        given: j.createdBy === role,
        watch: j.watcher === role,
      });
    }
    for (const o of s.orders.filter((x) => admin || x.sale === role)) {
      const c = orderCard(
        o,
        manager || (o.sale === role && ["intake", "request"].includes(o.stage)),
        (quick) => nav({ view: o.id, quick: quick ? "yes" : "" }),
        true,
      );
      cards.push({
        ...c,
        holder: o.sale,
        mine:
          (manager && o.stage === "review") ||
          ((o.stage === "intake" || o.stage === "request") && o.sale === role),
        project: "Đặt hàng",
      });
    }
    for (const r of list.filter(
      (x) => x.status === "sent" || x.status === "returned",
    )) {
      const needed = reviewer(r),
        mine = needed === role || (!needed && role === r.createdBy);
      const open = () => go("requests", r.id);
      cards.push({
        id: r.id,
        title: r.title,
        lane: needed ? 2 : 0,
        sub: needed ? "Chờ " + approvers[needed] : "Cần bổ sung",
        due: "",
        reason: r.category,
        action: mine ? (needed ? "Xem và duyệt" : "Bổ sung") : "Xem phiếu",
        open,
        run: mine ? open : undefined,
        holder: r.createdBy,
        mine,
        project: "Đề xuất",
      });
    }
  }
  for (const t of tasks) {
    const done =
        t.cancel === 3 || (!t.cancel && t.stage === 3 && t.extra !== 1),
      approval = !done && (!!t.cancel || t.extra === 1);
    const holder = approval
      ? t.cancel === 2
        ? "director"
        : "manager"
      : t.stage === 0
        ? t.tech
        : t.sales;
    const mine = holder === role && !done,
      can = (mine || manager) && !approval && !done;
    const lane = quotes
      ? t.stage
      : done
        ? 3
        : approval
          ? 2
          : t.stage === 0
            ? 0
            : 1;
    const open = () => nav({ view: t.id });
    const dest = quotes
      ? t.stage + 1
      : t.stage === 0
        ? 1
        : t.stage === 1
          ? 1
          : 3;
    cards.push({
      id: t.id,
      title: t.name,
      lane,
      due: t.due,
      holder,
      project: "Báo giá",
      done,
      mine,
      sub:
        who(holder) +
        " · " +
        (t.cancel === 3 ? "Đã hủy" : approval ? "Chờ duyệt" : steps[t.stage]),
      reason: approval
        ? t.reason
        : t.points + " điểm" + (t.area ? " · " + t.area + " m²" : ""),
      action: can
        ? quoteCTA[t.stage]
        : approval && mine
          ? "Xem và duyệt"
          : "Xem chi tiết",
      to: can && dest !== lane ? dest : undefined,
      open,
      run: can ? () => nav({ view: t.id, quick: "yes" }) : undefined,
    });
  }
  const byMode = cards.filter((c) =>
    unit === "mine"
      ? c.mine
      : unit === "given"
        ? c.given
        : unit === "watch"
          ? c.watch
          : unit === "jobs"
            ? c.id.startsWith("CV-")
            : true,
  );
  const all = byMode.filter(
    (c) =>
      (!agenda || !!c.due) &&
      (!project || c.project === project) &&
      (!owner || owner === c.holder) &&
      (!org || b.staff.some((p) => p.id === c.holder && p.org === org)) &&
      hit([c.id, c.title, c.sub, c.reason].join(" ")),
  );
  const sets = [
    all,
    all.filter((c) => !c.done && !!c.due && c.due === today),
    all.filter((c) => !c.done && !!c.due && c.due < today),
    all.filter((c) => c.done),
  ];
  const shown = sets[Number(v.metric)];
  const clear = () => {
    choose("");
    pick("");
    person("");
    nav({ unit: agenda ? "calendar" : "", metric: "", q: "" });
  };
  const [filters, toggleFilters] = useState(false);
  const active = !!(
    project ||
    org ||
    owner ||
    v.q ||
    v.metric ||
    (!agenda && unit)
  );
  const canCreate =
    manager || b.staff.some((p) => p.id === role && p.phase === 2);
  return (
    <>
      <div className="w3-title">
        <div>
          <h1>
            {quotes ? "Bảng báo giá" : agenda ? "Lịch công việc" : "Công việc"}
          </h1>
          <p>
            {quotes
              ? "Từ khảo sát đến gửi báo giá"
              : agenda
                ? "Theo hạn hoàn thành · Chọn ngày để xem việc"
                : "Việc dự án, báo giá, đơn hàng và đề xuất"}
          </p>
        </div>
        <div className="w3-right">
          {quotes ? (
            <button className="ts-btn" onClick={() => go("orders")}>
              Bảng đặt hàng <ArrowRight size={15} />
            </button>
          ) : (
            <button
              className="ts-btn"
              onClick={() => nav({ unit: agenda ? "" : "calendar" })}
            >
              {agenda ? <Columns3 size={17} /> : <CalendarDays size={17} />}
              {agenda ? "Về bảng" : "Lịch"}
            </button>
          )}
          {manager && !quotes && <button className="ts-btn" onClick={()=>go("work","new","dispatch")}>Điều phối nhân lực</button>}
          {(quotes ? manager : canCreate) && (
            <button
              className="ts-btn ts-main"
              onClick={() => go(quotes ? "list" : "work", "new")}
            >
              <Plus size={16} />
              {quotes ? "Thêm nhiệm vụ" : "Thêm việc"}
            </button>
          )}
        </div>
      </div>
      <div className="w3-tools" data-filters={filters}>
        <Find
          text={
            quotes ? "Tìm báo giá, người nhận" : "Tìm tên việc, mã, người nhận"
          }
        />
        <button
          className="ts-btn w3-filter"
          aria-expanded={filters}
          onClick={() => toggleFilters(!filters)}
        >
          {filters ? "Thu gọn" : "Bộ lọc"}
          {project || org || owner || (!agenda && unit) ? " •" : ""}
        </button>
        {!quotes && !agenda && (
          <select
            className="ts-select"
            aria-label="Phạm vi công việc"
            value={unit}
            onChange={(e) => nav({ unit: e.target.value, metric: "" })}
          >
            <option value="">Tất cả công việc</option>
            <option value="mine">Đến lượt tôi</option>
            <option value="jobs">Việc dự án</option>
            <option value="given">Tôi giao</option>
            <option value="watch">Tôi theo dõi</option>
          </select>
        )}
        {!quotes && (
          <select
            className="ts-select"
            aria-label="Lọc dự án"
            value={project}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Mọi dự án</option>
            {Array.from(new Set(cards.map((c) => c.project))).map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        )}
        <select
          className="ts-select"
          aria-label="Lọc bộ phận"
          value={org}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">Mọi bộ phận</option>
          {Object.entries(units).map(([k, n]) => (
            <option value={k} key={k}>
              {n}
            </option>
          ))}
        </select>
        <select
          className="ts-select"
          aria-label="Lọc người phụ trách"
          value={owner}
          onChange={(e) => person(e.target.value)}
        >
          <option value="">Mọi người</option>
          {Array.from(new Set(cards.map((c) => c.holder))).map(
            (id) =>
              id && (
                <option key={id} value={id}>
                  {who(id)}
                </option>
              ),
          )}
        </select>
        {active && (
          <button className="wf-link" onClick={clear}>
            Bỏ lọc
          </button>
        )}
      </div>
      <div className="w3-status">
        {["Tất cả", "Hôm nay", "Quá hạn", "Đã xong"].map((t, i) => (
          <button
            key={t}
            aria-pressed={Number(v.metric) === i}
            onClick={() => nav({ metric: i ? String(i) : "" })}
          >
            {i === 2 && <AlertCircle size={15} />}
            {t}
            <b>{sets[i].length}</b>
          </button>
        ))}
      </div>
      {!shown.length ? (
        <Empty>
          Chưa có việc phù hợp.{" "}
          {active ? (
            <button className="wf-link" onClick={clear}>
              Xem tất cả
            </button>
          ) : (
            "Bắt đầu bằng cách thêm việc."
          )}
        </Empty>
      ) : agenda ? (
        <Calendar cards={shown} />
      ) : (
        <Kanban cards={shown} labels={quotes ? steps : simple} board={v.tab} />
      )}
    </>
  );
}
function Calendar({ cards }: { cards: Card[] }) {
  const { today } = useDesk();
  const [day, choose] = useState(today),
    [all, set] = useState(true);
  const month = day.slice(0, 7),
    start = new Date(month + "-01"),
    pad = (start.getUTCDay() + 6) % 7;
  const days = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const jump = (i: number) => {
    start.setUTCMonth(start.getUTCMonth() + i);
    choose(start.toISOString().slice(0, 10));
    set(true);
  };
  const results = cards
    .filter((c) => c.due.startsWith(all ? month : day))
    .sort((a, b) => a.due.localeCompare(b.due));
  return (
    <div className="w3-calendar">
      <section className="wf-card">
        <div className="ts-between">
          <button
            className="ts-btn"
            aria-label="Tháng trước"
            onClick={() => jump(-1)}
          >
            <ChevronLeft size={15} />
          </button>
          <b>Tháng {month.split("-").reverse().join("/")}</b>
          <button
            className="ts-btn"
            aria-label="Tháng sau"
            onClick={() => jump(1)}
          >
            <ChevronRight size={15} />
          </button>
        </div>
        <div className="w3-days">
          {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((d) => (
            <b key={d}>{d}</b>
          ))}
          {Array.from({ length: pad }, (_, i) => (
            <span key={i} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const dt = month + "-" + String(i + 1).padStart(2, "0"),
              n = cards.filter((c) => c.due === dt).length;
            return (
              <button
                key={dt}
                aria-label={dateVN(dt) + " · " + n + " việc"}
                aria-pressed={!all && day === dt}
                data-today={dt === today}
                onClick={() => {
                  choose(dt);
                  set(false);
                }}
              >
                {i + 1}
                {n > 0 && <small>{n}</small>}
              </button>
            );
          })}
        </div>
        <button
          className="wf-link"
          onClick={() => {
            choose(today);
            set(false);
          }}
        >
          Hôm nay
        </button>
      </section>
      <div className="wf-card">
        <div className="ts-between">
          <h3>
            <List size={16} />
            {all ? "Cả tháng" : dateVN(day)} · {results.length} việc
          </h3>
          {!all && (
            <button className="wf-link" onClick={() => set(true)}>
              Cả tháng
            </button>
          )}
        </div>
        {!results.length && <Empty>Không có việc đến hạn.</Empty>}
        {results.map((c) => (
          <button className="wf-line" key={c.id} onClick={c.open}>
            <small>{dateVN(c.due).slice(0, 5)}</small>
            <span className="wf-grow">
              {c.title}
              <small>{c.sub}</small>
            </span>
            <ArrowRight size={16} />
          </button>
        ))}
      </div>
    </div>
  );
}

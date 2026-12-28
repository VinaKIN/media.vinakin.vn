import { useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  ChevronRight,
  CalendarClock,
  CircleCheck,
  ClipboardCheck,
  Clock3,
  Inbox,
  ListChecks,
  Eye,
  Boxes,
  SlidersHorizontal,
  RotateCcw,
  Route,
  TrendingUp,
  CircleAlert,
  GitFork,
} from "lucide-react";
import { dateVN } from "../logic/model";
import {
  actors,
  roles,
  stages,
  percent,
  type Goal,
  type Order,
} from "./logic/model";
import {
  byDepartment,
  queueFilters,
  salesGoals,
  simulate,
  workQueue,
  type WorkItem,
} from "./logic/hub";
import { Empty, Find, Locked, Pill, money, useDesk } from "./shared";

const groupCards = [
  ["Đơn đang mở", Boxes],
  ["Quá hạn", CircleAlert],
  ["Hạn hôm nay", CalendarClock],
  ["Chờ duyệt", ClipboardCheck],
] as const;
const ownCards = [
  ["Đến lượt tôi", Inbox],
  ["Chờ tôi duyệt", ClipboardCheck],
  ["Đang theo dõi", Eye],
  ["Quá hạn", Clock3],
] as const;

function Scenario({ goal }: { goal: Goal }) {
  const { s, today, show, locked } = useDesk();
  const [editing, edit] = useState(false),
    [omit, exclude] = useState<string[]>([]);
  const {
    actual,
    remaining,
    base,
    without,
    forecast,
    alternatives,
    gap,
    disabled,
  } = simulate(s, goal, today, omit);
  const percentOf = (n: number) =>
    Math.min(100, Math.max(0, (n * 100) / goal.target));
  const pct = percent(s, goal).toLocaleString("vi-VN");
  const selected = omit.length > 0;
  const options = s.orders.filter(
    (o) =>
      alternatives.includes(o) || (omit.includes(o.id) && !base.includes(o)),
  );
  const diff = forecast - goal.target;
  const order = (o: Order) => {
    const delayed = omit.includes(o.id);
    return (
      <div key={o.id} className="hub-option">
        <button className="hub-source" onClick={() => show(o.id)}>
          <span>
            <b>
              {o.id} · {money(o.total)}
            </b>
            <small>
              {stages[o.stage]} · {dateVN(o.due)}
            </small>
          </span>
          <ChevronRight size={15} />
        </button>
        <label className="wf-choice">
          <input
            type="checkbox"
            checked={delayed}
            aria-label={"Trễ kỳ " + o.id}
            onChange={() =>
              exclude(
                delayed ? omit.filter((x) => x !== o.id) : [...omit, o.id],
              )
            }
          />
          Trễ kỳ
        </label>
      </div>
    );
  };
  return (
    <>
      <div className="hub-actual">
        <span>
          <b>{money(actual)}</b> / {money(goal.target)}
        </span>
        <button className="wf-link" onClick={() => show(goal.id)}>
          Xem nguồn <ArrowUpRight size={15} />
        </button>
      </div>
      <div className="hub-track" aria-hidden="true">
        <i style={{ width: percentOf(actual) + "%" }} />
        <i style={{ width: percentOf(forecast) - percentOf(actual) + "%" }} />
      </div>
      <div className="hub-legend">
        <span>Đã duyệt {pct}%</span>
        {!disabled && forecast > actual && (
          <span>Có thể thêm {money(forecast - actual)}</span>
        )}
      </div>
      {disabled ? (
        <div className="ts-row">
          {locked ? <Locked /> : <Pill>Đã qua kỳ</Pill>} Chỉ hiển thị số đã ghi
          nhận.
        </div>
      ) : !remaining ? (
        <Pill tone="green">
          <CircleCheck size={16} />
          Đã đạt chỉ tiêu
        </Pill>
      ) : (
        <>
          <div className="hub-predict" aria-live="polite">
            <div>
              <small>
                {selected
                  ? "Sau khi tìm đơn bù"
                  : "Nếu giao đủ và duyệt trong kỳ"}
              </small>
              <b>{money(forecast)}</b>
            </div>
            <Pill tone={gap ? "amber" : "green"}>
              {gap
                ? "Còn thiếu " + money(gap)
                : diff
                  ? "Vượt " + money(diff)
                  : "Vừa đủ"}
            </Pill>
          </div>
          {base.length ? (
            <div className="ts-between">
              <span className="hub-note">
                Cần thêm {money(remaining)} · {base.length} đơn gợi ý
              </span>
              <button
                className="wf-link"
                aria-expanded={editing}
                onClick={() => {
                  if (editing) exclude([]);
                  edit(!editing);
                }}
              >
                <GitFork size={16} />
                {editing ? "Đóng thử nghiệm" : "Thử trễ đơn"}
              </button>
            </div>
          ) : (
            <small>Chưa có đơn mở với hạn thuộc kỳ và mục tiêu này.</small>
          )}
          {editing && (
            <div className="hub-options">
              <div className="ts-between">
                <b>Chọn đơn trễ sang kỳ sau</b>
                {selected && (
                  <button className="wf-link" onClick={() => exclude([])}>
                    <RotateCcw size={14} />
                    Đặt lại
                  </button>
                )}
              </div>
              {base.map(order)}
              {selected && (
                <div role="status" className="hub-outcome">
                  <b>Trước khi bù · {money(without)}</b>
                  <span>
                    Thiếu {money(Math.max(0, goal.target - without))} so với chỉ
                    tiêu.
                  </span>
                  {options.length > 0 && <b>Đơn có thể thay thế</b>}
                  {options.map(order)}
                  <b>Sau khi bù · {money(forecast)}</b>
                  {gap > 0 && (
                    <small>
                      Đã xét hết đơn đủ điều kiện, còn thiếu {money(gap)}.
                    </small>
                  )}
                </div>
              )}
              <small>
                Giả định các đơn được chọn sẽ giao đủ và được duyệt trước cuối
                tháng. Chưa xác minh tồn kho hoặc công nợ. Thử nghiệm không ghi
                doanh số.
              </small>
            </div>
          )}
        </>
      )}
    </>
  );
}

function Outlook({ cycle }: { cycle: ReactNode }) {
  const { s, v, nav } = useDesk(),
    goals = salesGoals(s, v.role, v.period);
  const [id, pick] = useState("");
  const goal = goals.find((g) => g.id === id) ?? goals[0];
  return (
    <section className="wf-card hub-outlook">
      <div className="ts-between">
        <h3>
          <TrendingUp size={18} />
          Dự kiến cuối kỳ
        </h3>
        {cycle}
      </div>
      {goal ? (
        <>
          <select
            className="ts-select"
            aria-label="Chọn chỉ tiêu doanh số"
            value={goal.id}
            onChange={(e) => pick(e.target.value)}
          >
            {goals.map((g) => (
              <option value={g.id} key={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <Scenario key={goal.id + "-" + s.rev} goal={goal} />
        </>
      ) : (
        <>
          <Empty>
            Không có chỉ tiêu doanh số để xem trong kỳ này với vai trò hiện tại.
          </Empty>
          <button
            className="wf-link"
            onClick={() => nav({ tab: "goals", q: "", metric: "", unit: "" })}
          >
            Mở mục tiêu và KPI
            <ArrowRight size={16} />
          </button>
        </>
      )}
    </section>
  );
}

function scrollList() {
  requestAnimationFrame(() => {
    const el = document.getElementById("hub-results");
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "start" });
  });
}

function Bottlenecks({ rows }: { rows: WorkItem[] }) {
  const { today, nav, v } = useDesk(),
    groups = byDepartment(rows, today);
  const soonest = groups
    .map((g) => ({ ...g, due: g.rows.filter((r) => r.due === today).length }))
    .filter((g) => g.due || g.late)
    .sort((a, b) => b.late - a.late || b.due - a.due)[0];
  const max = Math.max(1, ...groups.map((g) => g.value));
  return (
    <section className="wf-card hub-blocks">
      <div className="ts-between">
        <h3>
          <Route size={18} />
          Đơn đang chờ bộ phận
        </h3>
        <Pill>{money(groups.reduce((n, g) => n + g.value, 0))}</Pill>
      </div>
      <small>Giá trị đơn đang mở theo bộ phận xử lý · Tất cả thời hạn</small>
      {soonest && (
        <button
          className="w3-callout w3-risk"
          onClick={() => {
            nav({ unit: soonest.id, metric: "", q: "" });
            scrollList();
          }}
        >
          <b>Ưu tiên kiểm tra · {soonest.label}</b>
          <span>
            {soonest.late} đơn trễ, {soonest.due} đến hạn hôm nay. Mở danh sách
            →
          </span>
        </button>
      )}
      {groups.length === 0 && <Empty>Không có đơn đang chờ xử lý.</Empty>}
      {groups.map((g) => (
        <button
          key={g.id}
          className="hub-group"
          aria-pressed={v.unit === g.id}
          onClick={() => {
            nav({ unit: g.id === v.unit ? "" : g.id, metric: "", q: "" });
            scrollList();
          }}
        >
          <span>
            <b>{g.label}</b>
            <i className="hub-track">
              <i
                className={g.late ? "is-late" : ""}
                style={{ width: (100 * g.value) / max + "%" }}
              />
            </i>
          </span>
          <span className={g.late ? "hub-late" : ""}>
            {g.rows.length} đơn{g.late ? " · " + g.late + " trễ" : ""}
          </span>
          <strong>{money(g.value)}</strong>
          <ChevronRight size={14} />
        </button>
      ))}
    </section>
  );
}

function QueueRow({ item }: { item: WorkItem }) {
  const { show, today, who } = useDesk();
  const offset = Math.round(
    (Date.parse(item.due) - Date.parse(today)) / 86400000,
  );
  return (
    <button className="hub-row" onClick={() => show(item.id)}>
      <span>
        <b>{item.name}</b>
        <small>
          {item.id} · {item.order ? money(item.order.total) : "Báo giá"}
        </small>
      </span>
      <span>
        <b>
          {item.action} · {who(item.owner)}
        </b>
        <small>{item.reason}</small>
      </span>
      <span className="hub-due">
        <Pill tone={offset < 0 ? "red" : offset === 0 ? "amber" : "slate"}>
          {offset < 0
            ? "Trễ " + -offset + " ngày"
            : offset === 0
              ? "Hôm nay"
              : "Còn " + offset + " ngày"}
        </Pill>
        <small>{dateVN(item.due)}</small>
      </span>
      <ChevronRight size={16} />
    </button>
  );
}

export function Hub({ cycle }: { cycle: ReactNode }) {
  const { s, b, today, v, hit, who, nav } = useDesk(),
    personal = v.tab === "inbox";
  const items = workQueue(s, b, v.role).filter((i) => personal || i.order);
  const scopes = queueFilters(items, today, personal),
    cards = personal ? ownCards : groupCards;
  const active = Number(v.metric) || 0;
  const dept =
    !personal && Object.hasOwn(roles, v.unit)
      ? (v.unit as keyof typeof roles)
      : "";
  const matches = (
    dept
      ? items.filter((i) => i.order && actors[i.order.stage] === dept)
      : scopes[active]
  ).filter((i) =>
    hit(
      [
        i.id,
        i.name,
        i.reason,
        i.action,
        i.order?.doc,
        i.order?.quote,
        who(i.owner),
        i.order && who(i.order.sale),
      ].join(" "),
    ),
  );
  const [sort, arrange] = useState("due");
  if (sort === "value")
    matches.sort((a, b) => (b.order?.total ?? 0) - (a.order?.total ?? 0));
  if (sort === "name")
    matches.sort((a, b) => a.name.localeCompare(b.name, "vi"));
  const clear = () => nav({ metric: "", q: "", unit: "" });
  return (
    <>
      {personal && (
        <p className="hub-note">
          Báo giá và đơn hàng của {who(v.role)} · Việc chờ duyệt nằm trong nhóm
          đến lượt bạn. Hạn tính theo phiếu.
        </p>
      )}
      <div className="wf-metrics hub-metrics">
        {cards.map(([label, Icon], i) => (
          <button
            key={label}
            aria-pressed={!dept && active === i}
            onClick={() => {
              nav({ metric: i ? String(i) : "", q: "", unit: "" });
              if (!personal) scrollList();
            }}
          >
            <Icon size={19} />
            <span>{label}</span>
            <strong>{scopes[i].length}</strong>
          </button>
        ))}
      </div>
      {!personal && (
        <div className="hub-columns">
          <Outlook key={v.period} cycle={cycle} />
          <Bottlenecks rows={items} />
        </div>
      )}
      <section className="wf-card wf-flush hub-list">
        <div className="ts-tools">
          <h3 id="hub-results" tabIndex={-1}>
            <ListChecks size={17} />
            {dept ? "Chờ " + roles[dept] : cards[active][0]}
            <Pill>{matches.length}</Pill>
          </h3>
          <Find text="Tìm phiếu, việc, người xử lý…" />
          <label className="ts-row">
            <SlidersHorizontal size={15} />
            <select
              className="ts-select"
              aria-label="Sắp xếp công việc"
              value={sort}
              onChange={(e) => arrange(e.target.value)}
            >
              <option value="due">Hạn gần nhất</option>
              <option value="value">Giá trị cao nhất</option>
              <option value="name">Tên A – Z</option>
            </select>
          </label>
          {(v.q || v.metric || v.unit) && (
            <button className="wf-link" onClick={clear}>
              Bỏ lọc
            </button>
          )}
        </div>
        {matches.length ? (
          matches.map((i) => <QueueRow key={i.id} item={i} />)
        ) : (
          <Empty>
            {v.q
              ? "Không tìm thấy kết quả theo từ khóa."
              : personal && !active
                ? "Chưa có việc đến lượt bạn. Xem nhóm Đang theo dõi để kiểm tra các việc đã bàn giao."
                : "Không có phiếu thuộc nhóm này trong phạm vi được xem."}
          </Empty>
        )}
      </section>
    </>
  );
}

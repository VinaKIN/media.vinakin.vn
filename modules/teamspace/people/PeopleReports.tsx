import { useState } from "react";
import { ArrowUpRight, CalendarDays, MapPin, UsersRound } from "lucide-react";
import { circleList } from "../logic/groups";
import { roster, staffing } from "../logic/workforce";
import {
  branches,
  movements,
  substitutes,
  currentSkills,
} from "../logic/people-insights";
import { useDesk, dt, Identity, Empty } from "./Desk";
import { DispatchLink } from "./Lifecycle";
import { Pending } from "./Operations";

export function Today({ waiting }: { waiting?: number }) {
  const { today, alerts, open, go, rows, d } = useDesk();
  const staff = roster(rows, d);
  const due = alerts
    .filter((a) => !a.done && a.date && a.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const requests = staff.flatMap((p) =>
    (p.info.requests ?? [])
      .filter((r) => r.state !== "Đã xác minh" && r.due && r.due <= today)
      .map((r) => ({ p, r })),
  );
  return (
    <>
      <Pending waiting={waiting} />
      <section className="pp-box pt-report">
        <div className="pp-bar">
          <CalendarDays size={18} />
          <h3 className="pp-grow">Đến hạn và quá hạn</h3>
          <small>{dt(today)}</small>
        </div>
        {due.map((a, i) => (
          <button
            className="pt-line"
            key={a.key + i}
            onClick={() => open(a.id, a.tab)}
          >
            <span className="pp-grow">
              <b>
                {a.name} · {a.kind}
              </b>
              <small>{a.note}</small>
            </span>
            <span className={a.date < today ? "pt-warn" : ""}>
              {dt(a.date)}
            </span>
            <ArrowUpRight size={16} />
          </button>
        ))}
        {requests.map(({ p, r }, i) => (
          <button
            className="pt-line"
            key={p.id + i}
            onClick={() => go({ tab: "messages", person: p.id })}
          >
            <span className="pp-grow">{p.name} · Yêu cầu hồ sơ</span>
            {dt(r.due)}
            <ArrowUpRight size={16} />
          </button>
        ))}
        {!due.length && !requests.length && (
          <Empty>Hôm nay không còn cảnh báo hoặc yêu cầu hồ sơ đến hạn.</Empty>
        )}
      </section>
    </>
  );
}

// Sơ đồ theo chi nhánh, chỉ dùng nơi làm việc trong hồ sơ.
const sites = [
  { name: "Hà Nội", x: 107, y: 60 },
  { name: "Đà Nẵng", x: 194, y: 209 },
  { name: "Hồ Chí Minh", x: 133, y: 362 },
];
export function BranchMap() {
  const { rows, d, today, go } = useDesk();
  const locations = branches(roster(rows, d));
  const total = locations.reduce((n, b) => n + b.staff.length, 0);
  const [choice, choose] = useState("");
  const branch = locations.find((b) => b.name === choice);
  return (
    <section className="pp-box pt-report">
      <div className="pp-bar">
        <MapPin size={19} />
        <h3 className="pp-grow">{total} người đang làm việc</h3>
        <small>{dt(today)}</small>
      </div>
      <div className="pt-grid">
        <div className="pt-map">
          <svg
            viewBox="0 0 340 444"
            role="group"
            aria-label="Sơ đồ ba chi nhánh theo nơi làm việc"
          >
            <path
              d="M20 32L58 44L78 20L115 9L134 35L175 55L136 65L119 89L100 100L111 131L139 155L159 180L197 200L229 242L237 295L224 328L186 349L153 371L109 407L74 427L77 394L59 366L87 355L119 350L139 325L169 310L189 284L177 247L180 216L149 194L134 168L111 150L85 124L76 102L84 81L54 85L42 65Z"
              fill="currentColor"
              fillOpacity=".12"
              stroke="currentColor"
              strokeOpacity=".42"
              strokeLinejoin="round"
            />
            <path
              d="M107 60 Q68 125 194 209 Q257 315 133 362"
              fill="none"
              stroke="currentColor"
              strokeDasharray="4 5"
            />
            {sites.map(({ name, x, y }) => {
              const n =
                locations.find((b) => b.name === name)?.staff.length ?? 0;
              return (
                <g
                  key={name}
                  role="button"
                  tabIndex={0}
                  aria-pressed={choice === name}
                  aria-label={name + " · " + n}
                  onClick={() => choose(name)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      choose(name);
                    }
                  }}
                  transform={"translate(" + x + " " + y + ")"}
                >
                  <circle r="24" fill="currentColor" opacity=".17" />
                  <circle
                    r="16"
                    fill={choice === name ? "#0b806d" : "#1a5ccc"}
                  />
                  <text fill="white" textAnchor="middle" y="5">
                    {n}
                  </text>
                  <rect
                    x="23"
                    y="-18"
                    width="115"
                    height="36"
                    rx="8"
                    fill="var(--pp-card)"
                  />
                  <text x="32" y="5" fill="var(--pp-ink)">
                    {name}
                  </text>
                </g>
              );
            })}
          </svg>
          <small>Sơ đồ chi nhánh · Theo hồ sơ, không dùng GPS</small>
        </div>
        <div className="pt-stack">
          <h3>Phân bổ theo chi nhánh</h3>
          {locations.map(({ name, staff }) => (
            <button
              key={name}
              className="pt-place"
              aria-pressed={choice === name}
              onClick={() => choose(name)}
            >
              <span>{name}</span>
              <b>{staff.length} người</b>
              <progress value={staff.length} max={total || 1} />
            </button>
          ))}
          {branch ? (
            <>
              <div className="pp-bar">
                <b className="pp-grow">{branch.name}</b>
                {!!branch.staff.length && (
                  <button
                    className="pp-link"
                    onClick={() =>
                      go({ tab: "list", branch: branch.name, metric: "1" })
                    }
                  >
                    Mở danh sách ↗
                  </button>
                )}
              </div>
              {branch.staff.slice(0, 4).map((p) => (
                <Identity key={p.id} p={p} />
              ))}
              {!branch.staff.length && <small>Chưa có nhân sự ở đây.</small>}
            </>
          ) : (
            <small>Chọn một địa điểm để xem nhân sự.</small>
          )}
        </div>
      </div>
    </section>
  );
}

const movementLabels = {
  joined: "Vào làm",
  transferred: "Điều chuyển",
  promoted: "Bổ nhiệm",
  left: "Nghỉ việc",
};
export function Movement() {
  const { rows, d, today } = useDesk();
  const [month, select] = useState(today.slice(0, 7));
  const [key, show] = useState<keyof typeof movementLabels>("joined");
  const parts = movements(roster(rows, d), month, today);
  return (
    <section className="pp-box pt-report">
      <div className="pp-bar">
        <h3 className="pp-grow">Thay đổi đã có hiệu lực</h3>
        <input
          type="month"
          aria-label="Tháng biến động"
          max={today.slice(0, 7)}
          value={month}
          onChange={(e) => select(e.target.value)}
        />
        <button className="pp-link" onClick={() => select(today.slice(0, 7))}>
          Tháng này
        </button>
      </div>
      {!month || month > today.slice(0, 7) ? (
        <Empty>Chọn tháng hiện tại hoặc tháng đã qua.</Empty>
      ) : (
        <>
          <div className="pp-queues">
            {(Object.keys(parts) as (keyof typeof parts)[]).map((k) => (
              <button key={k} aria-pressed={key === k} onClick={() => show(k)}>
                <span>{movementLabels[k]}</span>
                <b>{parts[k].length}</b>
              </button>
            ))}
          </div>
          <small>
            Mỗi người tính một lần trong từng loại biến động. Dữ liệu đến{" "}
            {dt(today)}.
          </small>
          {parts[key].map((p) => (
            <div className="pt-line" key={p.id}>
              <Identity p={p} panel={2} />
              <span className="pp-grow">{p.title}</span>
              <small>
                {key === "joined"
                  ? dt(p.joined)
                  : p.info.orders
                      .filter(
                        (o) =>
                          o.kind === movementLabels[key] &&
                          o.on.startsWith(month) &&
                          o.on <= today,
                      )
                      .map((o) => dt(o.on))
                      .join(" · ")}
              </small>
            </div>
          ))}
          {!parts[key].length && (
            <Empty>
              Không có hồ sơ {movementLabels[key].toLowerCase()} trong tháng.
            </Empty>
          )}
        </>
      )}
    </section>
  );
}

export function Allocation() {
  const { rows, d, go } = useDesk();
  const people = roster(rows, d);
  const [filter, set] = useState("");
  const groups = circleList(d).map((g) => {
    const target = d.teamTargets?.[g.id],
      { count, gap } = staffing(people, g, target);
    return {
      g,
      target,
      count,
      gap,
      state:
        gap === undefined
          ? "Chưa đặt"
          : gap > 0
            ? "Thiếu"
            : gap < 0
              ? "Vượt"
              : "Đủ",
    };
  });
  const list = groups.filter((x) => !filter || x.state === filter);
  return (
    <section className="pp-box pt-report">
      <div className="pp-bar">
        <UsersRound size={18} />
        <h3 className="pp-grow">
          {groups.length} nhóm · {people.filter((p) => p.active).length} người
          đang làm việc
        </h3>
        <button
          className="ts-btn"
          onClick={() => go({ tab: "groups", life: "capacity" })}
        >
          Đặt định biên
        </button>
      </div>
      <div className="pp-queues">
        {["Thiếu", "Đủ", "Vượt", "Chưa đặt"].map((s) => (
          <button
            key={s}
            aria-pressed={s === filter}
            onClick={() => set(s === filter ? "" : s)}
          >
            <span>{s}</span>
            <b>{groups.filter((x) => x.state === s).length}</b>
          </button>
        ))}
      </div>
      <small>
        Chọn tên nhóm để xem thành viên. Một người có thể tham gia nhiều nhóm.
        Định biên trống chưa được tính thiếu hoặc vượt.
      </small>
      {list.map(({ g, count, target, state, gap }) => (
        <div key={g.id} className="pt-line">
          <button
            className="pp-link pp-grow"
            onClick={() => go({ tab: "list", circle: g.id })}
          >
            {g.name}
          </button>
          <span>
            {count} / {target ?? "—"} người
          </span>
          <b className={state === "Thiếu" ? "pt-warn" : ""}>
            {state}
            {gap ? " " + Math.abs(gap) : ""}
          </b>
          <DispatchLink team={g.id} />
        </div>
      ))}
      {!list.length && <Empty>Không có nhóm phù hợp.</Empty>}
    </section>
  );
}

export function Relief() {
  const { rows, d, today, go } = useDesk();
  const all = roster(rows, d),
    people = all.filter((p) => p.active);
  const [source, set] = useState(""),
    [skill, pick] = useState("");
  const from = people.find((p) => p.id === source);
  const skills = from ? currentSkills(from, today) : [];
  const options = substitutes(all, source, today, skill);
  return (
    <section className="pp-box pt-report">
      <div className="pp-bar">
        <h3 className="pp-grow">Tìm người có năng lực phù hợp</h3>
        <button
          className="pp-link"
          onClick={() => go({ tab: "list", life: "skills" })}
        >
          Xem năng lực và chứng chỉ ↗
        </button>
      </div>
      <div className="pt-grid">
        <label>
          Người cần thay thế
          <select
            value={source}
            onChange={(e) => {
              set(e.target.value);
              pick("");
            }}
          >
            <option value="">Chọn nhân sự</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.title} · {currentSkills(p, today).length} năng lực
              </option>
            ))}
          </select>
        </label>
        <label>
          Năng lực cần đối chiếu
          <select
            disabled={!skills.length}
            value={skill}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">Ít nhất một năng lực chung</option>
            {skills.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <small>
        Chỉ đối chiếu khóa học đã hoàn thành, còn hiệu lực ngày {dt(today)}.
        Quản lý kiểm tra lịch và xác nhận giao việc tại Workflow.
      </small>
      {!from ? (
        <Empty>Chọn người cần thay thế để đối chiếu năng lực.</Empty>
      ) : !skills.length ? (
        <div className="pp-bar">
          <Identity p={from} panel={6} />
          <span>Chưa có năng lực còn hiệu lực. Mở hồ sơ để kiểm tra.</span>
        </div>
      ) : options.length ? (
        options.map(({ p, matches }) => (
          <div className="pt-line" key={p.id}>
            <Identity p={p} panel={6} />
            <span className="pp-grow">
              {p.branch} · {matches.join(", ")}
            </span>
            <DispatchLink
              person={p.id}
              skill={skill || (matches.length === 1 ? matches[0] : "")}
            />
          </div>
        ))
      ) : (
        <Empty>Chưa có người khác đáp ứng điều kiện.</Empty>
      )}
    </section>
  );
}

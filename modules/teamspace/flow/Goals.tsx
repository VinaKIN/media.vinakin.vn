import { useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Target,
  LockKeyhole,
  TrendingUp,
  SlidersHorizontal,
  CircleAlert,
  GitBranch,
  CheckCheck,
  Users,
} from "lucide-react";
import {
  shortlist,
  actors,
  roles,
  stages,
  amount,
  dimensions,
  levels,
  matches,
  net,
  pending,
  percent,
  late,
  type Goal,
  type Lab,
} from "./logic/model";
import { cash, dateVN } from "../logic/model";
import {
  Bar,
  Empty,
  Field,
  Find,
  Locked,
  OrderLine,
  Pill,
  Tabs,
  money,
  read,
  short,
  useDesk,
} from "./shared";

function score(n: number, g: Goal) {
  return g.unit === "đ" ? money(n) : short(n) + " " + g.unit;
}
function pace(period: string, today: string) {
  const last = new Date(Date.parse(period + "-01") + 32 * 86400000);
  last.setUTCDate(0);
  return period > today.slice(0, 7)
    ? 0
    : period < today.slice(0, 7)
      ? 100
      : Math.round((Number(today.slice(-2)) * 100) / last.getUTCDate());
}
function status(s: Lab, g: Goal, today: string) {
  const p = percent(s, g);
  return p >= 100
    ? "Đã đạt"
    : g.period > today.slice(0, 7)
      ? "Chưa bắt đầu"
      : p < pace(g.period, today)
        ? "Chậm tiến độ"
        : "Đúng tiến độ";
}
function dt(p: string) {
  return p.split("-").reverse().join("/");
}
function Trend({ g }: { g: Goal }) {
  const { s, today, v } = useDesk(),
    target = g.target,
    period = v.period;
  const days = new Date(
    Number(period.slice(0, 4)),
    Number(period.slice(-2)),
    0,
  ).getDate();
  const passed =
    period > today.slice(0, 7)
      ? 0
      : period < today.slice(0, 7)
        ? days
        : Number(today.slice(-2));
  const vals = Array.from({ length: passed + 1 }, (_, i) => {
    const d = period + "-" + String(i).padStart(2, "0");
    return s.orders.reduce(
      (v, o) =>
        v +
        (matches(g, o)
          ? (o.posted?.startsWith(period) && o.posted <= d ? o.total : 0) -
            o.returns.reduce(
              (n, r) =>
                n + (r.on.startsWith(period) && r.on <= d ? r.value : 0),
              0,
            )
          : 0),
      0,
    );
  });
  const min = Math.min(0, ...vals),
    max = Math.max(target, ...vals),
    y = (v: number) => 108 - ((v - min) * 99) / (max - min);
  const pts = vals.map((v, i) => [(i * 450) / days, y(v)].join(","));
  return (
    <div className="wf-chart">
      <svg
        viewBox="0 0 450 112"
        preserveAspectRatio="none"
        role="img"
        aria-label={
          "Doanh số cộng dồn đến " + dt(period) + " · " + money(vals.at(-1)!)
        }
      >
        <defs>
          <linearGradient id="wf-fade" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".25" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".015" />
          </linearGradient>
        </defs>
        {[9, 42, 75, 108].map((n) => (
          <path
            key={n}
            d={"M0 " + n + "H450"}
            stroke="var(--line)"
            strokeDasharray="3 4"
          />
        ))}
        <path
          d={"M0 " + y(0) + "L450 " + y(target)}
          stroke="var(--muted)"
          strokeWidth="1.6"
          strokeDasharray="5 5"
        />
        <polygon
          points={pts.join(" ") + " " + (450 * passed) / days + "," + y(0)}
          fill="url(#wf-fade)"
        />
        <polyline
          points={pts.join(" ")}
          fill="none"
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth="3"
        />
        <circle
          cx={(450 * passed) / days}
          cy={y(vals.at(-1)!)}
          r="4"
          fill="currentColor"
          stroke="var(--ts-tile)"
          strokeWidth="2"
        />
      </svg>
      <div className="ts-between">
        {[1, 8, 15, 22, days].map((x) => (
          <small key={x}>
            {x}/{Number(period.slice(-2))}
          </small>
        ))}
      </div>
    </div>
  );
}
function Summary({ g }: { g: Goal }) {
  const { s, v, show, today } = useDesk();
  const orders = s.orders.filter(
    (o) => matches(g, o) && pending(o) && o.due.startsWith(v.period),
  );
  const [omit, exclude] = useState<string[]>([]),
    [sim, set] = useState(false);
  const selected = orders.filter((o) => !omit.includes(o.id)),
    won = amount(s, g),
    addition = selected.reduce((n, o) => n + o.total, 0);
  const gap = g.target - won - addition;
  const reach = () => {
    const plan = shortlist(orders, g.target - won);
    exclude(orders.filter((x) => !plan.includes(x)).map((x) => x.id));
    set(true);
  };
  return (
    <div className="wf-summary">
      <section className="wf-card wf-insight">
        <div className="ts-between">
          <h3>
            <TrendingUp size={18} />
            {g.name}
          </h3>
          <button className="wf-link" onClick={() => show(g.id)}>
            Truy nguồn <ArrowUpRight size={15} />
          </button>
        </div>
        <div className="ts-row">
          <strong className="wf-number">{money(won)}</strong>
          <span>/ {money(g.target)}</span>
          <Pill tone="green">{percent(s, g)}%</Pill>
        </div>
        <Trend g={g} />
        <div className="ts-between">
          <small>━━ Thực tế　┄┄ Kế hoạch đều theo ngày</small>
          <small>Đã qua {pace(v.period, today)}% kỳ</small>
        </div>
      </section>
      <section className="wf-card wf-opportunity">
        <div className="ts-between">
          <h3>
            <SlidersHorizontal size={17} />
            Nếu giao đủ và được duyệt
          </h3>
          <Pill tone="blue">Mô phỏng</Pill>
        </div>
        <b className="wf-number">{money(won + addition)}</b>
        <Bar p={(100 * (won + addition)) / g.target} />
        <p>
          {selected.length} đơn đến hạn trong kỳ có thể bổ sung{" "}
          <b>{money(addition)}</b>.{" "}
          {gap === 0
            ? "Vừa đủ chỉ tiêu"
            : gap > 0
              ? "Còn thiếu "
              : "Vượt đích "}
          {gap !== 0 && <b>{money(Math.abs(gap))}</b>}
          {" nếu đạt kịch bản này"}.
        </p>
        <div className="ts-row">
          {won < g.target && orders.length > 0 && (
            <button className="ts-btn" onClick={reach}>
              Gợi ý chọn đơn
            </button>
          )}
          <button className="wf-link" onClick={() => set(!sim)}>
            {sim ? "Thu gọn" : "Thử chọn đơn hàng"}
            <ChevronDown size={16} />
          </button>
        </div>
      </section>
      {sim && (
        <div className="wf-card wf-plan">
          <h3>
            Đơn cần theo dõi · Đã chọn {selected.length}/{orders.length}
          </h3>
          <small>
            Gợi ý dùng ít đơn nhất để bù phần thiếu, ưu tiên đơn gần hoàn tất
            khi có thể. Bấm mã để xem việc cần làm.
          </small>
          {orders.map((o) => (
            <div className="wf-scenario" key={o.id}>
              <button className="wf-link" onClick={() => show(o.id)}>
                {o.id}
              </button>
              <label className="wf-choice">
                <input
                  type="checkbox"
                  checked={!omit.includes(o.id)}
                  onChange={() =>
                    exclude(
                      omit.includes(o.id)
                        ? omit.filter((x) => x !== o.id)
                        : [...omit, o.id],
                    )
                  }
                />
                <span>
                  {o.name}
                  <small>
                    {roles[actors[o.stage]]} · {stages[o.stage]}{" "}
                    {late(o, today) ? "· Quá hạn" : ""}
                  </small>
                </span>
                <b>{money(o.total)}</b>
              </label>
            </div>
          ))}
          {!orders.length && <Empty />}
          <small>
            Chỉ thay đổi kịch bản xem trước. Số đã ghi nhận giữ nguyên.
          </small>
        </div>
      )}
    </div>
  );
}
const menus = [
  "Tổng quan",
  "Cây mục tiêu",
  "Thành viên",
  "Kết quả then chốt",
  "Cập nhật",
  "Đánh giá",
  "Xếp hạng",
  "Báo cáo",
  "Bảng điểm",
];
export function Goals() {
  const { s, v, admin, manager, today, nav, show, who, hit, locked } =
    useDesk();
  const [hidden, hide] = useState<string[]>([]);
  const goals = s.goals.filter(
    (g) =>
      g.period === v.period &&
      (admin ||
        (g.person === v.role &&
          (g.axis === "manual" || (g.axis === "sale" && g.group === v.role)))),
  );
  const head =
    goals.find((g) => g.axis === "all") ??
    goals.find((g) => g.axis !== "manual");
  const filters = [
    goals,
    goals.filter((g) => status(s, g, today) === "Chậm tiến độ"),
    goals.filter((g) => !g.updates.some((u) => !u.review)),
    goals.filter((g) => status(s, g, today) === "Đã đạt"),
  ];
  const group = ["", "1", "2", "3"].indexOf(v.metric),
    part = v.unit || menus[0],
    tree = part === menus[1] || part === menus[0];
  const items = filters[Math.max(group, 0)].filter((g) =>
    hit([g.name, who(g.person), g.level, g.group].join(" ")),
  );
  const matching = items.filter(
    (g) => part !== menus[3] || g.level === "Kết quả then chốt",
  );
  const list = (parent = "", depth = 0): { g: Goal; depth: number }[] =>
    depth > 5
      ? []
      : matching
          .filter((g) =>
            parent
              ? g.parent === parent
              : !matching.some((x) => x.id === g.parent),
          )
          .flatMap((g) => [
            { g, depth },
            ...(hidden.includes(g.id) ? [] : list(g.id, depth + 1)),
          ]);
  const shown = tree
    ? list()
    : matching
        .map((g) => ({ g, depth: 0 }))
        .sort((a, b) =>
          part === menus[6] ? percent(s, b.g) - percent(s, a.g) : 0,
        );
  const updates = items
    .flatMap((g) =>
      g.updates
        .filter((x) => x.review === (part === menus[5]))
        .map((u) => ({ g, u })),
    )
    .sort((a, b) => b.u.on.localeCompare(a.u.on));
  const members = Array.from(new Set(items.map((g) => g.person)));
  return (
    <>
      <Tabs items={menus} />
      {part === menus[0] && head && <Summary key={head.id} g={head} />}
      <div className="wf-metrics">
        {[Target, CircleAlert, Users, CheckCheck].map((Icon, i) => (
          <button
            key={i}
            aria-pressed={group === i}
            onClick={() =>
              nav({ metric: i && group !== i ? String(i) : "", q: "" })
            }
          >
            <Icon size={18} />
            <span>
              {["Tổng mục tiêu", "Chậm tiến độ", "Chưa cập nhật", "Đã đạt"][i]}
            </span>
            <strong>{filters[i].length}</strong>
          </button>
        ))}
      </div>
      <section className="wf-card wf-flush">
        <div className="ts-tools">
          <h3 className="wf-grow">
            <GitBranch size={18} />
            {tree ? "Cây mục tiêu" : part} · {dt(v.period)}
          </h3>
          <Find text="Tìm mục tiêu, người phụ trách" />
          {(v.metric || v.q) && (
            <button
              className="wf-link"
              onClick={() => nav({ metric: "", q: "" })}
            >
              Bỏ lọc
            </button>
          )}
        </div>
        {part === menus[8] ? (
          <>
            <div className="wf-pad">
              <b>Tiến độ theo từng mục tiêu</b>
              <p>
                Mốc tham chiếu hôm nay {pace(v.period, today)}% theo thời gian
                đã qua trong tháng. Các chiều được tính riêng.
              </p>
            </div>
            {items
              .slice()
              .sort((a, b) => percent(s, a) - percent(s, b))
              .map((g) => {
                const risk = status(s, g, today) === "Chậm tiến độ";
                return (
                  <button
                    className="wf-line w3-row"
                    key={g.id}
                    onClick={() => show(g.id)}
                  >
                    <span className="wf-grow">
                      <small>
                        {who(g.person)} · {g.level}
                      </small>
                      <b>{g.name}</b>
                      <Bar p={percent(s, g)} />
                    </span>
                    <span>
                      <b>{percent(s, g)}%</b>
                      <small>
                        {score(amount(s, g), g)} / {score(g.target, g)}
                      </small>
                    </span>
                    <Pill tone={risk ? "red" : "green"}>
                      {risk
                        ? "Thiếu " + score(g.target - amount(s, g), g)
                        : status(s, g, today)}
                    </Pill>
                    <ChevronRight size={16} />
                  </button>
                );
              })}
          </>
        ) : part === menus[2] ? (
          members.map((m) => (
            <button
              className="wf-line"
              key={m}
              onClick={() => nav({ unit: "Cây mục tiêu", q: who(m) })}
            >
              <b className="wf-grow">{who(m)}</b>
              {items.filter((g) => g.person === m).length} mục tiêu
              <ChevronRight size={16} />
            </button>
          ))
        ) : [menus[4], menus[5]].includes(part) ? (
          <>
            {!updates.length && items.length > 0 && (
              <Empty>
                Chưa có ghi chú trong kỳ. Mở mục tiêu từ cây để cập nhật hoặc
                đánh giá.
              </Empty>
            )}
            {updates.map(({ g, u }, i) => (
              <button key={i} className="wf-line" onClick={() => show(g.id)}>
                <span className="wf-grow">
                  <b>{g.name}</b>
                  <small>
                    {who(u.by)} · {dateVN(u.on)} · {u.note}
                  </small>
                </span>
                {score(u.value, g)}
              </button>
            ))}
          </>
        ) : (
          <>
            {part === menus[7] && (
              <p className="wf-pad">
                Từng mục tiêu lấy số độc lập. Không cộng doanh số giữa các chiều
                hoặc giữa cấp cha và con.
              </p>
            )}
            {shown.map(({ g, depth }, i) => {
              const p = percent(s, g),
                state = status(s, g, today),
                folded = hidden.includes(g.id),
                has = tree && matching.some((x) => x.parent === g.id);
              return (
                <div
                  key={g.id}
                  className="wf-goal"
                  style={{ paddingInlineStart: 12 + depth * 16 }}
                >
                  {has ? (
                    <button
                      className="wf-exp"
                      aria-label={(folded ? "Mở " : "Thu ") + g.name}
                      aria-expanded={!folded}
                      onClick={() =>
                        hide(
                          folded
                            ? hidden.filter((x) => x !== g.id)
                            : [...hidden, g.id],
                        )
                      }
                    >
                      {folded ? (
                        <ChevronRight size={16} />
                      ) : (
                        <ChevronDown size={16} />
                      )}
                    </button>
                  ) : (
                    <span className="wf-exp">
                      {part === menus[6] ? i + 1 : <Target size={15} />}
                    </span>
                  )}
                  <button className="wf-open" onClick={() => show(g.id)}>
                    <span>
                      <b>{g.name}</b>
                      <small>
                        {g.level} ·{" "}
                        {g.axis === "all" ? "Doanh số" : dimensions[g.axis]}
                      </small>
                    </span>
                    <span className="wf-owner">
                      {who(g.person)}
                      <small>{g.confidence}</small>
                    </span>
                    <span>
                      <b>{score(amount(s, g), g)}</b>
                      <small>Đích {score(g.target, g)}</small>
                    </span>
                    <span className="wf-value">
                      <b>{p}%</b>
                      <Bar p={p} />
                    </span>
                    <Pill
                      tone={
                        state === "Chậm tiến độ"
                          ? "red"
                          : state === "Đã đạt"
                            ? "green"
                            : "blue"
                      }
                    >
                      {state}
                    </Pill>
                  </button>
                </div>
              );
            })}
          </>
        )}
        {(!items.length || (part === menus[3] && !shown.length)) && (
          <Empty>
            {!goals.length
              ? "Chưa có mục tiêu trong kỳ này. Chọn kỳ khác hoặc tạo mục tiêu theo quyền."
              : undefined}
          </Empty>
        )}
      </section>
      <div className="ts-between">
        <small>
          So với tiến độ đều theo ngày · Mục tiêu các cấp được tính độc lập.
        </small>
        {manager && !locked && v.period <= today.slice(0, 7) && (
          <button className="wf-link" onClick={() => show("lock")}>
            <LockKeyhole size={15} />
            Khóa kỳ
          </button>
        )}
      </div>
    </>
  );
}
export function GoalPanel() {
  const { s, v, b, manager, admin, locked, save, who, today } = useDesk();
  const [fields, addField] = useState(0);
  const [axis, select] = useState<Goal["axis"]>("manual");
  const [editing, edit] = useState(""),
    [parent, choose] = useState("");
  const g = s.goals.find(
    (g) =>
      g.id === v.view &&
      g.period === v.period &&
      (admin ||
        (g.person === v.role &&
          (g.axis === "manual" || (g.axis === "sale" && g.group === v.role)))),
  );
  if (v.view === "new" && manager && !locked)
    return (
      <form
        className="wf-stack"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          save({
            kind: "goal",
            data: {
              name: read(f, "name"),
              level: read(f, "level") as Goal["level"],
              axis,
              group: read(f, "group"),
              parent,
              period: v.period,
              target: Number(read(f, "target")),
              person: read(f, "person"),
              fields: Array.from({ length: fields }, (_, i) => ({
                label: read(f, "label" + i),
                content: read(f, "content" + i),
              })).filter((x) => x.label || x.content),
              unit: axis === "manual" ? read(f, "unit") : "đ",
            },
          });
        }}
      >
        <Field label={"Tên mục tiêu · " + dt(v.period)}>
          <input name="name" required maxLength={96} />
        </Field>
        <Field label="Thuộc mục tiêu">
          <select value={parent} onChange={(e) => choose(e.target.value)}>
            <option value="">Độc lập</option>
            {s.goals
              .filter((x) => x.period === v.period && x.level !== levels[4])
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Cấp theo dõi">
          <select name="level" key={parent}>
            {levels
              .slice(
                parent
                  ? levels.indexOf(
                      s.goals.find((x) => x.id === parent)!.level,
                    ) + 1
                  : 0,
              )
              .map((x) => (
                <option key={x}>{x}</option>
              ))}
          </select>
        </Field>
        <Field label="Người phụ trách">
          <select name="person">
            <option value="manager">Quản lý</option>
            {b.staff
              .filter((p) => p.phase === 2)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Nguồn kết quả">
          <select
            value={axis}
            onChange={(e) => select(e.target.value as Goal["axis"])}
          >
            {Object.entries(dimensions).map(([k, x]) => (
              <option key={k} value={k}>
                {k === "manual" ? x : "Doanh số · " + x}
              </option>
            ))}
          </select>
        </Field>
        {axis !== "all" && axis !== "manual" && (
          <Field label="Phạm vi">
            <select name="group" required>
              {Array.from(new Set(s.orders.map((o) => o[axis]))).map((x) => (
                <option key={x} value={x}>
                  {axis === "sale" ? who(x) : x}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label={axis === "manual" ? "Chỉ tiêu" : "Chỉ tiêu bằng đồng"}>
          <input
            name="target"
            type="number"
            min="1"
            max="1000000000000"
            required
          />
        </Field>
        {axis === "manual" && (
          <Field label="Đơn vị">
            <input
              name="unit"
              required
              maxLength={24}
              placeholder="hồ sơ, %, lượt…"
            />
          </Field>
        )}
        {Array.from({ length: fields }, (_, i) => (
          <div className="wf-stack" key={i}>
            <Field label={"Tên trường " + (i + 1)}>
              <input
                name={"label" + i}
                maxLength={64}
                required
                placeholder="Ví dụ khu vực"
              />
            </Field>
            <Field label="Nội dung">
              <input name={"content" + i} maxLength={64} required />
            </Field>
          </div>
        ))}
        <div className="ts-row">
          {fields < 6 && (
            <button
              className="ts-btn"
              type="button"
              onClick={() => addField(fields + 1)}
            >
              Thêm trường tùy chỉnh
            </button>
          )}
          {fields > 0 && (
            <button
              type="button"
              className="ts-btn"
              onClick={() => addField(fields - 1)}
            >
              Bỏ trường cuối
            </button>
          )}
        </div>
        <button className="ts-btn ts-main">Lưu mục tiêu</button>
      </form>
    );
  if (!g) return <Empty>Không có mục tiêu hoặc bạn chưa được cấp quyền.</Empty>;
  const source = s.orders.filter(
    (o) =>
      matches(g, o) &&
      (net(o, g.period) !== 0 ||
        o.posted?.startsWith(g.period) ||
        (pending(o) && o.due.startsWith(g.period))) &&
      (admin || o.sale === v.role),
  );
  const val = amount(s, g);
  return (
    <>
      <div>
        <Pill tone="blue">{g.level}</Pill>
        <h2>{g.name}</h2>
        <small>
          {who(g.person)} · {g.confidence}
        </small>
        {g.fields?.map((f, i) => (
          <p key={i}>
            <b>{f.label}</b> · {f.content}
          </p>
        ))}
      </div>
      <section className="wf-card">
        <b>
          {g.unit === "đ" ? cash(val) : score(val, g)} / {score(g.target, g)} ·{" "}
          {percent(s, g)}%
        </b>
        <Bar p={percent(s, g)} />
        <p>
          {g.axis === "manual"
            ? "Kết quả cập nhật gần nhất"
            : "Giao đủ và đã duyệt, gồm VAT, trừ hàng trả được duyệt trong kỳ"}{" "}
          · {dimensions[g.axis]} {g.axis === "sale" ? who(g.group) : g.group}
        </p>
      </section>
      {locked ? (
        <Locked />
      ) : (
        g.period <= today.slice(0, 7) &&
        (manager || v.role === g.person) && (
          <div className="ts-row">
            {["Cập nhật tiến độ", ...(manager ? ["Đánh giá"] : [])].map((x) => (
              <button key={x} className="ts-btn" onClick={() => edit(x)}>
                {x}
              </button>
            ))}
          </div>
        )
      )}
      {editing && (
        <form
          className="wf-card wf-stack"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            save(
              {
                kind: editing === "Đánh giá" ? "evaluate" : "check",
                id: g.id,
                note: read(f, "note"),
                value: Number(read(f, "value")),
                confidence: read(f, "confidence"),
              },
              true,
            );
            edit("");
          }}
        >
          {editing !== "Đánh giá" && (
            <>
              {g.axis === "manual" && (
                <Field label={"Lũy kế · " + g.unit}>
                  <input
                    name="value"
                    type="number"
                    step="any"
                    required
                    min={0}
                    defaultValue={val}
                  />
                </Field>
              )}
              <Field label="Mức tự tin">
                <select name="confidence">
                  {["Cao", "Trung bình", "Thấp"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
            </>
          )}
          <Field label={editing}>
            <textarea
              name="note"
              maxLength={200}
              required
              placeholder="Kết quả, vướng mắc và bước tiếp theo"
            />
          </Field>
          <button className="ts-btn ts-main">Lưu nhận xét</button>
        </form>
      )}
      {g.axis !== "manual" && (
        <section>
          <h3>Phiếu liên quan · {source.length}</h3>
          {source.map((o) => (
            <div key={o.id}>
              <OrderLine o={o} />
              <small>Ghi nhận kỳ này · {cash(net(o, g.period))}</small>
            </div>
          ))}
          {!source.length && <Empty />}
        </section>
      )}
      <h3>Lịch sử cập nhật</h3>
      {!g.updates.length && <Empty>Chưa ghi nhận báo cáo.</Empty>}
      {g.updates.map((u, i) => (
        <div key={i}>
          <small>
            {dateVN(u.on)} · {who(u.by)} ·{" "}
            {u.review ? "Đánh giá" : u.confidence}
          </small>
          <p>
            {u.note} · {score(u.value, g)}
          </p>
        </div>
      ))}
    </>
  );
}

import { Columns } from "./Columns";
import { useState } from "react";
import {
  ChevronRight,
  GripVertical,
  GitBranch,
  Plus,
  ArrowDown,
  ArrowUp,
  Clock3,
} from "lucide-react";
import {
  assigned,
  canSee,
  late,
  manager,
  needsApproval,
  next,
  people,
  stages,
  today,
  type Job,
  type Route,
} from "./logic/model";
import { Empty, Pager, Stats, fold, timeline, type Desk } from "./Review";
function Designer({ d }: { d: Desk }) {
  const { m, q, send } = d;
  const source = m.flows.find((f) => f.name === q.get("flow")) || m.flows[0];
  const [form, set] = useState<Route>(source);
  function move(i: number, j: number) {
    const route = [...form.route];
    if (i < 1 || j < 1 || j >= route.length - 1 || i >= route.length - 1)
      return;
    route.splice(j, 0, ...route.splice(i, 1));
    set({ ...form, route });
  }
  return (
    <div className="kg-two">
      <section className="kg-card">
        <h2>Sơ đồ xử lý</h2>
        <p>
          Đổi thứ tự các bước giữa bằng kéo thả hoặc dùng mũi tên. Thay đổi chỉ
          áp dụng với phiếu tạo sau khi lưu.
        </p>
        {form.route.map((s, i) => (
          <div
            className="kg-node"
            key={s}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              move(Number(e.dataTransfer.getData("text/plain")), i);
            }}
          >
            <GripVertical />
            <b>
              {i + 1}. {stages[s]}
            </b>
            <span className="kg-space" />
            {i > 0 && i < form.route.length - 1 && (
              <>
                <button
                  aria-label="Lên"
                  disabled={i === 1}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp />
                </button>
                <button
                  aria-label="Xuống"
                  disabled={i === form.route.length - 2}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown />
                </button>
                <button
                  className="kg-link"
                  onClick={() =>
                    set({ ...form, route: form.route.filter((x) => x !== s) })
                  }
                >
                  Bỏ
                </button>
              </>
            )}
          </div>
        ))}
        {[1, 2]
          .filter((i) => !form.route.includes(i))
          .map((i) => (
            <button
              key={i}
              className="kg-btn"
              onClick={() =>
                set({ ...form, route: [...form.route.slice(0, -1), i, 3] })
              }
            >
              <Plus />
              {stages[i]}
            </button>
          ))}
        <p>
          <GitBranch /> Phiếu khẩn ·{" "}
          {form.route
            .filter((x) => !form.fast || x !== 2)
            .map((x) => stages[x])
            .join(" → ")}
        </p>
      </section>
      <form
        className="kg-card kg-stack"
        onSubmit={(e) => {
          e.preventDefault();
          send({ kind: "flow", value: form });
        }}
      >
        <h2>Thiết lập quy trình</h2>
        <label>
          Tên quy trình
          <input
            required
            value={form.name}
            maxLength={100}
            onChange={(e) => set({ ...form, name: e.target.value })}
          />
        </label>
        <label>
          Thời hạn mặc định (ngày)
          <input
            type="number"
            min="1"
            max="31"
            required
            value={form.sla || ""}
            onChange={(e) => set({ ...form, sla: Number(e.target.value) })}
          />
        </label>
        <label className="kg-check">
          <input
            type="checkbox"
            checked={form.fast}
            onChange={(e) => set({ ...form, fast: e.target.checked })}
          />
          Phiếu khẩn bỏ qua bước thi công
        </label>
        <button className="kg-btn kg-mainbtn">
          {m.flows.some((f) => f.name === form.name)
            ? "Lưu phiên bản mới"
            : "Tạo quy trình"}
        </button>
      </form>
    </div>
  );
}
function Status({ j }: { j: Job }) {
  return (
    <mark
      className={
        late(j) ? "warn" : j.due === today && j.step !== 4 ? "gold" : ""
      }
    >
      {j.step === 4
        ? "Đã xong"
        : late(j)
          ? "Trễ " + (today - j.due) + " ngày"
          : j.due === today
            ? "Hôm nay"
            : j.due + "/12"}
    </mark>
  );
}
export function FlowDesk({ d }: { d: Desk }) {
  const { page, m, user, q, go, open } = d;
  const all = assigned(m, user),
    filter = q.get("filter"),
    scope = q.get("scope") || "assigned",
    stage = q.get("stage"),
    owner = q.get("owner"),
    flow = q.get("flow"),
    project = q.get("project");
  const team = people
    .map((p, i) => ({ ...p, i }))
    .filter((p) => canSee(user, p.i));
  const source = all.filter(
    (j) =>
      (!flow || flow === j.flow) &&
      (!project || project === j.project) &&
      (!owner || String(j.owner) === owner) &&
      fold([j.title, j.project, j.id, people[j.owner].name].join(" ")).includes(
        d.query,
      ),
  );
  const scopeJobs = source.filter((j) =>
    page === "mine"
      ? scope === "assigned"
        ? j.owner === user
        : scope === "by"
          ? j.by === user
          : j.watch.includes(user)
      : page === "approval"
        ? j.step !== 4 && needsApproval(j) && j.by !== user && j.owner !== user
        : page === "todo"
          ? j.owner === user && j.step !== 4
          : true,
  );
  const filtered = scopeJobs.filter((j) =>
    filter === "late"
      ? late(j)
      : filter === "today"
        ? j.step !== 4 && j.due === today
        : filter === "done"
          ? j.step === 4
          : filter === "open"
            ? j.step !== 4
            : true,
  );
  const openJobs = scopeJobs.filter((j) => j.step !== 4);
  const list = filtered
    .filter((j) => !stage || String(j.step) === stage)
    .sort((a, b) =>
      q.get("sort") === "title"
        ? a.title.localeCompare(b.title, "vi")
        : q.get("sort") === "round"
          ? b.round - a.round
          : a.due - b.due,
    );
  const start = Math.max(0, (Number(q.get("pg") || 1) - 1) * 20);
  const buckets = stages.map((_, i) => filtered.filter((j) => j.step === i));
  const max = Math.max(1, ...buckets.map((b) => b.length));
  const stats = (
    <Stats
      d={d}
      items={[
        ["Đang xử lý", openJobs.length, "Phiếu đang mở", "open"],
        [
          "Đến hạn hôm nay",
          openJobs.filter((j) => j.due === today).length,
          "Trước 17h · 28/12",
          "today",
        ],
        ["Quá hạn", openJobs.filter(late).length, "Cần ưu tiên", "late"],
        [
          "Đã nghiệm thu",
          scopeJobs.length - openJobs.length,
          "Đã đóng hồ sơ",
          "done",
        ],
      ]}
    />
  );
  const workload = (
    <section className="kg-card">
      <h2>Phân bổ công việc</h2>
      <p>Sức chứa mẫu · {m.capacity} việc mở / người</p>
      {team.map((p) => {
        const n = all.filter((j) => j.owner === p.i && j.step !== 4).length;
        return (
          <button
            className="kg-line"
            key={p.i}
            onClick={() =>
              go({
                page: "home",
                owner: String(p.i),
                stage: "",
                filter: "open",
                flow: "",
                pg: "",
              })
            }
          >
            <b>{p.name}</b>
            <progress max={Math.max(m.capacity, n)} value={n} />
            <mark className={n > m.capacity ? "warn" : ""}>
              {n}/{m.capacity} {n > m.capacity ? "· Quá tải" : ""}
            </mark>
          </button>
        );
      })}
    </section>
  );
  if (page === "team") return workload;
  if (page === "history")
    return (
      <section className="kg-card">
        <h2>Nhật ký quy trình</h2>
        {timeline(m, [
          ...source.map((j) => j.id),
          ...(manager(user) ? ["SET", "FLOW"] : []),
        ])}
      </section>
    );
  if (page === "settings")
    return (
      <section className="kg-card">
        <h2>Vận hành và tự động hóa</h2>
        <p>
          Việc mở mỗi người · {m.capacity}　/　Nhắc trước · {m.alert} ngày
        </p>
        <p>
          Cho phép phát sinh · {m.extra ? "Có" : "Không"}　/　Liên kết Goal ·{" "}
          {m.connect ? "Bật" : "Tắt"}
        </p>
        <button className="kg-btn kg-mainbtn" onClick={() => open("settings")}>
          Điều chỉnh thiết lập
        </button>
        <button className="kg-btn" onClick={() => d.tab("designer")}>
          Thiết kế các bước
        </button>
      </section>
    );
  if (page === "designer") return <Designer key={flow} d={d} />;
  if (page === "flows" || page === "library")
    return (
      <div className="kg-grid">
        {m.flows.map((f) => (
          <section className="kg-card" key={f.name}>
            <h2>{f.name}</h2>
            <p>{f.route.map((i) => stages[i]).join(" → ")}</p>
            <p>
              <Clock3 /> {f.sla} ngày ·{" "}
              {all.filter((j) => j.flow === f.name).length} nhiệm vụ
            </p>
            <div className="kg-tools">
              <button
                className="kg-btn"
                onClick={() => go({ page: "board", flow: f.name })}
              >
                Mở bảng
              </button>
              {manager(user) && (
                <button
                  className="kg-link"
                  onClick={() => go({ page: "designer", flow: f.name })}
                >
                  Chỉnh sơ đồ
                </button>
              )}
              <button
                className="kg-link"
                onClick={() => {
                  go({ flow: f.name }, true);
                  open("new", "job");
                }}
              >
                Dùng mẫu →
              </button>
            </div>
          </section>
        ))}
      </div>
    );
  if (page === "projects" && !project)
    return (
      <div className="kg-grid">
        {Array.from(new Set(source.map((j) => j.project))).map((id) => {
          const js = source.filter((j) => j.project === id);
          return (
            <button
              className="kg-card kg-project"
              key={id}
              onClick={() => go({ project: id })}
            >
              <small>{id}</small>
              <h2>{js.at(-1)?.title}</h2>
              <p>
                {js.length} hồ sơ · {js.filter((j) => !!j.extra).length} phát
                sinh · {js.filter(late).length} quá hạn
              </p>
              <span className="kg-link">
                Xem tiến trình <ChevronRight />
              </span>
            </button>
          );
        })}
        {!source.length && <Empty />}
      </div>
    );
  const chart = (
    <div className="kg-stages">
      {buckets.map((js, i) => {
        const delays = js.filter(late).length;
        return (
          <button
            key={i}
            aria-pressed={stage === String(i)}
            onClick={() =>
              go({ stage: stage === String(i) ? "" : String(i), pg: "" })
            }
          >
            <div className="kg-row">
              {stages[i]}
              <b>{js.length}</b>
            </div>
            <span className="kg-bar">
              <i style={{ width: (100 * delays) / max + "%" }} />
              <i style={{ width: (100 * (js.length - delays)) / max + "%" }} />
            </span>
            <small>
              {delays
                ? delays + " quá hạn"
                : js.length
                  ? i === 4
                    ? "Đã đóng"
                    : "Trong hạn"
                  : "Chưa có việc"}
            </small>
          </button>
        );
      })}
    </div>
  );
  const board = page === "board",
    bars = page === "gantt";
  function drop(id: string, to: number) {
    const j = all.find((x) => x.id === id);
    if (!j || j.step === to) return;
    if (next(j) === to) open(id, "next");
    else if (j.route[j.route.indexOf(j.step) - 1] === to) open(id, "back");
    else d.note("Chỉ được chuyển sang bước liền kề.");
  }
  return (
    <>
      {["home", "reports", "mine"].includes(page) && stats}
      <div className="kg-tools">
        {page === "mine" && (
          <select
            aria-label="Nhóm nhiệm vụ"
            value={scope}
            onChange={(e) => go({ scope: e.target.value, pg: "" })}
          >
            <option value="assigned">Được giao</option>
            <option value="by">Tôi tạo</option>
            <option value="watch">Tôi theo dõi</option>
          </select>
        )}
        <select
          aria-label="Quy trình"
          value={flow || ""}
          onChange={(e) => go({ flow: e.target.value, stage: "", pg: "" })}
        >
          <option value="">Tất cả quy trình</option>
          {m.flows.map((x) => (
            <option key={x.name}>{x.name}</option>
          ))}
        </select>
        {manager(user) && (
          <select
            aria-label="Người xử lý"
            value={owner || ""}
            onChange={(e) => go({ owner: e.target.value, pg: "" })}
          >
            <option value="">Cả nhóm</option>
            {team.map((p) => (
              <option key={p.i} value={p.i}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Ưu tiên"
          value={q.get("sort") || ""}
          onChange={(e) => go({ sort: e.target.value })}
        >
          <option value="">Hạn gần nhất</option>
          <option value="title">Tên nhiệm vụ</option>
          <option value="round">Số lần làm lại</option>
        </select>
        <button className="kg-link" onClick={() => d.tab(page)}>
          Bỏ lọc
        </button>
        <span className="kg-space" />
        <button
          className="kg-btn"
          onClick={() =>
            go({ page: board ? "home" : "board", stage: "", pg: "" })
          }
        >
          {board ? "Danh sách" : "Kanban"}
        </button>
      </div>
      {["home", "reports", "mine"].includes(page) && chart}
      {board ? (
        <div className="kg-board">
          {buckets.map((js, i) => (
            <div
              key={i}
              className="kg-lane"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                drop(e.dataTransfer.getData("text/plain"), i);
              }}
            >
              <h3>
                {stages[i]} · {js.length}
              </h3>
              {js.map((j) => (
                <button
                  key={j.id}
                  draggable={j.step !== 4}
                  onDragStart={(e) =>
                    e.dataTransfer.setData("text/plain", j.id)
                  }
                  className="kg-card"
                  onClick={() => open(j.id)}
                >
                  <small>{j.id}</small>
                  <b>{j.title}</b>
                  <span>{people[j.owner].name}</span>
                  <Status j={j} />
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : bars ? (
        <section className="kg-card">
          <h2>Lịch triển khai · Tháng 12</h2>
          <div className="kg-gantt">
            <span />
            {[1, 8, 15, 22, 31].map((x) => (
              <small key={x}>{x}/12</small>
            ))}
          </div>
          {list.map((j) => (
            <button className="kg-gantt" key={j.id} onClick={() => open(j.id)}>
              <span>{j.title}</span>
              <b style={{ gridColumn: "2/-1" }}>
                <i
                  style={{
                    marginLeft: ((j.start - 1) * 100) / 31 + "%",
                    width: ((j.due - j.start + 1) * 100) / 31 + "%",
                    background: late(j) ? "var(--red)" : "var(--sea)",
                  }}
                />
                {j.start}–{j.due}/12
              </b>
            </button>
          ))}
          {!list.length && <Empty />}
        </section>
      ) : page === "calendar" ? (
        <div className="kg-days">
          {Array.from({ length: 32 }, (_, i) => (
            <div key={i}>
              {i > 0 && (
                <>
                  <b>{i}/12</b>
                  {list
                    .filter((j) => j.due === i)
                    .map((j) => (
                      <button key={j.id} onClick={() => open(j.id)}>
                        {j.title}
                      </button>
                    ))}
                </>
              )}
            </div>
          ))}
        </div>
      ) : (
        <section className="kg-card kg-list">
          <div className="kg-row">
            <h2>
              {project || stages[Number(stage ?? -1)] || "Danh sách nhiệm vụ"} ·{" "}
              {list.length}
            </h2>
            <small>
              {page === "approval"
                ? "Chỉ các phiếu bạn có thể duyệt"
                : "Hạn xử lý · 17h"}
            </small>
          </div>
          {list.length ? (
            <Columns
              key={user + page}
              account={user + ".workflow"}
              labels={[
                "Nhiệm vụ",
                "Giai đoạn",
                "Phụ trách",
                "Checklist",
                "Hạn xử lý",
                "Chi tiết",
              ]}
            >
              <thead>
                <tr>
                  <th>Nhiệm vụ · Công trình</th>
                  <th>Giai đoạn</th>
                  <th>Phụ trách</th>
                  <th>Checklist</th>
                  <th>Hạn xử lý</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.slice(start, start + 20).map((j) => (
                  <tr key={j.id} onClick={() => open(j.id)}>
                    <td>
                      <button className="kg-entry">{j.title}</button>
                      <small>
                        {j.id} · {j.flow}
                        {j.round > 1 ? " · Lần " + j.round : ""}
                        {j.extra ? " · Phát sinh" : ""}
                      </small>
                    </td>
                    <td>{stages[j.step]}</td>
                    <td>{people[j.owner].name}</td>
                    <td>
                      {j.done.length}/{j.checks.length}
                    </td>
                    <td>
                      <Status j={j} />
                    </td>
                    <td>
                      <ChevronRight />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Columns>
          ) : (
            <Empty />
          )}
          <Pager d={d} n={list.length} />
        </section>
      )}
      {page === "projects" && (
        <section className="kg-card">
          <h2>Nhật ký công trình</h2>
          {timeline(
            m,
            source.map((j) => j.id),
          )}
        </section>
      )}
      {page === "reports" && (
        <div className="kg-two">
          {workload}
          <section className="kg-card">
            <h2>Thời hạn và làm lại</h2>
            {m.flows.map((f) => {
              const js = source.filter((j) => j.flow === f.name);
              return (
                <button
                  key={f.name}
                  className="kg-line"
                  onClick={() => go({ page: "home", flow: f.name })}
                >
                  <b>{f.name}</b>
                  <span>
                    {js.reduce((s, j) => s + Math.max(0, j.round - 1), 0)} lần
                    sửa ·{" "}
                    {js.filter(late).reduce((s, j) => s + today - j.due, 0)}{" "}
                    ngày trễ
                  </span>
                </button>
              );
            })}
          </section>
        </div>
      )}
    </>
  );
}

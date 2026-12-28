import { OrderBoard } from "./Kanban";
import { useState } from "react";
import {
  Boxes,
  CheckCircle2,
  Clock3,
  ArrowRight,
  FileCheck2,
  Plus,
  ChevronRight,
} from "lucide-react";
import { dateVN, cash } from "../logic/model";
import {
  actors,
  advances,
  roles,
  stages,
  late,
  pending,
  type Stage,
} from "./logic/model";
import {
  useDesk,
  OrderLine,
  Field,
  read,
  Pill,
  Find,
  Empty,
  Tabs,
  Bar,
} from "./shared";
const steps = Object.keys(stages) as Stage[];
const tabs = ["Bảng tiến độ", "Danh sách", "Việc cần xử lý", "Sơ đồ bàn giao"];
export function Orders() {
  const { s, v, today, admin, nav, hit, show } = useDesk();
  const [person, pick] = useState(""),
    [stage, choose] = useState("");
  const orders = s.orders.filter((o) => admin || o.sale === v.role);
  const sets = [
    orders,
    orders.filter(pending),
    orders.filter((o) => late(o, today)),
    orders.filter((o) => o.stage === "done"),
  ];
  const list = sets[Number(v.metric)].filter(
    (o) =>
      (!person || actors[o.stage] === person) &&
      (!stage || stage === o.stage) &&
      hit(
        [
          o.name,
          o.id,
          o.doc,
          o.quote,
          stages[o.stage],
          roles[actors[o.stage]],
        ].join(" "),
      ),
  );
  const tasks = s.runs
    .flatMap((r) => r.results.map((x, index) => ({ r, x, index })))
    .filter(
      ({ x, r }) =>
        !x.done &&
        !x.error &&
        list.some((o) => o.id === r.source) &&
        (!person || x.recipient === roles[person as keyof typeof roles]),
    );
  const panel = v.unit || tabs[0];
  return (
    <>
      <Tabs items={tabs} />
      <div className="wf-metrics">
        {[Boxes, Clock3, FileCheck2, CheckCircle2].map((Icon, i) => (
          <button
            key={i}
            aria-pressed={Number(v.metric) === i}
            onClick={() => {
              pick("");
              choose("");
              nav({ metric: i ? String(i) : "", q: "" });
            }}
          >
            <Icon size={18} />
            <span>
              {["Tất cả phiếu", "Đang xử lý", "Quá hạn", "Hoàn thành"][i]}
            </span>
            <strong>{sets[i].length}</strong>
          </button>
        ))}
      </div>
      <section className="wf-card wf-flush">
        <div className="ts-tools">
          <Find text="Tìm đơn, mã phiếu, báo giá" />
          <select
            className="ts-select"
            aria-label="Bộ phận giữ việc"
            value={person}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">Mọi bộ phận</option>
            {Object.entries(roles).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <select
            className="ts-select"
            aria-label="Lọc bước"
            value={stage}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Mọi bước</option>
            {steps.map((id) => (
              <option key={id} value={id}>
                {stages[id]}
              </option>
            ))}
          </select>
          <b>{list.length} phiếu</b>
          <button
            className="wf-link"
            onClick={() => {
              pick("");
              choose("");
              nav({ metric: "", q: "" });
            }}
          >
            Bỏ lọc
          </button>
        </div>
        {panel === tabs[1] ? (
          list.map((o) => <OrderLine key={o.id} o={o} />)
        ) : panel === tabs[2] ? (
          <>
            {list.filter(pending).map((o) => (
              <OrderLine key={o.id} o={o} />
            ))}
            {admin && (
              <div className="wf-pad">
                <h3>Hộp việc tự động · {tasks.length}</h3>
                {tasks.map(({ r, x, index }) => (
                  <button
                    className="wf-line"
                    key={r.id + index}
                    onClick={() => show(r.source)}
                  >
                    <span className="wf-grow">
                      <b>
                        {x.label} · {x.recipient}
                      </b>
                      <small>{x.body}</small>
                    </span>
                    <ChevronRight size={16} />
                  </button>
                ))}
              </div>
            )}
            {!list.some(pending) && !tasks.length && (
              <Empty>Đã xử lý hết việc trong phạm vi này.</Empty>
            )}
          </>
        ) : panel === tabs[3] ? (
          <div className="wf-pad wf-stack">
            {steps.map((step, i) => {
              const group = list.filter((o) => o.stage === step);
              return (
                <button
                  key={step}
                  className="wf-line"
                  onClick={() => {
                    choose(step);
                    nav({ unit: tabs[1] });
                  }}
                >
                  <Pill tone={step === "failed" ? "red" : "blue"}>
                    {step === "failed" ? "Rẽ nhánh" : String(i + 1)}
                  </Pill>
                  <span className="wf-grow">
                    <b>
                      {stages[step]} · {roles[actors[step]]}
                    </b>
                    <small>{advances[step]}</small>
                  </span>
                  <b>{group.length} phiếu</b>
                  <ArrowRight size={16} />
                </button>
              );
            })}
          </div>
        ) : (
          <OrderBoard key={v.role} orders={list} />
        )}
        {!list.length && panel !== tabs[2] && <Empty />}
      </section>
    </>
  );
}
function Create() {
  const { b, today, save } = useDesk();
  const [quote, set] = useState(b.tasks[0]?.id ?? "");
  const task = b.tasks.find((t) => t.id === quote);
  return (
    <form
      className="wf-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        if (!task) return;
        save(
          {
            kind: "order",
            data: {
              name: read(f, "name"),
              quote: quote + " · v" + read(f, "version"),
              doc: read(f, "doc"),
              sale: task.sales,
              due: read(f, "due"),
              qty: Number(read(f, "qty")),
              total: Number(read(f, "total")),
              brand: read(f, "brand"),
              dealer: read(f, "dealer"),
              showroom: read(f, "showroom"),
            },
          },
          false,
          "sale",
        );
      }}
    >
      <Pill tone="blue">Lập phiếu · Vai Kinh doanh</Pill>
      <Field label="Báo giá nguồn">
        <select required value={quote} onChange={(e) => set(e.target.value)}>
          {b.tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.id} · {t.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Tên phiếu">
        <input
          key={quote}
          name="name"
          required
          maxLength={96}
          defaultValue={task?.name}
        />
      </Field>
      <div className="wf-two">
        {[
          ["version", "Phiên bản báo giá"],
          ["qty", "Tổng số lượng"],
          ["total", "Giá trị gồm VAT (đ)"],
        ].map(([k, x]) => (
          <Field key={k} label={x}>
            <input
              type="number"
              min="1"
              max="1000000000000"
              name={k}
              required
              defaultValue={k === "version" ? 1 : undefined}
            />
          </Field>
        ))}
        <Field label="Hạn bàn giao">
          <input name="due" type="date" required min={today} />
        </Field>
      </div>
      <Field label="Mã chứng từ đơn đặt hàng">
        <input name="doc" required maxLength={50} />
      </Field>
      {["showroom", "brand", "dealer"].map((k, i) => (
        <Field key={k} label={["Showroom", "Thương hiệu", "Đại lý"][i]}>
          <select name={k}>
            {[
              ["Đông", "Tây"],
              ["Dòng A", "Dòng B"],
              ["Đại lý A", "Đại lý B"],
            ][i].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
      ))}
      <div className="ts-actions">
        <button className="ts-btn ts-main" disabled={!task}>
          Lưu phiếu
        </button>
      </div>
    </form>
  );
}
export function OrderPanel({ taskDraft = "" }: { taskDraft?: string }) {
  const { s, v, admin, manager, today, save, who, nav, show } = useDesk();
  const [actor, as] = useState(""),
    [note, reason] = useState(""),
    [qty, quantity] = useState(1);
  if (v.view === "new" && manager) return <Create />;
  const o = s.orders.find(
    (x) => x.id === v.view && (admin || x.sale === v.role),
  );
  if (!o) return <Empty>Không tìm thấy phiếu trong phạm vi được xem.</Empty>;
  const id = o.id,
    expected = actors[o.stage],
    current = actor || expected;
  const quick =
    v.quick === "yes" &&
    (manager || (o.sale === v.role && expected === "sale")) &&
    pending(o) &&
    !o.steps.some((t) => !t.done);
  const queue = s.runs.filter((r) => r.source === o.id),
    left = o.qty - o.delivered,
    closed = s.closed.includes(today.slice(0, 7));
  if (quick) {
    const to = steps[steps.indexOf(o.stage) + 1];
    return (
      <form
        className="wf-stack"
        onSubmit={(e) => {
          e.preventDefault();
          save({ kind: "next", id, qty }, false, expected);
        }}
      >
        <small>
          {id} · Vai thử {roles[expected]}
        </small>
        <h2>{o.name}</h2>
        <div className="w3-callout">
          <b>
            {stages[o.stage]} →{" "}
            {o.stage === "delivery" && qty < left
              ? "Giao tiếp đợt sau"
              : stages[to]}
          </b>
          <p>
            {o.quote} · {cash(o.total)}
          </p>
        </div>
        {o.stage === "delivery" && (
          <Field label={"Số giao đợt này · Còn " + left}>
            <input
              type="number"
              min={1}
              max={left}
              required
              value={qty || ""}
              onChange={(e) => quantity(Number(e.target.value))}
            />
          </Field>
        )}
        {o.stage === "debt" && (
          <p>
            Kế toán cần kiểm tra công nợ trước khi chuyển cho Kho. Thao tác này
            chưa xuất hàng.
          </p>
        )}
        {o.stage === "warehouse" && (
          <p>
            Đối chiếu phiếu xuất và số lượng trước khi xác nhận giao cho đơn vị
            vận chuyển.
          </p>
        )}
        {o.stage === "review" && (
          <p>
            {closed
              ? "Kỳ hiện tại đã khóa."
              : "Đã giao " +
                o.delivered +
                "/" +
                o.qty +
                ". Duyệt sẽ ghi doanh số trong kỳ."}
          </p>
        )}
        <button
          className="ts-btn ts-main"
          disabled={o.stage === "review" && closed}
        >
          {advances[o.stage]} <ArrowRight size={16} />
        </button>
        <button
          className="ts-btn"
          type="button"
          onClick={() => nav({ view: id })}
        >
          Xem đầy đủ hồ sơ
        </button>
      </form>
    );
  }
  return (
    <>
      <div>
        <small>
          {id}　·　{who(o.sale)}
        </small>
        <h2>{o.name}</h2>
        <button
          type="button"
          className="ts-btn"
          onClick={() =>
            nav({
              tab: "projects",
              unit: id,
              q: "",
              view: "",
              metric: "",
            })
          }
        >
          Hồ sơ công trình <ChevronRight size={16} />
        </button>
        <div className="ts-between">
          <b>{cash(o.total)}</b>
          <Pill tone={late(o, today) ? "red" : "blue"}>
            {stages[o.stage]} · {dateVN(o.due)}
          </Pill>
        </div>
      </div>
      <section className="wf-card">
        <b>
          Đã giao {o.delivered} / {o.qty}
        </b>
        <Bar p={(o.delivered * 100) / o.qty} />
        <p>
          {o.quote}　·　{o.doc}
        </p>
        <small>
          {o.showroom}　·　{o.brand}　·　{o.dealer}
        </small>
      </section>
      {pending(o) && (
        <section className="wf-card wf-stack">
          <h3>
            Đang chờ {roles[expected]} · {advances[o.stage]}
          </h3>
          {!manager && expected === "sale" && v.role === o.sale ? (
            <button
              className="ts-btn ts-main"
              disabled={o.steps.some((x) => !x.done)}
              onClick={() => nav({ view: id, quick: "yes" })}
            >
              {advances[o.stage]}
            </button>
          ) : manager ? (
            <>
              <Field label="Thử vai xử lý trên máy">
                <select value={current} onChange={(e) => as(e.target.value)}>
                  {Object.entries(roles).map(([k, x]) => (
                    <option value={k} key={k}>
                      {x}
                    </option>
                  ))}
                </select>
              </Field>
              {current !== expected ? (
                <p role="status">Vai này không được xử lý bước hiện tại.</p>
              ) : (
                <>
                  {o.stage === "delivery" && (
                    <Field label={"Số giao đợt này · Còn " + left}>
                      <input
                        type="number"
                        min="1"
                        max={left}
                        value={qty}
                        onChange={(e) => quantity(Number(e.target.value))}
                      />
                    </Field>
                  )}
                  {o.stage === "review" && closed && (
                    <p>Kỳ hiện tại đã khóa.</p>
                  )}
                  <button
                    className="ts-btn ts-main"
                    disabled={
                      o.steps.some((t) => !t.done) ||
                      (o.stage === "review" && closed)
                    }
                    onClick={() => {
                      save({ kind: "next", id, qty }, true, current);
                      quantity(1);
                      as("");
                      reason("");
                    }}
                  >
                    {advances[o.stage]}
                    <ArrowRight size={15} />
                  </button>
                  {[
                    "intake",
                    "factory",
                    "request",
                    "debt",
                    "warehouse",
                  ].includes(o.stage) && (
                    <details>
                      <summary>Trả về hoặc kết thúc thất bại</summary>
                      <Field label="Lý do bắt buộc">
                        <input
                          maxLength={160}
                          value={note}
                          onChange={(e) => reason(e.target.value)}
                        />
                      </Field>
                      <div className="ts-row">
                        {o.stage !== "intake" && (
                          <button
                            className="ts-btn"
                            disabled={!note.trim()}
                            onClick={() => {
                              save({ kind: "reject", id, note }, true, current);
                              as("");
                              reason("");
                            }}
                          >
                            Trả về đầu
                          </button>
                        )}
                        <button
                          className="ts-btn"
                          disabled={!note.trim()}
                          onClick={() =>
                            save({ kind: "fail", id, note }, true, current)
                          }
                        >
                          Ghi thất bại
                        </button>
                      </div>
                    </details>
                  )}
                </>
              )}
            </>
          ) : (
            <p>Vai trò hiện tại chỉ xem tiến độ.</p>
          )}
          <h3>Việc con phải hoàn tất trước khi chuyển</h3>
          {o.steps.map((t) => (
            <label className="wf-choice" key={t.name}>
              <input
                type="checkbox"
                checked={t.done}
                disabled={!manager || current !== expected}
                onChange={() =>
                  save({ kind: "sub", id, name: t.name }, true, current)
                }
              />
              {t.name}
            </label>
          ))}
          {manager && current === expected && (
            <form
              className="ts-row"
              onSubmit={(e) => {
                e.preventDefault();
                const name = read(new FormData(e.currentTarget), "task");
                if (!name || o.steps.some((t) => t.name === name)) return;
                save({ kind: "sub", id, name }, true, current);
                e.currentTarget.reset();
              }}
            >
              <input
                name="task"
                defaultValue={taskDraft}
                className="wf-input wf-grow"
                required
                aria-label="Tên việc con"
                maxLength={96}
                placeholder="Thêm việc con…"
              />
              <button className="ts-btn" aria-label="Thêm việc con">
                <Plus size={16} />
              </button>
            </form>
          )}
        </section>
      )}
      {o.posted && (
        <section className="wf-card wf-stack">
          <Pill tone="green">Đã duyệt · {dateVN(o.posted)}</Pill>
          <b>
            Còn lại {cash(o.total - o.returns.reduce((v, t) => v + t.value, 0))}
          </b>
          <button
            className="wf-link"
            onClick={() =>
              nav({
                tab: "goals",
                view: "",
                unit: "",
                metric: "",
                q: "",
                period: o.posted!.slice(0, 7),
              })
            }
          >
            Xem mục tiêu kỳ ghi nhận <ArrowRight size={14} />
          </button>
          {manager && !closed && (
            <details>
              <summary>Duyệt trả hàng trong kỳ hiện tại</summary>
              <form
                className="wf-stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  save({
                    kind: "return",
                    id,
                    value: Number(read(f, "amount")),
                    note: read(f, "note"),
                  });
                }}
              >
                <Field label="Giá trị trả (đ)">
                  <input
                    required
                    name="amount"
                    type="number"
                    min="1"
                    max={o.total}
                  />
                </Field>
                <Field label="Lý do">
                  <input required name="note" maxLength={130} />
                </Field>
                <button className="ts-btn">Quản lý duyệt trả</button>
              </form>
            </details>
          )}
        </section>
      )}
      {admin && queue.length > 0 && (
        <section>
          <h3>Hoạt động tự động</h3>
          {queue.map((r) => (
            <div className="wf-log" key={r.id}>
              <b>
                {r.name} · v{r.version}
              </b>
              <small>
                {r.status} {r.reason}
              </small>
              {r.results.map((x, i) => (
                <div key={i}>
                  <p>{x.body}</p>
                  {x.done ? (
                    <Pill tone="green">Đã xử lý</Pill>
                  ) : manager && !x.error ? (
                    <button
                      className="ts-btn"
                      onClick={() =>
                        save({ kind: "complete", id: r.id, index: i }, true)
                      }
                    >
                      Xong · {x.label}
                    </button>
                  ) : null}
                </div>
              ))}
              {manager && r.status === "Thất bại" && (
                <button
                  className="ts-btn"
                  onClick={() => save({ kind: "retry", id: r.id }, true)}
                >
                  Thử lại bước lỗi
                </button>
              )}
            </div>
          ))}
        </section>
      )}
      <h3>Lịch sử phiếu</h3>
      {o.trail.map((t, i) => (
        <div className="wf-log" key={i}>
          <small>
            {dateVN(t.on)} · {who(t.by)}
          </small>
          <b>{t.note}</b>
        </div>
      ))}
      {v.tab === "goals" && (
        <button className="wf-link" onClick={() => show("")}>
          Đóng hồ sơ
        </button>
      )}
    </>
  );
}

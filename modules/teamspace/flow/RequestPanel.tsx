import { Dispatch } from "./Dispatch";
import {route} from "./logic/proposals";
import { useState } from "react";
import { ArrowRight, Check, CheckCircle2, FilePlus2, Plus } from "lucide-react";
import { cash, dateVN, units } from "../logic/model";
import { Field, Empty, Find, Pill, read, useDesk } from "./shared";
import {
  reviewer,
  requestPath,
  categories,
  approvers,
  type Job,
  type PlanAction,
  type RequestItem,
} from "./logic/plan";
import { simple } from "./Kanban";

export type ActionProps = {
  run: (a: PlanAction) => void;
  jobs: Job[];
  list: RequestItem[];
  dirty: () => void;
};
const states = {
  draft: "Nháp",
  sent: "Đang chờ",
  returned: "Cần bổ sung",
  done: "Đã duyệt",
  refused: "Đã từ chối",
};
function stage(r: RequestItem) {
  const next = reviewer(r);
  return next ? "Chờ " + approvers[next] : states[r.status];
}
function Source({ id = "" }: { id?: string }) {
  const { b, s, admin, v } = useDesk();
  const docs = [
    ...b.tasks.filter((t) => admin || [t.tech, t.sales].includes(v.role)),
    ...s.orders.filter((o) => admin || o.sale === v.role),
  ];
  return (
    <Field label="Gắn với hồ sơ (tùy chọn)">
      <select name="source" defaultValue={id}>
        <option value="">Không gắn hồ sơ</option>
        {docs.map((d) => (
          <option key={d.id} value={d.id}>
            {d.id} · {d.name}
          </option>
        ))}
      </select>
    </Field>
  );
}
function RecordLink({ id, list }: { id: string; list: RequestItem[] }) {
  const { b, s, admin, v, nav } = useDesk();
  const tab = list.some((x) => x.id === id)
    ? "requests"
    : b.tasks.some(
          (x) => x.id === id && (admin || [x.tech, x.sales].includes(v.role)),
        )
      ? "board"
      : s.orders.some((x) => x.id === id && (admin || x.sale === v.role))
        ? "orders"
        : "";
  return tab ? (
    <button
      className="wf-link"
      onClick={() => nav({ tab, view: id, q: "", unit: "", metric: "" })}
    >
      Mở hồ sơ {id} <ArrowRight size={15} />
    </button>
  ) : null;
}
function Trail({ items }: { items: Job["trail"] }) {
  const { who } = useDesk();
  return (
    <section className="wf-card wf-stack">
      <h3>Lịch sử</h3>
      {items.map((t, i) => (
        <div key={i}>
          <small>
            {dateVN(t.on)} · {approvers[t.by] || who(t.by)}
          </small>
          <p>{t.text}</p>
        </div>
      ))}
    </section>
  );
}
function Path({ sum, current, steps }: { sum: number; current: number; steps?:string[] }) {
  return (
    <div className="w3-callout">
      <b>Đường đi của phiếu</b>
      <ol className="w3-path">
        {(steps??requestPath(sum)).map((k, i) => (
          <li key={k} aria-current={current === i ? "step" : undefined}>
            {i < current ? <Check size={16} /> : i + 1} {approvers[k]}
          </li>
        ))}
      </ol>
      <small>
        Từ 5 triệu đồng cần thêm Kế toán và Giám đốc duyệt. Duyệt xong sẽ tạo
        một việc theo dõi cho người gửi, chưa chi tiền.
      </small>
    </div>
  );
}
export function Requests({ list }: ActionProps) {
  const { v, nav, b, hit, who } = useDesk();
  const staff = b.staff.filter((p) => p.phase === 2);
  const create = staff.some((p) => p.id === v.role),
    all = list.filter((r) =>
      hit([r.id, r.title, r.category, r.source, who(r.createdBy)].join(" ")),
    );
  const filters: [string, string, RequestItem[]][] = [
    ["", "Tất cả", all],
    ["pending", "Chờ tôi duyệt", all.filter((r) => reviewer(r) === v.role)],
    [
      "sent",
      "Tôi gửi đi",
      all.filter((r) => r.createdBy === v.role && r.status !== "draft"),
    ],
    ["draft", "Nháp", all.filter((r) => r.status === "draft")],
    [
      "follow",
      "Theo dõi",
      all.filter(
        (r) =>
          r.status !== "draft" &&
          reviewer(r) !== v.role &&
          r.trail.some((x) => x.by === v.role),
      ),
    ],
  ];
  const rows = (filters.find((x) => x[0] === v.unit) || filters[0])[2];
  return (
    <>
      <div className="w3-title">
        <div>
          <h1>Đề xuất và phê duyệt</h1>
          <p>
            {create
              ? "Lưu nháp, gửi đề xuất và theo dõi kết quả."
              : "Mở từng phiếu để duyệt, yêu cầu bổ sung hoặc từ chối."}
          </p>
        </div>
        {create ? (
          <button
            className="ts-btn ts-main"
            onClick={() => nav({ view: "new" })}
          >
            <Plus size={16} />
            Tạo đề xuất
          </button>
        ) : (
          staff[0] && (
            <button
              className="ts-btn"
              onClick={() =>
                nav({ role: staff[0].id, view: "new", unit: "", q: "" })
              }
            >
              <FilePlus2 size={16} />
              Thử tạo với vai nhân viên
            </button>
          )
        )}
      </div>
      <div className="w3-status">
        {filters
          .filter((f) => create || !["draft", "sent"].includes(f[0]))
          .map(([id, label, items]) => (
            <button
              key={id}
              aria-pressed={v.unit === id}
              onClick={() => nav({ unit: id })}
            >
              {label} <b>{items.length}</b>
            </button>
          ))}
      </div>
      <section className="wf-card wf-flush">
        <div className="ts-tools">
          <Find text="Tìm phiếu, người gửi, mã hồ sơ" />
          <small>{rows.length} phiếu</small>
        </div>
        {rows.map((r) => (
          <button
            className="wf-line w3-row"
            key={r.id}
            onClick={() => nav({ view: r.id })}
          >
            <span className="wf-grow">
              <small>
                {r.id} · {r.category} · {who(r.createdBy)}
              </small>
              <b>{r.title}</b>
            </span>
            <strong>{cash(r.amount)}</strong>
            <Pill
              tone={
                r.status === "done"
                  ? "green"
                  : r.status === "refused"
                    ? "red"
                    : "blue"
              }
            >
              {stage(r)}
            </Pill>
            <ArrowRight size={16} />
          </button>
        ))}
        {!rows.length && (
          <Empty>
            {v.q
              ? "Không có kết quả. Thử tìm theo mã phiếu."
              : v.unit === "pending"
                ? "Đã xử lý hết phiếu đến lượt bạn."
                : "Chưa có phiếu trong nhóm này."}
          </Empty>
        )}
      </section>
    </>
  );
}
export function RequestPanel({ run, list, jobs }: ActionProps) {
  const { v, b, who, nav } = useDesk();
  const r = list.find((x) => x.id === v.view);
  const [amount, sum] = useState(r ? String(r.amount) : "");
  const [note, write] = useState("");
  const employee = b.staff.some((p) => p.id === v.role && p.phase === 2);
  if(r?.detail) return <section className="wf-stack"><small>{r.id} · {r.detail.group}</small><h2>{r.title}</h2><strong>{cash(r.amount)} · {stage(r)}</strong><p>{r.note}</p><Path sum={r.amount} current={r.stage} steps={route(r)}/><a className="ts-btn ts-main" href={(location.pathname.endsWith(".html")?"people.html":"/people")+"?tab=proposals&"+(Object.hasOwn(approvers,v.role)?"seat":"role")+"="+encodeURIComponent(v.role)+"&proposal="+encodeURIComponent(r.id)}>Mở phiếu đầy đủ và xử lý</a><Trail items={r.trail}/></section>;
  if (
    employee &&
    (v.view === "new" ||
      (r && ["draft", "returned"].includes(r.status) && v.role === r.createdBy))
  ) {
    return (
      <form
        className="wf-stack"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          run({
            kind: "request",
            id: r?.id,
            title: read(f, "title"),
            category: read(f, "category") as RequestItem["category"],
            note: read(f, "note"),
            source: read(f, "source"),
            amount: Number(amount),
            draft:
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                "value",
              ) === "draft",
          });
        }}
      >
        {r?.status === "returned" && (
          <p className="w3-callout">{r.trail[0].text}</p>
        )}
        <Field label="Loại đề xuất">
          <select name="category" defaultValue={r?.category || "Mua sắm"}>
            {categories.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
        <Field label="Tên đề xuất">
          <input
            name="title"
            defaultValue={r?.title}
            placeholder="Ví dụ mua thước đo"
            maxLength={96}
            required
          />
        </Field>
        <Field label="Số tiền đề nghị (đồng)">
          <input
            inputMode="numeric"
            placeholder="Nhập số tiền bằng đồng"
            value={amount ? Number(amount).toLocaleString("vi-VN") : ""}
            onChange={(e) =>
              /^[\d.\s]*$/.test(e.target.value) &&
              sum(e.target.value.replace(/\D/g, "").slice(0, 15))
            }
          />
        </Field>
        <Field label="Nội dung">
          <textarea
            name="note"
            rows={3}
            maxLength={300}
            defaultValue={r?.note}
            placeholder="Nêu nhu cầu hoặc nội dung cần duyệt"
          />
        </Field>
        <Source id={r?.source} />
        <Path sum={Number(amount)} current={-1} />
        <div className="ts-actions">
          <button className="ts-btn ts-main" value="send">
            Gửi duyệt <ArrowRight size={16} />
          </button>
          <button className="ts-btn" value="draft">
            Lưu nháp
          </button>
        </div>
        {r && <Trail items={r.trail} />}
      </form>
    );
  }
  if (!r) return <Empty>Phiếu không thuộc phạm vi của bạn.</Empty>;
  const job = jobs.find((j) => j.source === r.id);
  return (
    <>
      <small>
        {r.id} · {r.category} · {who(r.createdBy)}
      </small>
      <h2>{r.title}</h2>
      <div className="ts-between">
        <b>{cash(r.amount)}</b>
        <Pill>{stage(r)}</Pill>
      </div>
      <p>{r.note}</p>
      <RecordLink id={r.source} list={list} />
      <Path sum={r.amount} current={r.stage} />
      {reviewer(r) === v.role && (
        <>
          <button
            className="ts-btn ts-main"
            onClick={() => run({ kind: "approve", id: r.id })}
          >
            <CheckCircle2 size={16} />
            Duyệt đề xuất
          </button>
          <details>
            <summary>Yêu cầu bổ sung hoặc từ chối</summary>
            <Field label="Lý do">
              <textarea
                value={note}
                onChange={(e) => write(e.target.value)}
                maxLength={260}
              />
            </Field>
            <div className="ts-row">
              <button
                className="ts-btn"
                disabled={!note.trim()}
                onClick={() => run({ kind: "return", id: r.id, note })}
              >
                Yêu cầu bổ sung
              </button>
              <button
                className="ts-btn"
                disabled={!note.trim()}
                onClick={() => run({ kind: "refuse", id: r.id, note })}
              >
                Từ chối
              </button>
            </div>
          </details>
        </>
      )}
      {job && (
        <button
          className="wf-link"
          onClick={() =>
            nav({ tab: "work", view: job.id, unit: "", metric: "", q: "" })
          }
        >
          Xem việc {job.id} · {simple[job.stage]} <ArrowRight size={16} />
        </button>
      )}
      <Trail items={r.trail} />
    </>
  );
}
export function JobPanel({ jobs, run, list }: ActionProps) {
  const { v, b, who, manager, today } = useDesk();
  const staff = b.staff.filter(
    (p) => p.phase === 2 && (manager || p.id === v.role),
  );
  const [note, write] = useState("");
  if (v.view === "new" && v.unit === "dispatch") return manager ? <Dispatch jobs={jobs} run={run} /> : <Empty>Chỉ Quản lý được điều phối nhân lực.</Empty>;
  if (v.view === "new" && staff.length) {
    const options = staff.map((p) => (
      <option key={p.id} value={p.id}>
        {p.name} · {units[p.org]}
      </option>
    ));
    return (
      <form
        className="wf-stack"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          run({
            kind: "job",
            title: read(f, "title"),
            project: read(f, "project"),
            owner: read(f, "owner"),
            watcher: read(f, "watcher"),
            repeat: read(f, "repeat") as Job["repeat"],
            source: read(f, "source"),
            due: read(f, "due"),
          });
        }}
      >
        <Field label="Tên công việc">
          <input
            required
            name="title"
            placeholder="Ví dụ kiểm tra bản vẽ"
            maxLength={96}
          />
        </Field>
        <Field label="Người phụ trách">
          <select name="owner">{options}</select>
        </Field>
        <Field label="Hạn hoàn thành">
          <input
            type="date"
            name="due"
            required
            defaultValue={today}
            min={today}
          />
        </Field>
        <Field label="Dự án · Chọn hoặc nhập tên mới">
          <input
            list="w3-projects"
            name="project"
            required
            maxLength={96}
            defaultValue="Việc chung"
          />
          <datalist id="w3-projects">
            {[...new Set(jobs.map((j) => j.project))].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </datalist>
        </Field>
        <details>
          <summary>Liên kết hồ sơ, việc lặp và người theo dõi</summary>
          <Source />
          <Field label="Lặp sau khi hoàn tất">
            <select name="repeat">
              <option value="none">Không lặp</option>
              <option value="week">Hằng tuần</option>
              <option value="month">Hằng tháng</option>
            </select>
          </Field>
          {manager && (
            <Field label="Người theo dõi">
              <select name="watcher">
                <option value="">Không chọn</option>
                {options}
              </select>
            </Field>
          )}
        </details>
        <button className="ts-btn ts-main">Tạo công việc</button>
      </form>
    );
  }
  const j = jobs.find((x) => x.id === v.view);
  if (!j) return <Empty>Không có việc hoặc bạn chưa được giao.</Empty>;
  return (
    <>
      <small>
        {j.id} · {j.project}
      </small>
      <h2>{j.title}</h2>
      <div className="w3-callout">
        <b>
          {simple[j.stage]} · {who(j.owner)}
        </b>
        <p>
          Hạn {dateVN(j.due)} ·{" "}
          {j.repeat === "none"
            ? "Không lặp"
            : j.repeat === "week"
              ? "Hằng tuần"
              : "Hằng tháng"}
        </p>
        {j.slot && <p>{j.slot.start}–{j.slot.end} · {j.slot.skill || "Không yêu cầu kỹ năng riêng"}</p>}
        {j.watcher && <small>Theo dõi · {who(j.watcher)}</small>}
      </div>
      {manager && j.slot && j.stage < 2 && j.due >= today && <details>
        <summary>Tìm người thay thế</summary>
        <Dispatch jobs={jobs} run={run} job={j} />
      </details>}
      <RecordLink id={j.source} list={list} />
      {j.stage < 3 && (manager || (j.owner === v.role && j.stage < 2)) && (
        <button
          className="ts-btn ts-main"
          onClick={() => run({ kind: "step", id: j.id, stage: j.stage + 1 })}
        >
          {["Bắt đầu", "Trình duyệt", "Xác nhận hoàn thành"][j.stage]}{" "}
          <ArrowRight size={16} />
        </button>
      )}
      {j.stage === 2 && manager && (
        <details>
          <summary>Yêu cầu làm lại</summary>
          <Field label="Lý do trả việc">
            <input
              maxLength={260}
              value={note}
              onChange={(e) => write(e.target.value)}
            />
          </Field>
          <button
            className="ts-btn"
            disabled={!note.trim()}
            onClick={() => run({ kind: "rework", id: j.id, note })}
          >
            Trả cho người thực hiện
          </button>
        </details>
      )}
      <Trail items={j.trail} />
    </>
  );
}

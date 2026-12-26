import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowRight,
  GripVertical,
  GitBranch,
  Boxes,
  Play,
  Plus,
  Trash2,
  CheckCheck,
  Pause,
  BookOpen,
  History,
  Zap,
} from "lucide-react";
import { dateVN } from "../logic/model";
import {
  type Rule,
  actors,
  roles,
  effects,
  live,
  stages,
  preview,
  templates,
} from "./logic/model";
import { Empty, Field, Find, Pill, Tabs, useDesk } from "./shared";

const pages = [
  "Thiết kế luồng",
  "Thư viện mẫu",
  "Lịch sử chạy",
  "Phiên bản",
  "Kết nối",
];
export function Automation() {
  const { v, manager, s, show, save, hit, who } = useDesk();
  const [filter, select] = useState("");
  const part = v.unit || pages[0];
  const runs = s.runs.filter(
    (r) =>
      hit(r.name + " " + r.source + " " + r.reason) &&
      (!filter || filter === r.status),
  );
  const flows = s.flows.filter((f) => {
    const r = f.draft ?? live(f)!;
    return (
      hit(r.name + " " + r.folder + " " + stages[r.event]) &&
      (!filter ||
        filter ===
          (f.enabled ? "Đang hoạt động" : live(f) ? "Tạm dừng" : "Nháp"))
    );
  });
  const options =
    part === pages[2]
      ? ["Thành công", "Thất bại", "Dừng theo điều kiện"]
      : ["Đang hoạt động", "Tạm dừng", "Nháp"];
  const library = templates
    .map((r, i) => ({ ...r, i }))
    .filter((t) => hit(t.name + " " + t.folder + " " + stages[t.event]));
  return (
    <>
      <Tabs items={pages} />
      <section className="wf-card wf-flush">
        {part !== pages[4] && (
          <div className="ts-tools">
            <h3 className="wf-grow">
              <Zap size={17} />
              {part}
            </h3>
            <Find text="Tìm luồng, nhóm hoặc mã phiếu" />
            {[pages[0], pages[2]].includes(part) && (
              <select
                className="ts-select"
                value={filter}
                onChange={(e) => select(e.target.value)}
                aria-label="Lọc trạng thái"
              >
                <option value="">Mọi trạng thái</option>
                {options.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            )}
          </div>
        )}
        {part === pages[0] && (
          <>
            {flows.map((f) => {
              const r = f.draft ?? live(f)!,
                published = live(f);
              return (
                <div className="wf-line" key={f.id}>
                  <button
                    className="wf-grow wf-left"
                    onClick={() => show(f.id)}
                  >
                    <small>
                      {r.folder} · {f.id} ·{" "}
                      {published ? "v" + published.version : "Chưa áp dụng"}
                    </small>
                    <b>{r.name}</b>
                    <small>
                      {stages[r.event]} → {r.actions.join(" → ")}
                    </small>
                  </button>
                  <Pill tone={f.enabled ? "green" : "slate"}>
                    {f.enabled
                      ? "Đang hoạt động"
                      : published
                        ? "Tạm dừng"
                        : "Nháp"}
                  </Pill>
                  {published && f.draft && <Pill>Đang sửa</Pill>}
                  <button className="ts-btn" onClick={() => show(f.id)}>
                    Chi tiết
                  </button>
                  {manager && published && (
                    <button
                      className="ts-btn"
                      aria-label={
                        f.enabled ? "Tạm dừng " + r.name : "Bật " + r.name
                      }
                      onClick={() => save({ kind: "toggle", id: f.id })}
                    >
                      {f.enabled ? <Pause size={15} /> : <Play size={15} />}
                    </button>
                  )}
                </div>
              );
            })}
            {!flows.length && <Empty />}
          </>
        )}
        {part === pages[1] && (
          <div className="wf-library">
            {library.map((t) => (
              <button
                key={t.i}
                className="wf-card wf-left"
                onClick={() => show("sample-" + t.i)}
              >
                <small>
                  <BookOpen size={15} /> {t.folder}
                </small>
                <b>{t.name}</b>
                <span>
                  {stages[t.event]} → {t.actions[0]}
                </span>
                <span className="wf-link">
                  Xem trước <ArrowRight size={14} />
                </span>
              </button>
            ))}
            {!library.length && <Empty />}
          </div>
        )}
        {part === pages[2] && (
          <>
            <div className="ts-row wf-pad">
              {options.map((x) => (
                <button
                  className="ts-btn"
                  key={x}
                  onClick={() => select(x === filter ? "" : x)}
                >
                  {x} ·{" "}
                  {
                    s.runs.filter(
                      (r) =>
                        r.status === x &&
                        hit(r.name + " " + r.source + " " + r.reason),
                    ).length
                  }
                </button>
              ))}
            </div>
            {runs.map((r) => (
              <div key={r.id} className="wf-line">
                <button
                  className="wf-grow wf-left"
                  onClick={() => show(r.source)}
                >
                  <b>
                    {r.source} · {r.name}
                  </b>
                  <small>
                    {dateVN(r.on)} · v{r.version} ·{" "}
                    {r.results.map((x) => x.label).join(" → ")} {r.reason}{" "}
                    {r.retry ? "· Đã thử lại" : ""}
                  </small>
                </button>
                <Pill tone={r.status === "Thất bại" ? "red" : "green"}>
                  {r.status}
                </Pill>
                {manager && r.status === "Thất bại" && (
                  <button
                    className="ts-btn"
                    onClick={() => save({ kind: "retry", id: r.id })}
                  >
                    Thử lại bước lỗi
                  </button>
                )}
              </div>
            ))}
            {!runs.length && <Empty />}
          </>
        )}
        {part === pages[3] && (
          <div className="wf-pad wf-stack">
            <h3>
              <History size={17} /> Các bản đã áp dụng
            </h3>
            {s.flows.flatMap((f) =>
              f.versions
                .filter((r) => hit(r.name))
                .map((r) => (
                  <button
                    key={f.id + r.version}
                    className="wf-line"
                    onClick={() => show(f.id)}
                  >
                    <span className="wf-grow">
                      <b>
                        {r.name} · v{r.version}
                      </b>
                      <small>
                        {dateVN(r.on)} · {stages[r.event]} → {r.condition} →{" "}
                        {r.actions.join(" → ")}
                      </small>
                    </span>
                    <Pill>
                      {f.enabled && live(f) === r ? "Đang dùng" : "Đã lưu"}
                    </Pill>
                  </button>
                )),
            )}
            <h3>Nhật ký thay đổi</h3>
            {s.audit
              .filter((x) => hit(x.note))
              .map((x, i) => (
                <div key={i} className="wf-log">
                  <small>
                    {dateVN(x.on)} · {who(x.by)}
                  </small>
                  {x.note}
                </div>
              ))}
            {!s.audit.length && <Empty>Chưa có chỉnh sửa trên máy.</Empty>}
          </div>
        )}
        {part === pages[4] && (
          <div className="wf-pad wf-stack">
            <h3>
              <Boxes size={18} /> Nguồn và nơi nhận
            </h3>
            {[
              ["Báo giá", "Mã báo giá và người phụ trách từ sổ công việc"],
              ["Quy trình đặt hàng", "Sự kiện khi tạo và chuyển bước trên máy"],
              ["Hộp việc", "Nhận việc và thông báo mô phỏng"],
              ["Mục tiêu", "Doanh số từ phiếu giao đủ và quản lý duyệt"],
              [
                "AMIS, Base, Chat và kế toán",
                "Chưa cấp kết nối hay gửi dữ liệu",
              ],
            ].map(([name, desc], i) => (
              <div className="wf-line" key={name}>
                <span className="wf-grow">
                  <b>{name}</b>
                  <small>{desc}</small>
                </span>
                <Pill tone={i === 4 ? "slate" : "blue"}>
                  {i === 4 ? "Chưa cấu hình" : "Nội bộ bản thử"}
                </Pill>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

export function Studio({ dirty }: { dirty: () => void }) {
  const { s, v, today, manager, save } = useDesk();
  const f = s.flows.find((x) => x.id === v.view);
  const sample = /^sample-\d+$/.test(v.view)
    ? templates[Number(v.view.slice(7))]
    : undefined;
  const current = f && live(f);
  const [r, set] = useState<Rule>(
    f?.draft ?? current ?? sample ?? { ...templates[0], name: "" },
  );
  const [source, choose] = useState(
    s.orders.find((o) => o.stage === r.event)?.id ?? s.orders[0].id,
  );
  const [drag, grab] = useState(-1),
    [tested, run] = useState(false);
  if (!f && !sample && v.view !== "new") return <Empty />;
  const change = (patch: Partial<Rule>) => {
    dirty();
    set({ ...r, ...patch });
    run(false);
  };
  const move = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= r.actions.length) return;
    const a = [...r.actions];
    a.splice(to, 0, a.splice(from, 1)[0]);
    change({ actions: a });
    grab(-1);
  };
  const o = s.orders.find((x) => x.id === source)!;
  const result = preview(r, { ...o, stage: r.event }, today);
  const available = effects.filter((x) => !r.actions.includes(x));
  const valid = !!(
    r.name.trim() &&
    r.folder.trim() &&
    r.message.trim() &&
    r.actions.length &&
    (r.condition !== "Đạt ngưỡng" || r.limit > 0)
  );
  return (
    <>
      <div className="ts-between">
        <h3>
          <GitBranch size={18} />
          {sample ? "Xem trước mẫu" : f ? "Thiết kế và phiên bản" : "Luồng mới"}
        </h3>
        <Pill tone="blue">
          {current ? "Đang có v" + current.version : "Bản nháp"}
        </Pill>
      </div>
      <fieldset className="wf-stack" disabled={!manager}>
        <Field label="Tên luồng">
          <input
            value={r.name}
            maxLength={96}
            onChange={(e) => change({ name: e.target.value })}
            placeholder="Tên dễ nhận biết"
          />
        </Field>
        <Field label="Thư mục">
          <input
            value={r.folder}
            maxLength={96}
            onChange={(e) => change({ folder: e.target.value })}
          />
        </Field>
        <section className="wf-card wf-stack">
          <Pill tone="blue">Khi</Pill>
          <Field label="Phiếu vừa chuyển vào bước">
            <select
              value={r.event}
              onChange={(e) =>
                change({ event: e.target.value as Rule["event"] })
              }
            >
              {Object.entries(stages).map(([k, x]) => (
                <option key={k} value={k}>
                  {x}
                </option>
              ))}
            </select>
          </Field>
        </section>
        <section className="wf-card wf-stack">
          <Pill tone="amber">Nếu</Pill>
          <Field label="Điều kiện tại thời điểm sự kiện">
            <select
              value={r.condition}
              onChange={(e) =>
                change({ condition: e.target.value as Rule["condition"] })
              }
            >
              {["Luôn chạy", "Quá hạn", "Giao thiếu", "Đạt ngưỡng"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </Field>
          {r.condition === "Đạt ngưỡng" && (
            <Field label="Giá trị tối thiểu gồm VAT (đ)">
              <input
                type="number"
                min={1}
                value={r.limit}
                onChange={(e) => change({ limit: Number(e.target.value) })}
              />
            </Field>
          )}
          <small>Nếu không khớp, dừng và lưu lý do.</small>
        </section>
        <section className="wf-card wf-stack">
          <Pill tone="green">Thì</Pill>
          <small>Kéo để đổi thứ tự hoặc dùng các mũi tên.</small>
          {r.actions.map((x, i) => (
            <div
              className="wf-step"
              key={x}
              draggable={manager}
              onDragStart={(e) => {
                grab(i);
                e.dataTransfer.setData("text/plain", x);
              }}
              onDragEnd={() => grab(-1)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                move(drag, i);
              }}
            >
              <GripVertical size={16} />
              <b className="wf-grow">{x}</b>
              <button
                className="ts-btn"
                disabled={i === 0}
                aria-label={"Lên " + x}
                onClick={() => move(i, i - 1)}
              >
                <ArrowUp size={14} />
              </button>
              <button
                className="ts-btn"
                disabled={i === r.actions.length - 1}
                aria-label={"Xuống " + x}
                onClick={() => move(i, i + 1)}
              >
                <ArrowDown size={14} />
              </button>
              <button
                className="ts-btn"
                aria-label={"Bỏ " + x}
                onClick={() =>
                  change({ actions: r.actions.filter((a) => a !== x) })
                }
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <div className="ts-row">
            {available.map((x) => (
              <button
                className="wf-link"
                key={x}
                onClick={() => change({ actions: [...r.actions, x] })}
              >
                <Plus size={14} />
                {x}
              </button>
            ))}
          </div>
          <Field label="Nội dung">
            <textarea
              maxLength={240}
              value={r.message}
              onChange={(e) => change({ message: e.target.value })}
            />
          </Field>
          <div className="ts-row">
            {["{mã}", "{phiếu}", "{bước}", "{hạn}"].map((x) => (
              <button
                key={x}
                className="wf-link"
                onClick={() =>
                  change({ message: (r.message + " " + x).slice(0, 240) })
                }
              >
                {x}
              </button>
            ))}
          </div>
        </section>
      </fieldset>
      {current && (
        <details>
          <summary>So với bản v{current.version}</summary>
          <p>
            {current.name} · {stages[current.event]} · {current.condition} ·{" "}
            {current.limit || ""} → {current.actions.join(" → ")}
          </p>
          <small>{current.message}</small>
        </details>
      )}
      <section className="wf-stack wf-card">
        <h3>
          <Play size={16} /> Mô phỏng tại bước {stages[r.event]}
        </h3>
        <Field label="Lấy dữ liệu từ phiếu">
          <select
            value={source}
            onChange={(e) => {
              choose(e.target.value);
              run(false);
            }}
          >
            {s.orders.map((x) => (
              <option key={x.id} value={x.id}>
                {x.id} · {x.name}
              </option>
            ))}
          </select>
        </Field>
        <p>
          Giả sử phiếu chuyển sang {stages[r.event]}. Vai tiếp nhận là{" "}
          {roles[actors[r.event]]}. Không gửi tin hoặc thay đổi phiếu.
        </p>
        <button className="ts-btn" onClick={() => run(true)} disabled={!valid}>
          Chạy mô phỏng
        </button>
        {!valid && (
          <small>
            Cần đủ tên, thư mục, điều kiện, nội dung và ít nhất một hành động.
          </small>
        )}
        {tested && (
          <div role="status">
            {result.pass ? (
              result.results.map((x) => (
                <div key={x.label} className="wf-log">
                  <b>
                    {x.label} · {x.recipient}
                  </b>
                  <small>{x.body}</small>
                </div>
              ))
            ) : (
              <Pill tone="amber">Dừng theo điều kiện · {r.condition}</Pill>
            )}
          </div>
        )}
      </section>
      {manager && (
        <div className="ts-actions">
          <button
            className="ts-btn"
            disabled={!valid}
            onClick={() => save({ kind: "draft", id: f?.id ?? "", rule: r })}
          >
            Lưu nháp
          </button>
          <button
            className="ts-btn ts-main"
            disabled={!valid || !tested}
            onClick={() => save({ kind: "publish", id: f?.id ?? "", rule: r })}
          >
            <CheckCheck size={16} />
            Áp dụng v{(current?.version ?? 0) + 1} trên máy
          </button>
        </div>
      )}
    </>
  );
}

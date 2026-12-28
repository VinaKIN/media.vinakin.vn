import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  GitBranch,
  GripVertical,
  Plus,
  Trash2,
  ShieldCheck,
  AlertCircle,
  BookOpen,
  History,
} from "lucide-react";
import { Field, Pill, Empty } from "./shared";
import {
  type Design,
  type NodeSpec,
  type Person,
  people,
  identities,
  inspect,
  lanes,
  library,
  locks,
  pathFor,
  skeleton,
  step,
} from "./logic/process";
import type { Controls } from "./Operations";

export function Who({
  label,
  value,
  set,
  disabled,
  optional = false,
}: {
  label: string;
  value: string;
  set: (role: Person) => void;
  disabled?: boolean;
  optional?: boolean;
}) {
  return (
    <Field label={label}>
      <select
        disabled={disabled}
        value={value}
        onChange={(e) => set(e.target.value as Person)}
      >
        {optional && <option value="">Một người duyệt</option>}
        {identities.map((x) => (
          <option key={x} value={x}>
            {people[x]}
          </option>
        ))}
      </select>
    </Field>
  );
}
function Lane({
  value,
  change,
  disabled,
}: {
  value: NodeSpec["branch"];
  change: (l: NodeSpec["branch"]) => void;
  disabled?: boolean;
}) {
  return (
    <Field label="Điều kiện nguồn hàng">
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => change(e.target.value as NodeSpec["branch"])}
      >
        {Object.entries(lanes).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </select>
    </Field>
  );
}
function differences(left: Design, right: Design) {
  const notes: string[] = [];
  if (left.name !== right.name) notes.push("Tên quy trình");
  if (JSON.stringify(left.fields) !== JSON.stringify(right.fields))
    notes.push("Biểu mẫu");
  if (
    left.nodes.map((n) => n.id).join() !== right.nodes.map((n) => n.id).join()
  )
    notes.push("Thứ tự hoặc số bước");
  for (const n of right.nodes)
    if (
      JSON.stringify(left.nodes.find((x) => x.id === n.id)) !==
      JSON.stringify(n)
    )
      notes.push(n.label);
  if (
    ["send", "escalate", "lead", "warn"].some(
      (k) => left[k as keyof Design] !== right[k as keyof Design],
    )
  )
    notes.push("Tự động hóa");
  return notes.length ? notes.join(" · ") : "Giống bản áp dụng";
}
export function Designer({
  room,
  run,
  go,
  busy,
}: {
  room: Controls["room"];
  run: Controls["run"];
  go: Controls["go"];
  busy: boolean;
}) {
  const live = room.versions.at(-1)!;
  const [d, set] = useState<Design>(() => structuredClone(room.draft ?? live));
  const [selected, select] = useState(d.nodes[0].id),
    [drag, grab] = useState(""),
    [mode, open] = useState("Sơ đồ"),
    [search, find] = useState(""),
    [group, choose] = useState("");
  const [preview, simulate] = useState(false),
    [confirm, ask] = useState(false);
  const index = Math.max(
      0,
      d.nodes.findIndex((x) => x.id === selected),
    ),
    node = d.nodes[index];
  const errors = inspect(d);
  const patch = (diff: Partial<Design>) => {
    set({ ...d, ...diff });
    simulate(false);
    ask(false);
  };
  const change = (diff: Partial<NodeSpec>) =>
    patch({
      nodes: d.nodes.map((n, i) => (i === index ? { ...n, ...diff } : n)),
    });
  const reorder = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= d.nodes.length) return;
    const list = [...d.nodes];
    list.splice(to, 0, ...list.splice(from, 1));
    patch({ nodes: list });
    select(list[to].id);
    grab("");
  };
  const add = (approve: boolean) => {
    const extra = step(
      crypto.randomUUID(),
      approve ? "Đối soát song song" : "Kiểm tra hồ sơ",
      "tech",
      "Kết quả",
      { approval: approve, second: approve ? "manager" : undefined },
    );
    const nodes = [...d.nodes];
    nodes.splice(Math.min(index + 1, nodes.length - 1), 0, extra);
    patch({ nodes });
    select(extra.id);
  };
  const mandatory = Object.hasOwn(locks, node.id);
  const dirty = JSON.stringify(d) !== JSON.stringify(room.draft ?? live);
  const load = (next: Design) => {
    if (dirty && !window.confirm("Thay bản đang sửa bằng mẫu đã chọn?")) return;
    patch(structuredClone(next));
    select(next.nodes[0].id);
    open("Sơ đồ");
  };
  const collection = library.filter(
    (x) =>
      (!group || x.group === group) &&
      x.design.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <div className="wf-tabs">
        {["Sơ đồ", "Biểu mẫu", "Nhắc hạn", "Thư viện mẫu", "Phiên bản"].map(
          (x) => (
            <button key={x} aria-pressed={x === mode} onClick={() => open(x)}>
              {x}
            </button>
          ),
        )}
      </div>
      <section className="wf-card xp-designer">
        <div className="ts-between">
          <div className="ts-row">
            <Pill tone="green">Áp dụng v{room.versions.length}</Pill>
            <b>{d.name}</b>
            {dirty ? (
              <Pill tone="amber">Đang sửa</Pill>
            ) : room.draft ? (
              <Pill>Đã lưu nháp</Pill>
            ) : null}
          </div>
          <div className="ts-row">
            <button
              className="ts-btn"
              disabled={busy}
              onClick={() => run({ kind: "draft", design: d })}
            >
              Lưu nháp
            </button>
            <button className="ts-btn" onClick={() => simulate(!preview)}>
              {preview ? "Ẩn mô phỏng" : "Mô phỏng hai nhánh"}
            </button>
            <button
              className="ts-btn ts-main"
              disabled={busy || !!errors.length || !preview}
              onClick={() => ask(true)}
            >
              Áp dụng v{room.versions.length + 1}
            </button>
          </div>
        </div>
        {errors.length ? (
          <div className="xp-warn" role="alert">
            {errors.map((e) => (
              <div key={e}>
                <AlertCircle size={15} /> {e}
              </div>
            ))}
          </div>
        ) : (
          <small>
            <ShieldCheck size={15} /> Đủ bước bắt buộc. Mô phỏng trước khi áp
            dụng. Phiếu đang chạy giữ phiên bản cũ.
          </small>
        )}
        {preview && (
          <div className="wf-two">
            {(["stock", "factory"] as const).map((r) => {
              const nodes = pathFor(d, r);
              return (
                <div key={r} className="xp-route">
                  <b>
                    {lanes[r]} · {nodes.reduce((n, x) => n + x.hours, 0)} giờ
                    theo cấu hình mẫu
                  </b>
                  <p>
                    {nodes
                      .map(
                        (n) => n.label + (n.second ? " (2 người duyệt)" : ""),
                      )
                      .join(" → ")}
                  </p>
                  <small>
                    Trường bắt buộc ·{" "}
                    {d.fields
                      .filter(
                        (f) =>
                          f.required && (f.branch === "all" || f.branch === r),
                      )
                      .map((f) => f.label)
                      .join(", ")}
                  </small>
                </div>
              );
            })}
          </div>
        )}
        {confirm && (
          <div className="xp-warn">
            <p>{differences(live, d)}</p>
            <div className="ts-row">
              <button className="ts-btn" onClick={() => ask(false)}>
                Quay lại
              </button>
              <button
                className="ts-btn ts-main"
                disabled={busy}
                onClick={async () => {
                  if (await run({ kind: "publish", design: d })) {
                    ask(false);
                    simulate(false);
                  }
                }}
              >
                Xác nhận áp dụng
              </button>
            </div>
          </div>
        )}
      </section>
      {mode === "Sơ đồ" && (
        <div className="xp-grid">
          <section className="wf-card xp-map">
            <div className="ts-between">
              <h3>
                <GitBranch size={18} />
                Trình tự xử lý
              </h3>
              <small>Kéo thả hoặc dùng mũi tên</small>
            </div>
            <div className="xp-start">Nhận phiếu · Chọn nguồn hàng</div>
            {d.nodes.map((n, i) => (
              <div
                key={n.id}
                className={"xp-node " + n.branch}
                data-on={node.id === n.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", n.id);
                  grab(n.id);
                }}
                onDragEnd={() => grab("")}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  reorder(
                    d.nodes.findIndex((x) => x.id === drag),
                    i,
                  );
                }}
              >
                <button
                  className="xp-open"
                  onClick={() => select(n.id)}
                  aria-pressed={n.id === node.id}
                >
                  <GripVertical size={16} />
                  <span className="xp-id">{i + 1}</span>
                  <span className="wf-grow">
                    <b>{n.label || "Chưa đặt tên"}</b>
                    <small>
                      {people[n.owner]}
                      {n.second ? " + " + people[n.second] : ""} · {n.hours} giờ
                    </small>
                  </span>
                  {n.branch !== "all" && (
                    <Pill tone={n.branch === "stock" ? "green" : "amber"}>
                      {lanes[n.branch]}
                    </Pill>
                  )}
                </button>
                <button
                  aria-label={"Lên " + n.label}
                  disabled={i === 0}
                  onClick={() => reorder(i, i - 1)}
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  aria-label={"Xuống " + n.label}
                  disabled={i === d.nodes.length - 1}
                  onClick={() => reorder(i, i + 1)}
                >
                  <ArrowDown size={15} />
                </button>
              </div>
            ))}
            <div className="xp-start">
              <CheckCircle2 size={15} /> Hoàn tất mô phỏng
            </div>
            <div className="ts-row">
              <button className="ts-btn" onClick={() => add(false)}>
                <Plus size={15} />
                Thêm bước
              </button>
              <button className="ts-btn" onClick={() => add(true)}>
                Thêm duyệt song song
              </button>
            </div>
          </section>
          <section className="wf-card xp-form">
            <Field label="Tên quy trình">
              <input
                value={d.name}
                maxLength={96}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </Field>
            <h3>
              Bước {index + 1} {mandatory && <Pill>Chốt nghiệp vụ</Pill>}
            </h3>
            <Field label="Tên bước">
              <input
                value={node.label}
                maxLength={96}
                disabled={mandatory}
                onChange={(e) => change({ label: e.target.value })}
              />
            </Field>
            <Who
              label="Bộ phận xử lý"
              value={node.owner}
              disabled={mandatory}
              set={(owner) => change({ owner })}
            />
            <Lane
              value={node.branch}
              disabled={mandatory}
              change={(branch) => change({ branch })}
            />
            <Field label="Hạn xử lý (giờ)">
              <input
                type="number"
                min={1}
                max={720}
                value={node.hours || ""}
                onChange={(e) => change({ hours: Number(e.target.value) })}
              />
            </Field>
            <Field label="Đầu ra bắt buộc">
              <input
                value={node.output}
                onChange={(e) => change({ output: e.target.value })}
              />
            </Field>
            <label className="wf-choice">
              <input
                type="checkbox"
                disabled={mandatory}
                checked={node.approval}
                onChange={(e) =>
                  change({ approval: e.target.checked, second: undefined })
                }
              />
              Cần người duyệt
            </label>
            {node.approval && (
              <Who
                optional
                label="Duyệt đồng thời với"
                value={node.second ?? ""}
                set={(second) => change({ second: second || undefined })}
              />
            )}
            {!mandatory && (
              <button
                className="wf-link"
                onClick={() => {
                  patch({ nodes: d.nodes.filter((n) => n.id !== node.id) });
                  select(d.nodes[index ? index - 1 : 1].id);
                }}
              >
                <Trash2 size={15} />
                Bỏ bước
              </button>
            )}
            <button className="ts-btn" onClick={() => load(room.draft ?? live)}>
              Hoàn tác thay đổi
            </button>
            <button
              className="wf-link"
              onClick={() => {
                if (!dirty || window.confirm("Rời bản chưa lưu?")) go("runs");
              }}
            >
              Mở phiếu vận hành →
            </button>
          </section>
        </div>
      )}
      {mode === "Biểu mẫu" && (
        <section className="wf-card">
          <div className="ts-between">
            <h3>Thông tin khi lập phiếu</h3>
            <button
              className="ts-btn"
              onClick={() =>
                patch({
                  fields: [
                    ...d.fields,
                    {
                      id: crypto.randomUUID(),
                      label: "Thông tin bổ sung",
                      type: "text",
                      required: false,
                      branch: "all",
                    },
                  ],
                })
              }
            >
              Thêm trường
            </button>
          </div>
          <p>
            Mã đơn, tên, nguồn hàng, số lượng, giá trị gồm VAT và mã báo giá
            luôn bắt buộc.
          </p>
          {d.fields.map((f, i) => {
            const update = (diff: Partial<typeof f>) =>
                patch({
                  fields: d.fields.map((x, j) =>
                    j === i ? { ...x, ...diff } : x,
                  ),
                }),
              fixed = f.id === "quote";
            return (
              <div key={f.id} className="xp-fields">
                <Field label="Tên trường">
                  <input
                    disabled={fixed}
                    value={f.label}
                    onChange={(e) => update({ label: e.target.value })}
                  />
                </Field>
                <Field label="Kiểu dữ liệu">
                  <select
                    value={f.type}
                    disabled={fixed}
                    onChange={(e) =>
                      update({ type: e.target.value as typeof f.type })
                    }
                  >
                    <option value="text">Văn bản</option>
                    <option value="date">Ngày</option>
                    <option value="number">Số</option>
                  </select>
                </Field>
                <Lane
                  value={f.branch}
                  disabled={fixed}
                  change={(branch) => update({ branch })}
                />
                <label className="wf-choice">
                  <input
                    type="checkbox"
                    disabled={fixed}
                    checked={f.required}
                    onChange={(e) => update({ required: e.target.checked })}
                  />
                  Bắt buộc
                </label>
                {!fixed && (
                  <button
                    className="ts-btn"
                    aria-label={"Bỏ " + f.label}
                    onClick={() =>
                      patch({ fields: d.fields.filter((x) => x.id !== f.id) })
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}
      {mode === "Nhắc hạn" && (
        <section className="wf-card xp-form">
          <h3>Thông báo tự động theo từng bước</h3>
          {(
            [
              ["send", "Giao việc khi chuyển bước"],
              ["warn", "Nhắc người nhận trước hạn"],
              ["escalate", "Báo quản lý khi quá hạn"],
            ] as const
          ).map(([k, title]) => (
            <label key={k} className="wf-choice">
              <input
                type="checkbox"
                checked={d[k]}
                onChange={(e) => patch({ [k]: e.target.checked })}
              />
              {title}
            </label>
          ))}
          {d.warn && (
            <Field label="Thời gian báo trước (giờ)">
              <input
                type="number"
                value={d.lead}
                min={0}
                onChange={(e) => patch({ lead: Number(e.target.value) })}
              />
            </Field>
          )}
          <small>
            Thời gian mẫu tính liên tục từ lúc nhận bước. Lịch làm việc thực tế
            chưa cấu hình. Thông báo chỉ lưu trong hộp thử.
          </small>
        </section>
      )}
      {mode === "Thư viện mẫu" && (
        <section className="wf-card">
          <h3>
            <BookOpen size={18} />
            {collection.length} biến thể đơn hàng
          </h3>
          <div className="ts-tools">
            <input
              aria-label="Tìm mẫu"
              className="wf-input"
              type="search"
              placeholder="Tìm mẫu…"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
            <select
              className="ts-select"
              aria-label="Nhóm mẫu"
              value={group}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Mọi nhóm</option>
              {[...new Set(library.map((x) => x.group))].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <button className="ts-btn" onClick={() => load(skeleton)}>
              Mẫu gốc
            </button>
          </div>
          {collection.length ? (
            <div className="wf-library">
              {collection.map((x) => (
                <button
                  key={x.design.name}
                  className="wf-card wf-left"
                  onClick={() => load(x.design)}
                >
                  <b>{x.design.name}</b>
                  <small>
                    {x.design.nodes[2].label} · {x.design.nodes[7].label}
                  </small>
                  <span>Dùng mẫu →</span>
                </button>
              ))}
            </div>
          ) : (
            <Empty />
          )}
        </section>
      )}
      {mode === "Phiên bản" && (
        <section className="wf-card">
          <h3>
            <History size={18} />
            So với bản đang áp dụng
          </h3>
          {room.versions
            .map((x, i) => (
              <div key={i} className="xp-route">
                <div className="ts-between">
                  <b>
                    v{i + 1} · {x.name}
                  </b>
                  <button className="ts-btn" onClick={() => load(x)}>
                    Đưa vào bản soạn
                  </button>
                </div>
                <small>
                  {
                    room.tickets.filter(
                      (t) => t.version === i + 1 && t.state !== "done",
                    ).length
                  }{" "}
                  phiếu đang dùng · {differences(live, x)}
                </small>
              </div>
            ))
            .reverse()}
          <small>
            Áp dụng lại bản cũ tạo phiên bản mới và giữ nguyên lịch sử.
          </small>
        </section>
      )}
    </>
  );
}

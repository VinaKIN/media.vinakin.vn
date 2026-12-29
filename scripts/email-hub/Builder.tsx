import { useState, useRef, type KeyboardEvent } from "react";
import {
  ArrowUp,
  ArrowDown,
  Copy,
  Undo2,
  Redo2,
  Plus,
  Trash2,
  Save,
  GripVertical,
  CheckCircle2,
  Clock3,
  Mail,
  Split,
  Sparkles,
  Play,
  Eye,
  PenLine,
} from "lucide-react";
import { Artwork, Studio } from "../marketing-v10/ui/creative/Editor";
import { design, type Art } from "../marketing-v10/ui/creative/studio";
import {
  packTemplate,
  readTemplate,
} from "../marketing-v10/ui/creative/templates";
import { brands } from "../marketing-v10/ui/imports/logic";
import {
  type Step,
  type Plan,
  type Ticket,
  type Hub,
  type Env,
  kinds,
  issues,
  simulate,
  date,
  iso,
  when,
  node,
  eligible,
  minute,
} from "./engine";

type Props = {
  plan: Plan;
  hub: Hub;
  env: Pick<Env, "marketing">;
  tickets: Ticket[];
  audience: Ticket[];
  user: string;
  now: number;
  dirty: (changed: boolean) => void;
  save: (draft: Plan) => Promise<boolean>;
  posts: { title: string; body: string; campaign: string; status: string }[];
};
function artOf(n: Step, p: Plan) {
  if (n.art)
    try {
      return readTemplate(n.art, "Email");
    } catch {
      return null;
    }
  const a = design("Email");
  a.brand =
    brands.find((v) => v.toUpperCase() === p.brand.toUpperCase()) ?? p.brand;
  a.name = n.subject;
  a.blocks[0].text = a.brand;
  a.blocks[1].text = n.subject;
  a.blocks[2].text = n.body;
  return a;
}
export function Builder({
  plan,
  hub,
  env,
  user,
  now,
  tickets,
  save,
  dirty,
  posts,
}: Props) {
  const [draft, write] = useState(plan);
  const [history, past] = useState<Plan[]>([]);
  const [future, ahead] = useState<Plan[]>([]);
  const [position, select] = useState(0);
  const [panel, view] = useState("Sơ đồ");
  const [event, change] = useState("Bỏ qua");
  const [person, choose] = useState("");
  const [step, walk] = useState(0);
  const [find, search] = useState("");
  const [replace, substitute] = useState("");
  const [query, filter] = useState("");
  const [mode, screen] = useState("Máy tính");
  const [zoom, scale] = useState(100);
  const [selected, mark] = useState<string[]>([]);
  const [art, studio] = useState<Art | null>(null);
  const [saved, keep] = useState<Step[]>([]);
  const [drag, begin] = useState("");
  const [message, say] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const editable = plan.status === "Nháp" && plan.author === user;
  const p = editable ? draft : plan,
    steps = p.steps;
  const pos = Math.min(position, steps.length - 1),
    n = steps[pos];
  const proposals = issues(p, now);
  const sample =
    tickets.find((t) => t.id === person) ??
    tickets.find((t) => hub.examples.includes(t.id)) ??
    tickets[0];
  const journey = simulate(p, now, event);
  const group = tickets.filter(
    (t) =>
      p.targets.includes(t.id) || (!!p.tag && hub.tags[t.id]?.includes(p.tag)),
  );
  const recipients = group.filter(
    (t) =>
      !(p.stopTag && hub.tags[t.id]?.includes(p.stopTag)) &&
      !eligible(hub, env, t, "Email"),
  );
  const times = journey.filter(
    (j) => steps.find((x) => x.key === j.key)?.kind === "Email",
  );
  const count = (days: number) =>
    times.filter((t) => t.at <= now + days * 1440 * minute).length;
  function edit(part: Partial<Plan>, index = pos) {
    if (!editable) return;
    past([...history.slice(-29), p]);
    ahead([]);
    write({ ...p, ...part });
    select(Math.max(0, index));
    dirty(true);
    say("");
  }
  function update(part: Partial<Step>) {
    edit({ steps: steps.map((v, i) => (i === pos ? { ...v, ...part } : v)) });
  }
  function insert(x: Step, at = pos + 1) {
    if (steps.length >= 100) {
      say("Mỗi chuỗi có tối đa 100 khối.");
      return;
    }
    const copy = steps.slice();
    copy.splice(at, 0, x);
    edit({ steps: copy }, at);
    mark([]);
  }
  function add(kind: Step["kind"], at = pos + 1) {
    insert(node(kind, crypto.randomUUID()), at);
  }
  function move(i: number, to: number) {
    if (i < 0 || to < 0 || to >= steps.length || i === to) return;
    const next = steps.slice(),
      source = steps[i];
    if (source.kind === "Email" && steps[to].kind === "Email") {
      next[i] = steps[to];
      next[to] = source;
    } else {
      next.splice(i, 1);
      next.splice(to, 0, source);
    }
    edit({ steps: next }, to);
    mark([]);
  }
  function clone() {
    const parts = selected.length
      ? steps.filter((s) => selected.includes(s.key))
      : [n];
    if (parts.length + steps.length > 100) {
      say("Vượt 100 khối.");
      return;
    }
    const copied = parts.map((s) => ({
      ...s,
      key: crypto.randomUUID(),
      review: s.kind === "Email",
      yes: "",
      no: "",
    }));
    const list = steps.slice();
    list.splice(pos + 1, 0, ...copied);
    edit({ steps: list }, pos + 1);
    mark([]);
  }
  function remove() {
    const keys = selected.length ? selected : [n.key];
    if (
      !window.confirm(
        "Xóa " +
          keys.length +
          " khối? Những nhánh trỏ tới khối này cần chọn lại đích.",
      )
    )
      return;
    edit(
      { steps: steps.filter((s) => !keys.includes(s.key)) },
      Math.max(0, pos - 1),
    );
    mark([]);
  }
  function undo(forward = false) {
    const a = forward ? future : history,
      b = forward ? history : future;
    if (!a.length) return;
    (forward ? ahead : past)(a.slice(0, -1));
    (forward ? past : ahead)([...b, p]);
    write(a.at(-1)!);
    mark([]);
    dirty(true);
  }
  async function commit(next = false) {
    if (!editable || !p.name.trim() || (p.start && p.start <= now)) return;
    if (await save(p)) {
      write({ ...p, rev: p.rev + 1 });
      past([]);
      ahead([]);
      dirty(false);
      if (next) select(Math.min(pos + 1, steps.length - 1));
    }
  }
  function key(e: KeyboardEvent) {
    if (!editable || art) return;
    if (e.ctrlKey && e.key === "Enter") {
      e.preventDefault();
      void commit(true);
      return;
    }
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement
    )
      return;
    if (e.key === "j" || e.key === "k")
      select(
        Math.max(0, Math.min(steps.length - 1, pos + (e.key === "j" ? 1 : -1))),
      );
    if (e.key === "e") field.current?.focus();
    if (e.ctrlKey && e.key === "d" && n) {
      e.preventDefault();
      clone();
    }
    if (e.key === "Delete" && n) remove();
    if (e.ctrlKey && e.key === "z") {
      e.preventDefault();
      undo(e.shiftKey);
    }
    if (e.key === "/") {
      e.preventDefault();
      add("Email");
    }
  }
  const matches = steps.filter(
    (s) =>
      find && (s.subject.includes(find) || s.body.includes(find)) && !s.art,
  );
  const mock = (i: number) => {
    const topics = ["Khám phá ", "Tư vấn ", "Đặt lịch xem mẫu "];
    update({
      subject: topics[i] + p.brand,
      body:
        "Chào {{ten}}, mời anh chị tìm hiểu " +
        p.brand +
        " cho công trình và trao đổi với chuyên viên tại showroom.",
      art: "",
    });
  };
  const inbound = posts.filter(
    (x) =>
      x.campaign === p.campaign &&
      ["Đã duyệt", "Đã lên lịch", "Đã đăng thử"].includes(x.status),
  );
  const content = n && artOf(n, p);
  if (art)
    return (
      <div className="em-studio">
        <Studio
          art={art}
          library={{}}
          close={() => studio(null)}
          save={(v) => {
            update({
              art: packTemplate(v),
              body: v.blocks
                .filter((b) => b.kind === "text")
                .map((b) => b.text)
                .join("\n")
                .slice(0, 5000),
            });
            studio(null);
          }}
        />
      </div>
    );
  return (
    <section
      className="em-panel em-builder"
      onKeyDown={key}
      aria-label="Soạn hành trình"
    >
      <div className="em-row">
        <input
          aria-label="Tên chiến dịch Email"
          maxLength={180}
          disabled={!editable}
          value={p.name}
          onChange={(e) => edit({ name: e.target.value })}
        />
        <span>
          {p.author} · v{p.version} · {steps.length}/100 khối
        </span>
        {editable && (
          <>
            <button
              title="Hoàn tác"
              aria-label="Hoàn tác"
              disabled={!history.length}
              onClick={() => undo()}
            >
              <Undo2 size={16} />
            </button>
            <button
              title="Làm lại"
              aria-label="Làm lại"
              disabled={!future.length}
              onClick={() => undo(true)}
            >
              <Redo2 size={16} />
            </button>
            <button
              className="em-primary"
              disabled={(!!p.start && p.start <= now) || !p.name.trim()}
              onClick={() => commit()}
            >
              <Save size={16} />
              Lưu nháp
            </button>
          </>
        )}
      </div>
      {editable && plan.rev !== p.rev && (
        <p role="alert">
          Bản lưu đã thay đổi ở thẻ khác. Sao chép phần đang soạn và tải lại
          trước khi lưu.
        </p>
      )}
      <div className="em-row">
        {["Nhóm nhận", "Sơ đồ", "Cả chuỗi", "Kiểm tra", "Mô phỏng"].map(
          (name) => (
            <button
              aria-pressed={panel === name}
              key={name}
              onClick={() => view(name)}
            >
              {name}
              {name === "Kiểm tra" && proposals.length
                ? " · " + proposals.length
                : ""}
            </button>
          ),
        )}
        <small>
          {recipients.length} đủ điều kiện · {group.length - recipients.length}{" "}
          loại
        </small>
      </div>
      {message && <p role="alert">{message}</p>}
      {panel === "Nhóm nhận" && (
        <>
          <div className="em-row">
            <label>
              Thẻ khởi động
              <input
                disabled={!editable}
                list="existing-tags"
                value={p.tag}
                onChange={(e) => edit({ tag: e.target.value })}
              />
            </label>
            <datalist id="existing-tags">
              {[...new Set(Object.values(hub.tags).flat())].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </datalist>
            <label>
              Thẻ dừng
              <input
                list="existing-tags"
                disabled={!editable}
                value={p.stopTag}
                onChange={(e) => edit({ stopTag: e.target.value })}
              />
            </label>
            <input
              placeholder="Tìm nhu cầu"
              aria-label="Tìm nhu cầu"
              value={query}
              onChange={(e) => filter(e.target.value)}
            />
          </div>
          <p>
            Chọn riêng từng nhu cầu hoặc theo thẻ. Chỉ bắt đầu sau khi xác nhận
            nhóm.
          </p>
          <div className="em-list">
            {tickets
              .filter((t) =>
                (t.id + t.name).toLowerCase().includes(query.toLowerCase()),
              )
              .map((t) => (
                <label key={t.id} className="em-line">
                  <input
                    type="checkbox"
                    disabled={!editable}
                    checked={p.targets.includes(t.id)}
                    onChange={(e) =>
                      edit({
                        targets: e.target.checked
                          ? [...p.targets, t.id]
                          : p.targets.filter((x) => x !== t.id),
                      })
                    }
                  />
                  {t.name} · {t.id}
                  <small>{hub.tags[t.id]?.join(", ")}</small>
                  {eligible(hub, env, t, "Email") || "Đủ điều kiện"}
                </label>
              ))}
          </div>
        </>
      )}
      {panel === "Cả chuỗi" && (
        <>
          {editable && (
            <div className="em-row">
              <input
                placeholder="Tìm trong thư chữ"
                aria-label="Tìm trong thư chữ"
                value={find}
                onChange={(e) => search(e.target.value)}
              />
              <input
                placeholder="Thay bằng"
                aria-label="Thay bằng"
                value={replace}
                onChange={(e) => substitute(e.target.value)}
              />
              <button
                disabled={!matches.length}
                onClick={() => {
                  if (
                    window.confirm(
                      matches
                        .map(
                          (x) =>
                            x.subject +
                            " → " +
                            x.subject.replaceAll(find, replace),
                        )
                        .join("\n"),
                    )
                  )
                    edit({
                      steps: steps.map((x) =>
                        matches.includes(x)
                          ? {
                              ...x,
                              subject: x.subject.replaceAll(find, replace),
                              body: x.body.replaceAll(find, replace),
                            }
                          : x,
                      ),
                    });
                }}
              >
                Xem trước và thay · {matches.length}
              </button>
            </div>
          )}
          {steps.map((x, i) =>
            x.kind === "Email" ? (
              <div key={x.key} className="em-line">
                <button
                  onClick={() => {
                    select(i);
                    view("Sơ đồ");
                  }}
                >
                  {i + 1} · {x.subject}
                </button>
                <small>{x.body}</small>
                {editable && (
                  <button
                    disabled={
                      !steps.slice(i + 1).some((v) => v.kind === "Email")
                    }
                    onClick={() =>
                      move(
                        i,
                        steps.findIndex((v, j) => j > i && v.kind === "Email"),
                      )
                    }
                  >
                    Đổi với thư sau
                  </button>
                )}
              </div>
            ) : (
              <small key={x.key}>
                {x.kind} {x.kind === "Chờ" && x.minutes + " phút"}
              </small>
            ),
          )}
        </>
      )}
      {panel === "Kiểm tra" && (
        <>
          <div className="em-row">
            <label>
              Bắt đầu dự kiến · GMT+7
              <input
                disabled={!editable}
                type="datetime-local"
                value={p.start ? iso(p.start) : ""}
                onChange={(e) =>
                  edit({ start: e.target.value ? when(e.target.value) : 0 })
                }
              />
            </label>
            <p>
              {p.start ? date(p.start) : "Chạy khi xác nhận nhóm"} · 7 ngày đầu{" "}
              {count(7)} thư · 30 ngày đầu {count(30)} thư theo đường thử.
            </p>
          </div>
          <p>
            Ba mốc gần nhất ·{" "}
            {journey
              .slice(0, 3)
              .map((j) => date(j.at))
              .join(" → ")}
          </p>
          {!group.length && (
            <button onClick={() => view("Nhóm nhận")}>
              Chọn nhu cầu hoặc thẻ trước khi trình duyệt
            </button>
          )}
          {!proposals.length ? (
            <h3 className="em-good">
              <CheckCircle2 size={18} /> Nội dung đạt kiểm tra cục bộ
            </h3>
          ) : (
            proposals.map((v, i) => (
              <button
                className="em-line"
                key={i}
                onClick={() => {
                  if (/^\d/.test(v)) {
                    select(parseInt(v) - 1);
                    view("Sơ đồ");
                  }
                }}
              >
                {v}
              </button>
            ))
          )}
          {group
            .filter((t) => !recipients.includes(t))
            .map((t) => (
              <small key={t.id}>
                {t.name} · {eligible(hub, env, t, "Email")}
              </small>
            ))}
        </>
      )}
      {panel === "Mô phỏng" && (
        <>
          <div className="em-row">
            <select
              aria-label="Khách giả định"
              value={sample?.id ?? ""}
              onChange={(e) => choose(e.target.value)}
            >
              {tickets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Tình huống"
              value={event}
              onChange={(e) => {
                change(e.target.value);
                walk(0);
              }}
            >
              {[
                "Bỏ qua",
                "Trả lời",
                "Hủy nhận",
                "Đặt hẹn",
                "Đã nhấp",
                "Có thẻ",
                "Có lịch hẹn",
              ].map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
            <button onClick={() => walk(Math.min(journey.length, step + 1))}>
              Bước tiếp
            </button>
            <button onClick={() => walk(journey.length)}>
              <Play size={16} />
              Tua hết
            </button>
            <button onClick={() => walk(0)}>Về đầu</button>
          </div>
          <p>
            Chỉ xem đường đi, không ghi vào hồ sơ.{" "}
            {sample && eligible(hub, env, sample, "Email")}
          </p>
          {journey.map((j, i) => (
            <button
              className="em-line"
              key={i}
              aria-pressed={i < step}
              onClick={() => {
                view("Sơ đồ");
                select(steps.findIndex((x) => x.key === j.key));
              }}
            >
              {j.label}
              <small>{date(j.at)}</small>
            </button>
          ))}
        </>
      )}
      {panel === "Sơ đồ" && (
        <>
          {editable && (
            <div className="em-row">
              {kinds.map((k) => (
                <button
                  key={k}
                  draggable
                  onDragStart={() => begin(k)}
                  onDragEnd={() => begin("")}
                  onClick={() => add(k)}
                >
                  <Plus size={13} />
                  {k}
                </button>
              ))}
            </div>
          )}
          <div className="em-work">
            <div className="em-canvas">
              <div className="em-row">
                <button
                  aria-label="Thu nhỏ"
                  disabled={zoom <= 70}
                  onClick={() => scale(zoom - 10)}
                >
                  −
                </button>
                <span>{zoom}%</span>
                <button
                  aria-label="Phóng to"
                  disabled={zoom >= 140}
                  onClick={() => scale(zoom + 10)}
                >
                  +
                </button>
              </div>
              <div className="em-track" style={{ zoom: zoom + "%" }}>
                <button onClick={() => view("Nhóm nhận")}>
                  Bắt đầu · {p.tag || group.length + " nhu cầu"}
                </button>
                {steps.map((v, i) => {
                  const Icon =
                    v.kind === "Chờ"
                      ? Clock3
                      : v.kind === "Rẽ nhánh"
                        ? Split
                        : Mail;
                  return (
                    <div key={v.key} className="em-node">
                      <button
                        draggable={editable}
                        onDragStart={() => begin(v.key)}
                        onDragEnd={() => begin("")}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const kind = kinds.find((x) => x === drag);
                          if (kind) add(kind, i);
                          else
                            move(
                              steps.findIndex((x) => x.key === drag),
                              i,
                            );
                          begin("");
                        }}
                        aria-pressed={pos === i || selected.includes(v.key)}
                        onClick={(e) => {
                          select(i);
                          mark(
                            e.shiftKey
                              ? [...new Set([...selected, n.key, v.key])]
                              : [],
                          );
                        }}
                      >
                        <span>
                          <Icon size={16} />
                          {i + 1} · {v.kind}
                          {editable && <GripVertical size={14} />}
                        </span>
                        <strong>
                          {v.kind === "Chờ"
                            ? v.minutes + " phút"
                            : v.kind === "Rẽ nhánh"
                              ? v.condition
                              : v.kind === "Email"
                                ? v.subject
                                : v.body || v.kind}
                        </strong>
                      </button>
                      {v.kind === "Rẽ nhánh" && (
                        <small>
                          Đúng → {target(v.yes)} · Còn lại → {target(v.no)}
                        </small>
                      )}
                    </div>
                  );
                })}
                <span>Kết thúc</span>
              </div>
            </div>
            <div className="em-inspector">
              {n ? (
                <>
                  <h3>
                    {pos + 1}. {n.kind}
                  </h3>
                  {editable && (
                    <div className="em-row">
                      <button
                        aria-label="Lên"
                        disabled={!pos}
                        onClick={() => move(pos, pos - 1)}
                      >
                        <ArrowUp size={16} />
                      </button>
                      <button
                        aria-label="Xuống"
                        disabled={pos === steps.length - 1}
                        onClick={() => move(pos, pos + 1)}
                      >
                        <ArrowDown size={16} />
                      </button>
                      <button onClick={clone}>
                        <Copy size={15} />
                        Nhân bản
                      </button>
                      <button aria-label="Xóa khối" onClick={remove}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                  {n.kind === "Chờ" ? (
                    <>
                      <label>
                        Số phút chờ
                        <input
                          disabled={!editable}
                          type="number"
                          min={1}
                          max={525600}
                          value={n.minutes}
                          onChange={(e) =>
                            update({
                              minutes: Math.max(1, Number(e.target.value)),
                            })
                          }
                        />
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={n.workday}
                          disabled={!editable}
                          onChange={(e) =>
                            update({ workday: e.target.checked })
                          }
                        />{" "}
                        Dời sang ngày làm việc nếu trùng ngày nghỉ
                      </label>
                    </>
                  ) : n.kind === "Rẽ nhánh" ? (
                    <>
                      <select
                        disabled={!editable}
                        aria-label="Điều kiện"
                        value={n.condition}
                        onChange={(e) =>
                          update({
                            condition:
                              e.target.value === "Có thẻ"
                                ? "Có thẻ"
                                : e.target.value === "Có lịch hẹn"
                                  ? "Có lịch hẹn"
                                  : "Đã nhấp",
                          })
                        }
                      >
                        <option>Đã nhấp</option>
                        <option>Có thẻ</option>
                        <option>Có lịch hẹn</option>
                      </select>
                      {n.condition === "Có thẻ" && (
                        <input
                          disabled={!editable}
                          aria-label="Thẻ cần có"
                          value={n.body}
                          onChange={(e) => update({ body: e.target.value })}
                        />
                      )}
                      {(["yes", "no"] as const).map((key) => (
                        <label key={key}>
                          {key === "yes" ? "Đúng" : "Còn lại"}
                          <select
                            disabled={!editable}
                            value={n[key]}
                            onChange={(e) => update({ [key]: e.target.value })}
                          >
                            <option value="">Chọn đích</option>
                            {steps.slice(pos + 1).map((v) => (
                              <option key={v.key} value={v.key}>
                                {target(v.key)}
                              </option>
                            ))}
                            <option value="end">Kết thúc</option>
                          </select>
                        </label>
                      ))}
                    </>
                  ) : n.kind === "Dừng" ? (
                    <p>Không thực hiện các bước sau.</p>
                  ) : (
                    <>
                      {n.kind === "Email" && (
                        <label>
                          Tiêu đề
                          <input
                            ref={field}
                            disabled={!editable}
                            maxLength={180}
                            value={n.subject}
                            onChange={(e) =>
                              update({ subject: e.target.value })
                            }
                          />
                        </label>
                      )}
                      {!n.art && (
                        <label>
                          {n.kind === "Gắn thẻ" ? "Tên thẻ" : "Nội dung"}
                          <textarea
                            disabled={!editable}
                            rows={4}
                            maxLength={5000}
                            value={n.body}
                            onChange={(e) => update({ body: e.target.value })}
                          />
                        </label>
                      )}
                      {n.kind === "Email" && (
                        <>
                          {editable && (
                            <>
                              <div className="em-row">
                                <button
                                  disabled={!content}
                                  onClick={() => studio(content)}
                                >
                                  <PenLine size={15} />
                                  Thiết kế kéo thả
                                </button>
                                <button onClick={() => keep([...saved, n])}>
                                  Lưu mẫu trong phiên
                                </button>
                              </div>
                              <details>
                                <summary>
                                  Nội dung đã duyệt và gợi ý soạn
                                </summary>
                                {inbound.map((x) => (
                                  <button
                                    key={x.title}
                                    onClick={() =>
                                      update({
                                        subject: x.title,
                                        body: x.body,
                                        art: "",
                                        source: x.title,
                                      })
                                    }
                                  >
                                    {x.title}
                                  </button>
                                ))}
                                {saved.map((s, i) => (
                                  <button
                                    key={i}
                                    onClick={() =>
                                      update({ ...s, key: n.key, review: true })
                                    }
                                  >
                                    Mẫu · {s.subject}
                                  </button>
                                ))}
                                <p>Gợi ý theo mẫu cục bộ, chưa kết nối AI.</p>
                                {["Khám phá", "Tư vấn", "Hẹn xem mẫu"].map(
                                  (x, i) => (
                                    <button key={i} onClick={() => mock(i)}>
                                      <Sparkles size={14} />
                                      {x}
                                    </button>
                                  ),
                                )}
                              </details>
                            </>
                          )}
                          <label>
                            Nguồn dẫn chứng
                            <input
                              disabled={!editable}
                              value={n.source}
                              onChange={(e) =>
                                update({ source: e.target.value })
                              }
                            />
                          </label>
                          <label>
                            <input
                              type="checkbox"
                              disabled={!editable}
                              checked={n.footer}
                              onChange={(e) =>
                                update({ footer: e.target.checked })
                              }
                            />{" "}
                            Chân thư và hủy nhận
                          </label>
                          {n.review && (
                            <button
                              disabled={!editable}
                              onClick={() => update({ review: false })}
                            >
                              Xác nhận đã rà liên kết
                            </button>
                          )}
                          <details>
                            <summary>
                              <Eye size={16} /> Xem trước
                            </summary>
                            <select
                              aria-label="Thiết bị"
                              value={mode}
                              onChange={(e) => screen(e.target.value)}
                            >
                              {[
                                "Máy tính",
                                "Điện thoại",
                                "Tối",
                                "Chữ thuần",
                              ].map((v) => (
                                <option key={v}>{v}</option>
                              ))}
                            </select>
                            <div
                              className={
                                "em-paper" + (mode === "Tối" ? " night" : "")
                              }
                            >
                              {mode === "Chữ thuần"
                                ? content?.blocks.map((b) => b.text).join(" · ")
                                : content && (
                                    <Artwork
                                      art={content}
                                      narrow={mode === "Điện thoại"}
                                      footer={
                                        n.footer ? "VinaKIN · Hủy nhận" : ""
                                      }
                                    />
                                  )}
                            </div>
                          </details>
                        </>
                      )}
                    </>
                  )}
                  <label>
                    Góp ý cần xử lý
                    <input
                      disabled={!editable}
                      maxLength={180}
                      value={n.note}
                      onChange={(e) => update({ note: e.target.value })}
                    />
                  </label>
                  <small>
                    J / K chuyển khối · E sửa · Ctrl + Enter lưu và chuyển
                  </small>
                </>
              ) : (
                <p>Thêm một khối từ thanh công cụ.</p>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
  function target(k: string) {
    const i = steps.findIndex((x) => x.key === k);
    return k === "end"
      ? "Kết thúc"
      : i < 0
        ? "Chưa nối"
        : i + 1 + " · " + steps[i].kind;
  }
}

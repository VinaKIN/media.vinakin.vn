import {
  useState,
  useRef,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
  createContext,
  useContext,
} from "react";
import {
  CalendarDays,
  Check,
  Circle,
  ClipboardPlus,
  Plus,
  X,
  ChevronRight,
  Video,
} from "lucide-react";
import { positions, titles, type View } from "../../lib/group/model";
import {
  workKey,
  seedAgenda,
  agenda,
  changeWork,
  scoped,
  canAssign,
  dateLabel,
  dueLabel,
  localTime,
  late,
  status,
  workTitle,
  type Work,
  type Jump,
  jumpRoom,
} from "../../lib/group/chat-work";

export function Modal({
  close,
  label,
  children,
}: {
  close: () => void;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    el?.querySelector<HTMLElement>(
      'input[type="search"],textarea:not([readonly])',
    )?.focus();
    return () => {
      el?.close();
    };
  }, []);
  return (
    <dialog
      className="cw-modal"
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <div className="cw-heading">
          <h2>{label}</h2>
          <button
            type="button"
            className="vc-icon"
            onClick={close}
            aria-label="Đóng"
          >
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener("vk-agenda", update);
  window.addEventListener("pageshow", update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener("vk-agenda", update);
    window.removeEventListener("pageshow", update);
  };
}
function read() {
  try {
    return localStorage.getItem(workKey);
  } catch {
    return undefined;
  }
}
const initial = seedAgenda();
function decode(raw: string | null | undefined) {
  if (raw === null) return initial;
  try {
    return raw ? agenda.safeParse(JSON.parse(raw)).data : undefined;
  } catch {
    return undefined;
  }
}
export function useAgenda(v: View) {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const data = decode(raw);
  const [error, setError] = useState("");
  function save(next: Work) {
    try {
      const checked = data && changeWork(v, data, next);
      if (!checked || raw !== read()) throw Error();
      localStorage.setItem(workKey, JSON.stringify(checked));
      window.dispatchEvent(new Event("vk-agenda"));
      setError("");
      return true;
    } catch {
      setError(
        "Chưa thể lưu. Kiểm tra quyền, bộ nhớ hoặc mở lại công việc đã thay đổi.",
      );
      return false;
    }
  }
  return {
    items: scoped(v, data ?? []),
    error: data
      ? error
      : "Không đọc được lịch đã lưu. Đã khóa ghi để bảo vệ dữ liệu.",
    save,
    clear: () => setError(""),
  };
}
export type Editor = {
  kind: Work["kind"];
  project?: string;
  text?: string;
  previous?: Work;
};
export const NewFromMessage = createContext<((value: Editor) => void) | null>(
  null,
);
export function MessageTask({
  project,
  text,
}: {
  project: string;
  text: string;
}) {
  const open = useContext(NewFromMessage);
  return open ? (
    <button
      type="button"
      className="cw-from"
      title="Tạo việc từ tin nhắn"
      aria-label="Tạo việc từ tin nhắn"
      onClick={() => open({ project, text: text.slice(0, 180), kind: "task" })}
    >
      <ClipboardPlus size={15} />
    </button>
  ) : null;
}
export type AgendaProps = {
  v: View;
  items: Work[];
  edit: (editor: Editor) => void;
  save: (item: Work) => boolean;
  go: (dest: Jump) => void;
};
export function WorkDialog({
  v,
  editor,
  save,
  close,
  error,
}: {
  v: View;
  editor: Editor;
  save: AgendaProps["save"];
  close: () => void;
  error: string;
}) {
  const { kind, previous } = editor;
  const meeting = kind === "meeting";
  const [text, setText] = useState(previous?.text ?? editor.text ?? "");
  const [project, setProject] = useState(
    previous?.project ?? editor.project ?? v.projects[0]?.id ?? "",
  );
  const [owner, setOwner] = useState(previous?.owner ?? v.position);
  const [due, setDue] = useState(
    previous?.due ??
      localTime(new Date(Date.parse(v.now) + 3600000).toISOString()),
  );
  const disabled =
    !!previous && previous.author !== v.position && v.position !== "director";
  return (
    <Modal
      label={
        (previous ? "Chi tiết " : meeting ? "Tạo " : "Thêm ") +
        (meeting ? "lịch họp" : "công việc")
      }
      close={close}
    >
      <form
        className="cw-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (
            save({
              id: previous?.id ?? crypto.randomUUID(),
              kind,
              author: previous?.author ?? v.position,
              project,
              owner,
              due,
              text,
              done: previous?.done ?? false,
            })
          )
            close();
        }}
      >
        <label>
          {meeting ? "Chủ đề cuộc họp" : "Nội dung công việc"}
          <textarea
            required
            autoFocus
            readOnly={disabled}
            rows={3}
            value={text}
            placeholder="Nhập nội dung…"
            maxLength={180}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <label>
          Công trình
          <select
            disabled={disabled}
            value={project}
            required
            onChange={(e) => setProject(e.target.value)}
          >
            {v.projects.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Phụ trách
          <select
            disabled={disabled}
            value={owner}
            onChange={(e) => {
              const r = positions.find((x) => x === e.target.value);
              if (r) setOwner(r);
            }}
          >
            {positions
              .filter((p) => canAssign(v, p))
              .map((p) => (
                <option key={p} value={p}>
                  {titles[p]}
                </option>
              ))}
          </select>
        </label>
        <label>
          {meeting ? "Giờ bắt đầu" : "Thời hạn"} (giờ Việt Nam)
          <input
            disabled={disabled}
            required
            type="datetime-local"
            value={due}
            onChange={(e) => setDue(e.target.value)}
          />
        </label>
        <small>
          {previous
            ? "Người tạo · " + titles[previous.author]
            : "Chỉ lưu trên trình duyệt demo. Không gửi thông báo hay lời mời."}
        </small>
        {error && <p role="alert">{error}</p>}
        {!disabled && (
          <button
            type="submit"
            className="cw-primary"
            disabled={!text.trim() || !project || !due}
          >
            {previous
              ? "Lưu thay đổi"
              : meeting
                ? "Lưu lịch họp"
                : owner !== v.position
                  ? "Xác nhận giao việc"
                  : "Lưu công việc"}
          </button>
        )}
      </form>
    </Modal>
  );
}
export function AgendaList({
  v,
  items,
  edit,
  save,
  go,
  mode,
  initialFilter,
}: {
  mode: "calendar" | "meetings" | "tasks";
  initialFilter: string;
} & AgendaProps) {
  const [filter, choose] = useState(initialFilter || "Tất cả");
  const [date, setDate] = useState("");
  const events = items
    .filter(
      (w) =>
        (mode === "calendar" ||
          w.kind === (mode === "meetings" ? "meeting" : "task")) &&
        (!date || w.due.startsWith(date)) &&
        (filter === "Tất cả" ||
          (filter === "Đã xong"
            ? w.done
            : filter === "Của tôi"
              ? w.owner === v.position
              : filter === "Quá hạn"
                ? late(v, w)
                : !w.done)),
    )
    .sort((a, b) => a.due.localeCompare(b.due));
  return (
    <>
      <div className="cw-actions">
        {mode === "calendar" && (
          <>
            <input
              aria-label="Ngày xem"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            {date && <button onClick={() => setDate("")}>Mọi ngày</button>}
          </>
        )}
        {mode !== "tasks" && (
          <button
            className="cw-primary"
            onClick={() => edit({ kind: "meeting" })}
          >
            <CalendarDays size={16} />
            Tạo lịch họp
          </button>
        )}
        {mode !== "meetings" && (
          <button className="cw-primary" onClick={() => edit({ kind: "task" })}>
            <Plus size={16} />
            Thêm việc
          </button>
        )}
      </div>
      <div className="cw-tabs">
        {["Tất cả", "Của tôi", "Đang mở", "Quá hạn", "Đã xong"].map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => choose(f)}>
            {f}
          </button>
        ))}
      </div>
      {events.map((w, i) => {
        const p = v.projects.find((p) => p.id === w.project);
        return (
          <div key={w.id}>
            {events[i - 1]?.due.slice(0, 10) !== w.due.slice(0, 10) && (
              <h3 className="cw-day">{dateLabel(w.due)}</h3>
            )}
            <div className="cw-item">
              <button
                className="vc-icon"
                aria-label={(w.done ? "Mở lại " : "Hoàn thành ") + w.text}
                onClick={() => save({ ...w, done: !w.done })}
              >
                {w.done ? <Check size={18} /> : <Circle size={19} />}
              </button>
              <button
                className="cw-desc"
                onClick={() => edit({ kind: w.kind, previous: w })}
              >
                <strong>
                  {w.kind === "meeting" && <Video size={15} />} {w.text}
                </strong>
                <small>
                  {workTitle(v, w)} · {titles[w.owner]} · {dueLabel(w)}
                </small>
              </button>
              <span className={late(v, w) ? "cw-badge danger" : "cw-badge"}>
                {status(v, w)}
              </span>
              {p && (
                <button
                  className="vc-icon"
                  aria-label={"Mở phòng " + p.name}
                  onClick={() => go(jumpRoom(p))}
                >
                  <ChevronRight size={18} />
                </button>
              )}
            </div>
          </div>
        );
      })}
      {!events.length && <p className="vc-empty">Chưa có mục phù hợp.</p>}
    </>
  );
}

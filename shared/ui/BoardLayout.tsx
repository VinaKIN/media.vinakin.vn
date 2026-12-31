"use client";

import {
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  EyeOff,
  GripVertical,
  PanelsTopLeft,
  Settings2,
  Undo2,
  X,
} from "lucide-react";
import {
  boardKeys,
  cleanLayout,
  moveTile,
  saveBoard,
  type Tile,
  type BoardView,
  type Choice,
} from "./board-layout";
import { boardStyle } from "./board-style";

type Item = BoardView & { content: ReactNode };
type Draft = {
  common: boolean;
  template?: boolean;
  rows: Tile[];
  before: string | null;
  reset?: boolean;
};
const event = "vk-board-change";
const watch = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener(event, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(event, notify);
  };
};
const server = () => null;
function useStored(key: string) {
  return useSyncExternalStore(
    watch,
    () => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    server,
  );
}
function preview() {
  return typeof window === "undefined"
    ? undefined
    : (
        window as Window & {
          vkV5?: {
            mount?: boolean;
            profile?: string;
            current?: () => boolean;
            admin?: boolean;
          };
        }
      ).vkV5;
}

const widths = [2, 3, 4, 6],
  labels = ["1/3", "1/2", "2/3", "Toàn hàng"];
type Props = Choice & {
  cards: Item[];
  legacy?: Tile[];
  className?: string;
  settings?: ReactNode;
  title?: string;
  original?: ReactNode;
  template?: { board: string; title: string; cards: BoardView[] };
};

export function BoardLayout(props: Props) {
  const v = preview();
  const keys = boardKeys(props.board, props.user, v);
  return <Editor key={keys.mine} {...props} keys={keys} />;
}

function Editor({
  cards: live,
  keys,
  admin,
  legacy,
  original,
  settings,
  className,
  title,
  template,
  user,
}: Props & { keys: ReturnType<typeof boardKeys> }) {
  const v = preview();
  const alternate = template && boardKeys(template.board, user, v);
  const mine = useStored(keys.mine),
    common = useStored(keys.common);
  const other = useStored(alternate?.common ?? keys.common);
  const [draft, edit] = useState<Draft | null>(null);
  const [message, say] = useState("");
  const [over, target] = useState("");
  const start = useRef<HTMLButtonElement>(null);
  const cards: Item[] =
    draft?.template && template
      ? template.cards.map((c) => ({
          ...c,
          content: <div className="vb-sample">{c.title}</div>,
        }))
      : live;
  const byId = new Map(cards.map((c) => [c.id, c]));
  const factory = cards.map((c) => ({ id: c.id, width: c.width ?? 3 }));
  const preset = cleanLayout(factory, common);
  const current = cleanLayout(
    preset,
    mine ?? (legacy ? JSON.stringify(legacy) : null),
  );
  const rows = draft ? draft.rows.filter((t) => byId.has(t.id)) : current;
  const shown = rows.filter((t) => !t.hidden);
  const manage = admin && (!v || !!(v.mount && v.admin && v.current?.()));
  const personal = mine !== null ? mine !== "[]" : !!legacy;
  function begin(shared: boolean) {
    say("");
    edit({
      common: shared,
      rows: shared ? preset : current,
      before: shared ? common : mine,
    });
  }
  function finish(note: string) {
    edit(null);
    target("");
    say(note);
    requestAnimationFrame(() => start.current?.focus({ preventScroll: true }));
  }
  function save() {
    if (!draft) return;
    try {
      const active = preview();
      if (active && (!active.current?.() || !active.mount))
        throw Error("Phiên đã đổi. Hãy mở lại trang.");
      if (rows.length !== cards.length)
        throw Error("Danh sách đã thay đổi. Hủy bản sửa rồi mở lại.");
      saveBoard(
        localStorage,
        draft.template && alternate ? alternate : keys,
        draft.common,
        manage,
        draft.before,
        draft.reset ? null : rows,
        !!legacy,
      );
      window.dispatchEvent(new Event(event));
      finish(
        draft.common
          ? "Đã cập nhật mặc định trên trình duyệt này. Bố cục riêng được giữ nguyên."
          : draft.reset
            ? "Đang dùng mặc định."
            : "Đã lưu bố cục của tôi.",
      );
    } catch (e) {
      say(e instanceof Error ? e.message : "Không lưu được bố cục.");
    }
  }
  function set(rows: Tile[], note = "") {
    if (!draft) return;
    if (!rows.some((t) => !t.hidden)) return say("Cần giữ ít nhất một thẻ.");
    edit({ ...draft, rows, reset: false });
    say(note);
  }
  function update(id: string, values: Partial<Tile>) {
    set(rows.map((t) => (t.id === id ? { ...t, ...values } : t)));
  }
  function move(id: string, at: number) {
    if (!byId.has(id)) return;
    const next = moveTile(rows, id, at);
    set(
      next,
      byId.get(id)!.title +
        " · Vị trí " +
        (next.filter((t) => !t.hidden).findIndex((t) => t.id === id) + 1),
    );
  }
  if (!cards.length || (draft?.template && !manage)) return null;
  return (
    <div
      className="vk-board"
      data-edit={!!draft}
      onKeyDown={(e) => {
        if (
          draft &&
          e.key === "Escape" &&
          !document.querySelector("dialog[open]")
        ) {
          e.preventDefault();
          finish("");
        }
      }}
    >
      <style>{boardStyle}</style>
      <div className="vb-controls">
        {!draft ? (
          <>
            <button
              type="button"
              ref={start}
              onClick={() => begin(false)}
              title="Sắp xếp, đổi chiều rộng và chọn biểu đồ"
            >
              <PanelsTopLeft size={16} /> Bố cục
            </button>
            {manage && (
              <details
                className="vb-config"
                onBlur={(e) => {
                  if (
                    e.relatedTarget &&
                    !e.currentTarget.contains(e.relatedTarget)
                  )
                    e.currentTarget.open = false;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.currentTarget.open = false;
                    e.currentTarget.querySelector("summary")?.focus();
                  }
                }}
              >
                <summary>
                  <Settings2 size={16} /> Thiết lập
                </summary>
                <div>
                  <b>{title || "Thiết lập bảng"}</b>
                  <p>
                    Mẫu chung trên trình duyệt này. Người dùng chỉ thấy thẻ
                    thuộc quyền của mình.
                  </p>
                  <button type="button" onClick={() => begin(true)}>
                    Sửa bố cục mặc định
                  </button>
                  {template && (
                    <button
                      type="button"
                      onClick={() => {
                        say(
                          "Xem mẫu bằng tên biểu đồ. Không hiển thị số lương.",
                        );
                        const base = template.cards.map((c) => ({
                          id: c.id,
                          width: c.width ?? 3,
                        }));
                        edit({
                          common: true,
                          template: true,
                          rows: cleanLayout(base, other),
                          before: other,
                        });
                      }}
                    >
                      {template.title}
                    </button>
                  )}
                  {settings}
                </div>
              </details>
            )}
            <span>{personal ? "Cá nhân" : "Mặc định"}</span>
          </>
        ) : (
          <>
            <b>
              {draft.template
                ? template?.title
                : draft.common
                  ? "Mặc định chung"
                  : "Bố cục của tôi"}
            </b>
            <button
              type="button"
              onClick={() => {
                edit({
                  ...draft,
                  rows: draft.common ? factory : preset,
                  reset: true,
                });
                say("Bấm Lưu để áp dụng.");
              }}
            >
              <Undo2 size={15} />
              {draft.common ? "Mẫu ban đầu" : "Dùng mặc định"}
            </button>
            <button type="button" onClick={() => finish("")}>
              <X size={15} />
              Hủy
            </button>
            <button type="button" className="vb-save" onClick={save}>
              <Check size={16} />
              {draft.common ? "Lưu mặc định" : "Lưu"}
            </button>
          </>
        )}
        <span role="status">{message}</span>
      </div>
      {draft && (
        <div className="vb-hint">
          <span>
            Kéo thẻ hoặc dùng mũi tên. Kéo thanh trượt để đổi chiều rộng. Trên
            điện thoại, thẻ luôn xếp một cột.
          </span>
          <div>
            {rows.map((t) => (
              <label key={t.id}>
                <input
                  type="checkbox"
                  checked={!t.hidden}
                  onChange={() => update(t.id, { hidden: !t.hidden })}
                />
                {byId.get(t.id)?.title}
              </label>
            ))}
          </div>
        </div>
      )}
      {!draft && !common && !mine && original ? (
        original
      ) : (
        <div className={"vb-grid " + (className || "")}>
          {shown.map(({ id, width }, i) => {
            const item = byId.get(id)!;
            const shift = (n: number) =>
              move(
                id,
                rows.findIndex((t) => t.id === shown[i + n]?.id),
              );
            return (
              <div
                key={id}
                className="vb-tile"
                data-tile={id}
                data-wide={width === 6}
                data-over={over === id}
                style={{ "--vb-span": width } as CSSProperties}
                onDragOver={(e) => {
                  if (
                    draft &&
                    e.dataTransfer.types.includes("application/x-vk-tile")
                  ) {
                    e.preventDefault();
                    target(id);
                  }
                }}
                onDrop={(e) => {
                  if (
                    !draft ||
                    !e.dataTransfer.types.includes("application/x-vk-tile")
                  )
                    return;
                  e.preventDefault();
                  target("");
                  move(
                    e.dataTransfer.getData("application/x-vk-tile"),
                    rows.findIndex((t) => t.id === id),
                  );
                }}
              >
                {draft && (
                  <div className="vb-handle">
                    <span
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("application/x-vk-tile", id);
                      }}
                      onDragEnd={() => target("")}
                    >
                      <GripVertical size={17} />
                      {item.title}
                    </span>
                    <button
                      type="button"
                      aria-label={"Đưa lên · " + item.title}
                      disabled={!i}
                      onClick={() => shift(-1)}
                    >
                      <ArrowLeft size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label={"Đưa xuống · " + item.title}
                      disabled={i === shown.length - 1}
                      onClick={() => shift(1)}
                    >
                      <ArrowRight size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label={"Ẩn · " + item.title}
                      disabled={shown.length === 1}
                      onClick={() => update(id, { hidden: true })}
                    >
                      <EyeOff size={16} />
                    </button>
                    <label>
                      <input
                        type="range"
                        min="0"
                        max="3"
                        step="1"
                        value={widths.indexOf(width)}
                        aria-label={"Chiều rộng · " + item.title}
                        aria-valuetext={labels[widths.indexOf(width)]}
                        onChange={(e) =>
                          update(id, {
                            width: widths[Number(e.currentTarget.value)],
                          })
                        }
                      />
                      {labels[widths.indexOf(width)]}
                    </label>
                  </div>
                )}
                <div className="vb-content" inert={!!draft}>
                  {item.content}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Image as Photo,
  Mic,
  Plus,
  Sticker as Label,
  ThumbsUp,
  X,
} from "lucide-react";
import { emojis } from "../../../lib/group/chat-rooms";
import { gifs, stickerText } from "../../../lib/group/chat-extra";
import { PickSticker, Sticker } from "./parts";

const faces = [
  ...emojis,
  "😊",
  "🤣",
  "😍",
  "😢",
  "🎉",
  "👏",
  "💪",
  "🤝",
  "👋",
  "✨",
];
type Picker = "Nhãn dán" | "GIF" | "Biểu tượng cảm xúc";

export function MoreTools({
  expanded,
  toggle,
  full = false,
}: {
  expanded: boolean;
  toggle: () => void;
  full?: boolean;
}) {
  const name = full
    ? expanded
      ? "Đóng chức năng"
      : "Mở chức năng"
    : expanded
      ? "Thu gọn công cụ"
      : "Thêm công cụ";
  return (
    <button
      type="button"
      className="vm-plus"
      aria-label={name}
      title={name}
      aria-expanded={expanded}
      onClick={toggle}
    >
      {expanded ? <X /> : <Plus />}
    </button>
  );
}

export function MessageBar({
  children,
  input,
  active,
  disabled,
  full = false,
  sendLabel,
  expanded,
  toggle,
  record,
  photo,
  change,
  send,
}: {
  children: ReactNode;
  input: RefObject<HTMLTextAreaElement | null>;
  active: boolean;
  disabled: boolean;
  full?: boolean;
  sendLabel: string;
  expanded: boolean;
  toggle: () => void;
  record: () => void;
  photo: () => void;
  change: (value: string) => void;
  send: (preset?: string) => void;
}) {
  const [picker, show] = useState<Picker>();
  const [limit, warn] = useState(false);
  const choices = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (picker)
      choices.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [picker]);
  function trigger(name: Picker) {
    return {
      "aria-label": name,
      title: name,
      "aria-expanded": picker === name,
      onClick: () => {
        if (expanded) toggle();
        warn(false);
        show(picker === name ? undefined : name);
      },
    };
  }
  function insert(face: string) {
    const el = input.current;
    if (!el || el.readOnly) return;
    const { selectionStart: start, selectionEnd: end, value } = el;
    const next = value.slice(0, start) + face + value.slice(end);
    if (next.length > el.maxLength) {
      warn(true);
      return;
    }
    change(next);
    show(undefined);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + face.length, start + face.length);
    });
  }
  function pick(text: string) {
    if (disabled) return;
    show(undefined);
    send(text);
  }
  const label = active ? sendLabel : "Gửi lượt thích";
  return (
    <div
      className="vm-composer"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(undefined);
      }}
      onKeyDown={(e) => {
        if (picker && e.key === "Escape") {
          e.stopPropagation();
          show(undefined);
          e.currentTarget
            .querySelector<HTMLButtonElement>(
              ".vm-line button[aria-expanded=true]",
            )
            ?.focus();
        }
      }}
    >
      {picker && (
        <div
          ref={choices}
          className="vm-picker"
          role="group"
          aria-label={picker}
        >
          {picker === "Biểu tượng cảm xúc" ? (
            <>
              {faces.map((face) => (
                <button key={face} type="button" onClick={() => insert(face)}>
                  {face}
                </button>
              ))}
              {limit && (
                <small role="alert">Tin nhắn đã đạt giới hạn ký tự.</small>
              )}
            </>
          ) : picker === "GIF" ? (
            gifs.map((g) => (
              <button
                key={g.id}
                type="button"
                aria-label={"Gửi " + g.label}
                title={g.label}
                disabled={disabled}
                onClick={() => pick(stickerText(g.id))}
              >
                <Sticker text={stickerText(g.id)} />
              </button>
            ))
          ) : (
            <>
              <PickSticker pick={pick} />
              <button
                type="button"
                className="vm-small-gifs"
                onClick={() => show("GIF")}
              >
                GIF
              </button>
            </>
          )}
        </div>
      )}
      <div className={"vm-line" + (full ? "" : " vh-entry")}>
        {(active || full) && (
          <MoreTools
            full={full}
            expanded={expanded}
            toggle={() => {
              show(undefined);
              toggle();
            }}
          />
        )}
        {!active && (
          <>
            <button
              type="button"
              title="Ghi âm"
              aria-label="Ghi âm"
              onClick={() => {
                show(undefined);
                record();
              }}
            >
              <Mic className="vm-mic" />
            </button>
            <button
              type="button"
              title="Chọn ảnh"
              aria-label="Chọn ảnh"
              onClick={() => {
                show(undefined);
                photo();
              }}
            >
              <Photo className="vm-photo" />
            </button>
            <button type="button" {...trigger("Nhãn dán")}>
              <Label className="vm-sticker" />
            </button>
            <button type="button" {...trigger("GIF")}>
              <b className="vm-gif">GIF</b>
            </button>
          </>
        )}
        <div
          className="vm-field"
          onFocus={() => {
            if (document.activeElement === input.current) show(undefined);
          }}
        >
          {children}
          <button type="button" {...trigger("Biểu tượng cảm xúc")}>
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="currentColor"
              stroke="none"
            >
              <circle cx="12" cy="12" r="11" />
              <g fill="white">
                <circle cx="8.5" cy="9" r="1.35" />
                <circle cx="15.5" cy="9" r="1.35" />
              </g>
              <path
                d="M7 14q5 6 10 0"
                fill="none"
                stroke="white"
                strokeLinecap="round"
                strokeWidth="1.9"
              />
            </svg>
          </button>
        </div>
        <button
          type="button"
          className={full ? "vc-send" : "vh-primary"}
          aria-label={label}
          title={active ? sendLabel : label + " · " + sendLabel}
          disabled={disabled}
          onClick={() => {
            show(undefined);
            send(active ? undefined : "👍");
          }}
        >
          {active ? (
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              stroke="none"
              aria-hidden="true"
            >
              <path d="M2 3.5Q1.6 1.5 4 2.4L22 11Q23.5 12 22 13L4 21.6Q1.6 22.5 2 20.5L4.3 13.5L16 12L4.3 10.5Z" />
            </svg>
          ) : (
            <ThumbsUp fill="currentColor" />
          )}
          <span>{sendLabel}</span>
        </button>
      </div>
    </div>
  );
}

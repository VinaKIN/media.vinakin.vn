import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlarmClock,
  AtSign,
  Camera,
  ChartNoAxesColumn,
  CirclePlus,
  ClipboardList,
  FileText,
  IdCard,
  MessageSquareQuote,
  Mic,
  Paperclip,
  QrCode,
  Send,
  Smile,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { allName, emojis, memberName } from "../../../lib/group/chat-rooms";
import { textOf } from "../../../lib/group/chat-view";
import { fold } from "../../../lib/group/chat-work";
import { can, mediaHead } from "../../../lib/group/model";
import { Modal } from "../Agenda";
import { useHub } from "../HubContext";
import { QuickCommands } from "../HubTools";
import { useBack } from "../useBack";
import { usePhone } from "../usePhoneKeyboard";
import { useCurrent } from "./context";
import { saveDevice, useDevice } from "./store";

// Rooms where this person already confirmed who reads the shared side.
const agreed = new Set<string>();
const typed = /(^|\s)@([\p{L}\p{N} ]{0,24})$/u;

export function Compose() {
  const c = useCurrent()!,
    hub = useHub(),
    { room, me } = c,
    project = room.kind === "project",
    // Unsent text stays on the side it was written for.
    slot =
      me.id + "." + room.id + (c.split && c.side === "out" ? ".ngoai" : ""),
    staff = !me.outside,
    limit = project ? 1200 : 2000,
    phone = usePhone(),
    input = useRef<HTMLTextAreaElement>(null),
    kept = useDevice().drafts[slot],
    // Nothing typed since the room opened: show the unsent text kept earlier.
    [fresh, put] = useState<string>(),
    text = fresh ?? kept ?? "",
    [asking, ask] = useState(false),
    [attach, share] = useState(""),
    [tool, open] = useState<"mention" | "file" | "smile" | "quick" | null>(
      null,
    ),
    [more, setMore] = useState(false),
    [busy, hold] = useState(false);
  const shut = room.closed || (room.onlyLead && !c.helper);
  const internal = c.side === "in";
  useBack(more && phone, () => setMore(false));
  useEffect(() => {
    if (c.reply) input.current?.focus();
  }, [c.reply]);
  function setText(next: string) {
    put(next);
    saveDevice((d) => {
      const drafts = { ...d.drafts, [slot]: next };
      if (!next) delete drafts[slot];
      return { ...d, drafts };
    });
  }
  const add = (s: string) => {
    setText((text + s).slice(0, limit));
    input.current?.focus();
  };
  const files = project
    ? c.v.media.filter(
        (m) =>
          m.brand === c.v.projects.find((p) => p.id === room.id)?.brand &&
          mediaHead(c.v.media, m)?.id === m.id,
      )
    : [];
  const word = typed.exec(text)?.[2],
    named =
      word === undefined && tool !== "mention"
        ? []
        : [
            ...(staff ? [allName.slice(1)] : []),
            ...room.members
              .filter((m) => m.id !== me.id && (!internal || !m.outside))
              .map((m) => memberName(room, m.id)),
          ].filter((n) => fold(n).startsWith(fold(word ?? "")));
  async function post(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    if (hub && text.startsWith("/")) {
      if (hub.run(text)) setText("");
      return;
    }
    if (c.split && !internal && (attach || !agreed.has(slot))) return ask(true);
    await deliver();
  }
  async function deliver() {
    if (c.split && !internal) agreed.add(slot);
    ask(false);
    hold(true);
    const ok = await c.say(room.id, {
      text: text.trim(),
      internal,
      ...(c.reply ? { reply: c.reply.id } : {}),
      ...(attach ? { asset: attach } : {}),
    });
    hold(false);
    if (!ok) return;
    setText("");
    c.respond(undefined);
    share("");
    open(null);
    setMore(false);
    input.current?.focus();
  }
  if (shut)
    return (
      <p className="cr-shut-note">
        {room.closed
          ? "Nhóm đã đóng. Lịch sử vẫn xem được."
          : "Nhóm đang để chỉ trưởng nhóm được gửi."}
      </p>
    );
  const pop = (kind: typeof tool) => () => {
    open(tool === kind ? null : kind);
    if (kind === "mention" && tool !== kind) input.current?.focus();
  };
  type Do = { icon: LucideIcon; name: string; run: () => void; on?: boolean };
  const actions: Do[] = [
    {
      icon: AtSign,
      name: "Nhắc tên",
      run: pop("mention"),
      on: tool === "mention",
    },
    { icon: Smile, name: "Biểu cảm", run: pop("smile"), on: tool === "smile" },
    ...(project && can(c.v, "share")
      ? [
          {
            icon: Paperclip,
            name: "Tệp công trình",
            run: pop("file"),
            on: tool === "file",
          },
        ]
      : []),
    ...(hub
      ? [
          {
            icon: Camera,
            name: "Ảnh hiện trường",
            run: () => hub.open("capture"),
          },
          { icon: Mic, name: "Ghi âm riêng", run: () => hub.open("voice") },
        ]
      : []),
    ...(staff
      ? [
          {
            icon: MessageSquareQuote,
            name: "Mẫu câu",
            run: pop("quick"),
            on: tool === "quick",
          },
          // Records of the CRM never leave the company side.
          ...(internal
            ? [
                {
                  icon: IdCard,
                  name: "Thẻ hồ sơ",
                  run: () => c.show({ kind: "card" }),
                },
              ]
            : []),
          {
            icon: ClipboardList,
            name: "Giao việc",
            run: () => (hub ? hub.task() : c.show({ kind: "todo" })),
          },
          {
            icon: AlarmClock,
            name: "Nhắc hẹn",
            run: () => c.show({ kind: "remind" }),
          },
          {
            icon: ChartNoAxesColumn,
            name: "Bình chọn",
            run: () => c.show({ kind: "poll" }),
          },
          ...(room.kind === "direct"
            ? []
            : [
                {
                  icon: QrCode,
                  name: project ? "Mời đại lý" : "Mời người ngoài",
                  run: () => c.show({ kind: "invite" }),
                },
              ]),
        ]
      : []),
    ...(hub
      ? [{ icon: Zap, name: "Lệnh nhanh", run: () => hub.open("record") }]
      : []),
  ];
  return (
    <form
      className={
        "vc-compose" +
        (more ? " vc-open" : "") +
        " cr-plain" +
        (c.split && !internal ? " cr-to-out" : "")
      }
      onSubmit={post}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          open(null);
          c.respond(undefined);
        }
      }}
    >
      {asking && (
        <Modal
          label={project ? "Gửi cho đại lý" : "Gửi cho người ngoài"}
          close={() => ask(false)}
        >
          <p>{c.outside.join(", ")} sẽ đọc được nội dung này.</p>
          <p className="cw-preview">{text.trim()}</p>
          {attach && (
            <p>
              Tệp đính kèm ·{" "}
              {files.find((f) => f.id === attach)?.kind ?? "Đã khóa"}
            </p>
          )}
          <small>
            Chỉ hỏi ở tin đầu tiên của phòng này, và mỗi khi có tệp đính kèm.
          </small>
          <div className="cw-actions">
            <button type="button" onClick={() => ask(false)}>
              Xem lại
            </button>
            <button
              type="button"
              className="vc-send"
              onClick={deliver}
              disabled={
                busy || (!!attach && !files.some((f) => f.id === attach))
              }
            >
              Gửi
            </button>
          </div>
        </Modal>
      )}
      {hub && <QuickCommands text={text} change={setText} />}
      {c.reply && (
        <div className="ph-quote">
          <span>
            Trả lời <strong>{c.reply.who}</strong>: {textOf(c.reply)}
          </span>
          <button
            type="button"
            aria-label="Bỏ trích dẫn"
            onClick={() => c.respond(undefined)}
          >
            <X size={14} />
          </button>
        </div>
      )}
      {(!!named.length || (tool && tool !== "mention")) && (
        <div className={"vc-pop" + (tool === "smile" ? " ph-emoji" : "")}>
          {tool === "file" ? (
            files.map((f) => (
              <button
                type="button"
                key={f.id}
                onClick={() => {
                  share(f.id);
                  open(null);
                  input.current?.focus();
                }}
              >
                <FileText size={14} />
                {f.kind} · v{f.version}
              </button>
            ))
          ) : tool === "smile" ? (
            emojis.map((k) => (
              <button
                type="button"
                key={k}
                onClick={() => {
                  add(k);
                  open(null);
                }}
              >
                {k}
              </button>
            ))
          ) : tool === "quick" ? (
            <>
              {c.prefs.replies.map((r) => (
                <button
                  type="button"
                  key={r}
                  onClick={() => {
                    add(r);
                    open(null);
                  }}
                >
                  {r}
                </button>
              ))}
              <button
                type="button"
                className="cr-link"
                onClick={() => {
                  open(null);
                  c.show({ kind: "replies" });
                }}
              >
                Sửa mẫu câu…
              </button>
            </>
          ) : (
            named.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => {
                  const base =
                    word === undefined
                      ? text + (text && !/\s$/.test(text) ? " " : "")
                      : text.replace(typed, "$1");
                  setText((base + "@" + n + " ").slice(0, limit));
                  open(null);
                  input.current?.focus();
                }}
              >
                <AtSign size={14} />
                {n}
              </button>
            ))
          )}
          {tool === "file" && !files.length && (
            <small>Không có tệp khả dụng.</small>
          )}
        </div>
      )}
      {attach && (
        <button type="button" className="vc-chip" onClick={() => share("")}>
          <FileText size={14} />
          {files.find((f) => f.id === attach)?.kind ?? "Tệp đã khóa"}
          <X size={14} />
        </button>
      )}
      <button
        type="button"
        className="vc-icon vc-more"
        aria-label={more ? "Đóng chức năng" : "Mở chức năng"}
        aria-expanded={more}
        onClick={() => {
          setMore(!more);
          open(null);
          input.current?.blur();
        }}
      >
        <CirclePlus size={24} />
      </button>
      <textarea
        ref={input}
        aria-label="Tin nhắn"
        rows={1}
        maxLength={limit}
        value={text}
        readOnly={busy}
        placeholder={
          (c.split
            ? internal
              ? "Nhắn nội bộ"
              : project
                ? "Nhắn cho đại lý"
                : "Nhắn cho người ngoài"
            : phone
              ? "Nhắn tin"
              : "Nhập tin nhắn tới " + c.title) +
          (phone ? "" : hub ? "…  @ nhắc tên  / lệnh nhanh" : "…  @ nhắc tên")
        }
        onFocus={() => setMore(false)}
        onChange={(e) => {
          setText(e.target.value);
          open(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
      />
      <div className="vc-tools">
        <div className="vc-extra" role="group" aria-label="Chức năng">
          {actions.map(({ icon: Icon, name, run, on }) => (
            <button
              key={name}
              type="button"
              className="vc-icon"
              title={name}
              aria-expanded={on}
              onClick={() => {
                setMore(false);
                run();
              }}
            >
              <Icon size={18} aria-hidden />
              <span>{name}</span>
            </button>
          ))}
        </div>
        <button
          type="submit"
          disabled={!text.trim() || busy}
          className="vc-send"
          aria-label="Gửi"
        >
          <Send size={16} />
          <span>Gửi</span>
        </button>
      </div>
    </form>
  );
}

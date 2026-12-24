import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlarmClock,
  AtSign,
  ChartNoAxesColumn,
  CirclePlus,
  ClipboardList,
  FileText,
  IdCard,
  LockKeyhole,
  MessageSquareQuote,
  Paperclip,
  Send,
  Smile,
  Users,
  X,
} from "lucide-react";
import { allName, emojis, memberName } from "../../../lib/group/chat-rooms";
import { textOf } from "../../../lib/group/chat-view";
import { fold } from "../../../lib/group/chat-work";
import { can, mediaHead } from "../../../lib/group/model";
import { Modal } from "../Agenda";
import { useHub } from "../HubContext";
import { ComposerTools, QuickCommands } from "../HubTools";
import { usePhone } from "../usePhoneKeyboard";
import { useCurrent } from "./context";
import { saveDevice, useDevice } from "./store";

// Rooms where this person switched the question off, until the page closes.
const agreed = new Set<string>();
const typed = /(^|\s)@([\p{L}\p{N} ]{0,24})$/u;

export function Compose() {
  const c = useCurrent()!,
    hub = useHub(),
    { room, me } = c,
    project = room.kind === "project",
    slot = me.id + "." + room.id,
    staff = !me.outside,
    limit = project ? 1200 : 2000,
    phone = usePhone(),
    input = useRef<HTMLTextAreaElement>(null),
    kept = useDevice().drafts[slot],
    // Nothing typed since the room opened: show the unsent text kept earlier.
    [fresh, put] = useState<string>(),
    text = fresh ?? kept ?? "",
    [inside, scope] = useState(staff),
    [asking, ask] = useState(false),
    [again, stop] = useState(false),
    [attach, share] = useState(""),
    [tool, open] = useState<"mention" | "file" | "smile" | "quick" | null>(
      null,
    ),
    [more, setMore] = useState(false),
    [busy, hold] = useState(false);
  const shut = room.closed || (room.onlyLead && !c.helper);
  // A quote of an internal message can only be sent to insiders.
  const locked = !!c.reply?.internal,
    internal = staff && (inside || locked || !c.outside.length),
    outName = project ? "Cùng đại lý" : "Người ngoài";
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
    if (staff && !internal && !agreed.has(slot)) return ask(true);
    await deliver();
  }
  async function deliver() {
    if (again) agreed.add(slot);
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
    if (!agreed.has(slot)) scope(staff);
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
  return (
    <form
      className={
        "vc-compose" +
        (more ? " vc-open" : "") +
        (!staff || !c.outside.length ? " cr-plain" : "") +
        (text.length > 14 || text.includes("\n") ? " vc-long" : "")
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
          label={"Xác nhận gửi " + (project ? "cùng đại lý" : "ra ngoài")}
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
          <label className="cr-check">
            <input
              type="checkbox"
              checked={again}
              onChange={(e) => stop(e.target.checked)}
            />
            Không hỏi lại trong phòng này đến khi đóng trang
          </label>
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
        aria-label={more ? "Đóng công cụ" : "Mở công cụ: nhắc tên, tệp, ảnh"}
        aria-expanded={more}
        onClick={() => {
          setMore(!more);
          open(null);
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
          phone
            ? "Nhắn tin"
            : "Nhập tin nhắn tới " +
              c.title +
              (hub ? "…  @ nhắc tên  / lệnh nhanh" : "…  @ nhắc tên")
        }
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
        <div className="vc-extra">
          <button
            className="vc-icon"
            type="button"
            title="Nhắc tên"
            aria-label="Nhắc tên"
            aria-expanded={tool === "mention"}
            onClick={pop("mention")}
          >
            <AtSign size={17} />
          </button>
          {!hub && (
            <button
              className="vc-icon"
              type="button"
              title="Biểu cảm"
              aria-label="Biểu cảm"
              aria-expanded={tool === "smile"}
              onClick={pop("smile")}
            >
              <Smile size={17} />
            </button>
          )}
          {project && can(c.v, "share") && (
            <button
              type="button"
              className="vc-icon"
              title="Chia sẻ tài sản"
              aria-label="Chia sẻ tài sản"
              aria-expanded={tool === "file"}
              onClick={pop("file")}
            >
              <Paperclip size={17} />
            </button>
          )}
          {hub && <ComposerTools insert={add} />}
          {staff && (
            <>
              <button
                type="button"
                className="vc-icon"
                title="Mẫu câu trả lời"
                aria-label="Mẫu câu trả lời"
                aria-expanded={tool === "quick"}
                onClick={pop("quick")}
              >
                <MessageSquareQuote size={17} />
              </button>
              <button
                type="button"
                className="vc-icon"
                title="Gửi thẻ khách, báo giá, đơn, hàng hóa"
                aria-label="Gửi thẻ khách, báo giá, đơn, hàng hóa"
                onClick={() => c.show({ kind: "card" })}
              >
                <IdCard size={17} />
              </button>
              <button
                type="button"
                className="vc-icon"
                title="Tạo bình chọn"
                aria-label="Tạo bình chọn"
                onClick={() => c.show({ kind: "poll" })}
              >
                <ChartNoAxesColumn size={17} />
              </button>
              <button
                type="button"
                className="vc-icon"
                title="Nhắc hẹn trong phòng"
                aria-label="Nhắc hẹn trong phòng"
                onClick={() => c.show({ kind: "remind" })}
              >
                <AlarmClock size={17} />
              </button>
              {!hub && (
                <button
                  type="button"
                  className="vc-icon"
                  title="Thêm việc cần làm"
                  aria-label="Thêm việc cần làm"
                  onClick={() => c.show({ kind: "todo" })}
                >
                  <ClipboardList size={17} />
                </button>
              )}
            </>
          )}
        </div>
        {staff && !!c.outside.length && (
          <label className={"vc-scope" + (internal ? "" : " vc-shared")}>
            {internal ? <LockKeyhole size={14} /> : <Users size={15} />}
            <span aria-hidden>{internal ? "Nội bộ" : outName}</span>
            <select
              aria-label="Phạm vi tin nhắn"
              disabled={locked}
              value={internal ? "private" : "shared"}
              onChange={(e) => {
                scope(e.target.value === "private");
                open(null);
              }}
            >
              <option value="private">Nội bộ</option>
              <option value="shared">{outName}</option>
            </select>
          </label>
        )}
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

"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  AtSign,
  Check,
  ChevronDown,
  CircleAlert,
  CirclePlus,
  ClipboardCheck,
  FileText,
  Info,
  LockKeyhole,
  MessageCircle,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  Users,
  X,
} from "lucide-react";
import { ThemeButton, useTheme } from "../crm/Appearance";
import { LauncherButton, LauncherMenu } from "../crm/Launcher";
import { useGroup } from "../crm/useGroup";
import {
  can,
  eventLabel,
  mediaHead,
  positions,
  timeline,
  titles,
  type Action,
  type Position,
  type Project,
  type View,
} from "../../lib/group/model";

import { HubScope, useHub } from "./HubContext";
import {
  HubFrame,
  RoomInfo,
  RoomTools,
  MessageTools,
  ComposerTools,
  QuickCommands,
} from "./HubTools";
import { usePhone, usePhoneKeyboard } from "./usePhoneKeyboard";
import { Workspace } from "./Workspace";
import { MessageTask, Modal } from "./Agenda";
import { fold, handles, pending } from "../../lib/group/chat-work";

const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Asia/Ho_Chi_Minh",
});
const timeFormat = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Ho_Chi_Minh",
});
const clock = (iso: string) => timeFormat.format(new Date(iso));
const day = (iso: string) => dateFormat.format(new Date(iso));
const initials = (value: string) =>
  value
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
const filters = ["Tất cả", "Nhắc tôi", "Chờ duyệt"];
type InboxProps = {
  live?: boolean;
  portable?: boolean;
  showDetails?: boolean;
  selected?: string;
};
type Thread = ReturnType<typeof timeline>;
type RoomProps = {
  v: View;
  p: Project;
  thread: Thread;
  busy: boolean;
  submit: (action: Action) => Promise<boolean>;
};

function Avatar({ label }: { label: string }) {
  const variant =
    Array.from(label).reduce((n, ch) => n + ch.charCodeAt(0), 0) % 5;
  return (
    <span aria-hidden className={"vc-avatar tone-" + variant}>
      {initials(label)}
    </span>
  );
}
export default function ChatApp({
  live = false,
  portable = false,
  selected,
  showDetails = false,
}: InboxProps) {
  const {
    current: v,
    send,
    error,
    refresh,
    switchRole,
    busy,
  } = useGroup(live, false, "vk.chat.position");
  const [light, toggleTheme] = useTheme();
  const app = useRef<HTMLDivElement>(null);
  usePhoneKeyboard(app);
  const [searching, setSearch] = useState(false);
  const [id, choose] = useState(selected);
  const [filter, tab] = useState(0);
  const [query, search] = useState("");
  const [pane, show] = useState<"auto" | "list" | "room" | "details">(
    selected ? (showDetails && !live ? "details" : "room") : "auto",
  );
  const rooms = v?.projects.map((p) => ({ p, thread: timeline(v, p) })) ?? [];
  const chosen = rooms.find((r) => r.p.id === id) ?? rooms[0];
  const visible = v
    ? rooms.filter(({ thread: t, p }) => {
        const mentions = t.events.some(
          (e) =>
            e.action.op === "message" &&
            e.action.text.includes(handles[v.position]),
        );
        const needle = fold(query);
        if (filter === 1 && !mentions) return false;
        if (filter === 2 && (!pending(v, t) || v.now >= p.until)) return false;
        return (
          !needle ||
          fold(p.name).includes(needle) ||
          t.events.some((e) => fold(eventLabel(e.action)).includes(needle))
        );
      })
    : [];
  const toggleInfo = () =>
    show(
      pane === "details" ||
        (pane === "auto" &&
          window.matchMedia(
            live ? "(min-width: 1120px)" : "(min-width: 1206px)",
          ).matches)
        ? "room"
        : "details",
    );
  const room =
    v && chosen
      ? {
          v,
          p: chosen.p,
          thread: chosen.thread,
          busy,
          submit: (action: Action) =>
            send({
              op: "append",
              project: chosen.p.id,
              revision: chosen.thread.revision,
              action,
            }),
        }
      : null;

  const inbox = v ? (
    <HubFrame>
      <section className="vc-inbox" aria-label="Hộp thư">
        <div className="vc-inbox-head">
          <h2>
            Hộp thư <span>{rooms.length}</span>
          </h2>
          <label className="vc-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Tìm cuộc trò chuyện, tin nhắn"
              aria-label="Tìm cuộc trò chuyện, tin nhắn"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="vc-tabs">
            {filters.map((f, i) => (
              <button
                aria-pressed={filter === i}
                onClick={() => tab(i)}
                key={f}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="vc-scroll">
          {visible.map(({ p, thread: t }) => {
            const last = t.events.at(-1);
            const note = [...t.events]
              .reverse()
              .find((e) => e.action.op === "message");
            return (
              <button
                key={p.id}
                className="vc-thread"
                aria-current={p.id === chosen?.p.id ? "true" : undefined}
                onClick={() => {
                  choose(p.id);
                  show("auto");
                  if (window.matchMedia("(max-width: 760px)").matches)
                    show("room");
                }}
              >
                <Avatar label={p.name} />
                <span className="vc-thread-text">
                  <span>
                    <strong>{p.name}</strong>
                    <time>{clock(last?.at ?? p.at)}</time>
                  </span>
                  <small>
                    {note ? eventLabel(note.action) : "Chưa có tin nhắn"}
                  </small>
                  {pending(v, t) && v.now < p.until && (
                    <em>
                      <ClipboardCheck size={13} />
                      Cần bạn duyệt
                    </em>
                  )}
                </span>
              </button>
            );
          })}
          {!visible.length && (
            <p className="vc-empty">Không có cuộc trò chuyện phù hợp.</p>
          )}
        </div>
      </section>
      {room ? (
        <div key={v.position + room.p.id} className="vc-conversation">
          <div className="vc-room-head">
            <button
              className="vc-icon vc-back"
              aria-label="Về hộp thư"
              onClick={() => show("list")}
            >
              <ArrowLeft size={20} />
            </button>
            <Avatar label={room.p.name} />
            <div>
              <h2>{room.p.name}</h2>
              <small>
                Nhóm trao đổi ·{" "}
                {
                  room.thread.events.filter((e) => e.action.op === "message")
                    .length
                }{" "}
                tin nhắn
              </small>
            </div>
            <RoomTools />
            <button
              className="vc-icon vc-info"
              aria-label="Thông tin hội thoại"
              aria-controls="vc-details"
              onClick={toggleInfo}
            >
              <Info size={21} />
            </button>
          </div>
          <Messages {...room} />
          <Composer {...room} />
        </div>
      ) : (
        <div className="vc-empty">
          <MessageCircle />
          Chưa có cuộc trò chuyện nào.
        </div>
      )}
      {room && (
        <RoomInfo close={() => show("room")}>
          <section
            className="vc-details"
            aria-label="Thông tin hội thoại"
            id="vc-details"
            key={room.p.id + v.position + room.thread.revision}
          >
            <div className="vc-detail-head">
              <h2>Thông tin hội thoại</h2>
              <button
                className="vc-icon"
                aria-label="Đóng thông tin"
                onClick={() => show("room")}
              >
                <X size={18} />
              </button>
            </div>
            <Details {...room} />
          </section>
        </RoomInfo>
      )}
    </HubFrame>
  ) : null;
  return (
    <div
      ref={app}
      className={"vc-app " + (light ? "vc-day" : "vc-dark") + " pane-" + pane}
    >
      <LauncherMenu chat portable={portable} light={light} />
      <header className="vc-top">
        <div className="vc-brand">
          <span className="vc-logo" aria-hidden />
          <h1>
            VINAKIN <span>CHAT</span>
          </h1>
          <LauncherButton />
        </div>
        {!live && v && (
          <button
            className="cw-search"
            aria-label="Tìm kiếm trong Chat"
            onClick={() => setSearch(true)}
          >
            <Search size={16} />
            <span>Tìm tin nhắn, công việc, tài liệu…</span>
            <kbd>Ctrl K</kbd>
          </button>
        )}
        <div className="vc-controls">
          {!live && <span className="vc-demo">Bản demo</span>}
          {live && (
            <button
              className="vc-icon"
              aria-label="Tải lại tin nhắn"
              onClick={refresh}
            >
              <RefreshCw size={17} />
            </button>
          )}
          <ThemeButton className="vc-icon" light={light} toggle={toggleTheme} />
          {v &&
            (live ? (
              <strong>{titles[v.position]}</strong>
            ) : (
              <label className="vc-role">
                <select
                  aria-label="Vai trò demo trong Chat"
                  disabled={busy}
                  value={v.position}
                  onChange={(e) => {
                    const r = positions.find((p) => p === e.target.value);
                    if (r) {
                      switchRole(r);
                      setSearch(false);
                      choose(selected);
                      show(
                        selected
                          ? showDetails && !live
                            ? "details"
                            : "room"
                          : "auto",
                      );
                      tab(0);
                      search("");
                    }
                  }}
                >
                  {positions.map((r) => (
                    <option key={r} value={r}>
                      {titles[r]}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} />
              </label>
            ))}
        </div>
      </header>
      {error && (
        <div className="vc-alert" role="alert">
          <CircleAlert size={16} />
          {error}
        </div>
      )}
      {!v ? (
        <p className="vc-empty" role="status">
          {error ? "Hộp thư chưa khả dụng." : "Đang mở hộp thư…"}
        </p>
      ) : live ? (
        inbox
      ) : (
        <Workspace
          key={v.position}
          v={v}
          selected={selected}
          light={light}
          toggleTheme={toggleTheme}
          searching={searching}
          setSearch={setSearch}
          openRoom={(pid, details) => {
            choose(pid);
            tab(0);
            search("");
            show(
              details
                ? "details"
                : window.matchMedia("(max-width: 760px)").matches
                  ? "room"
                  : "auto",
            );
          }}
        >
          {room ? (
            <HubScope
              key={room.p.id + room.v.position}
              room={{
                ...room,
                forward: async (target, text) => {
                  const dest = rooms.find((r) => r.p.id === target);
                  if (!dest || target === room.p.id || !can(room.v, "internal"))
                    return false;
                  return send({
                    op: "append",
                    project: target,
                    revision: dest.thread.revision,
                    action: { op: "message", internal: true, text },
                  });
                },
              }}
              show={(info) => show(info ? "details" : "room")}
            >
              {inbox}
            </HubScope>
          ) : (
            inbox
          )}
        </Workspace>
      )}
    </div>
  );
}

function Messages({ v, thread, p }: RoomProps) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = list.current;
    if (!panel) return;
    const move = () => {
      panel.scrollTop = panel.scrollHeight;
    };
    move();
    if (typeof ResizeObserver === "undefined") return;
    const whenVisible = new ResizeObserver(() => {
      if (panel.clientHeight) move();
    });
    whenVisible.observe(panel);
    return () => whenVisible.disconnect();
  }, [thread.events.length]);
  return (
    <div className="vc-log" ref={list} role="log" aria-label="Tin nhắn">
      {thread.events.map((e, i) => {
        const a = e.action;
        const asset =
          a.op === "message" && a.asset
            ? v.media.find((m) => m.id === a.asset)
            : undefined;
        const own = e.position === v.position;
        return (
          <div key={e.id} id={"event-" + e.id}>
            {(i === 0 || day(thread.events[i - 1].at) !== day(e.at)) && (
              <div className="vc-date">
                <span>{day(e.at)}</span>
              </div>
            )}
            {a.op === "message" ? (
              <div className={"vc-msg" + (own ? " vc-own" : "")}>
                {!own && <Avatar label={titles[e.position]} />}
                <div>
                  <small>
                    {own ? "Bạn" : titles[e.position]} · {clock(e.at)}{" "}
                    <MessageTask project={p.id} text={a.text} />
                    <MessageTools event={e} />
                    {a.internal && (
                      <span>
                        <LockKeyhole size={11} />
                        Nội bộ
                      </span>
                    )}
                  </small>
                  <div className="vc-bubble">
                    {a.text
                      .split(/(@GiamDoc|@QLKD|@Sale|@DaiLy)/)
                      .map((part, k) =>
                        /^@(GiamDoc|QLKD|Sale|DaiLy)$/.test(part) ? (
                          <b key={k}>{part}</b>
                        ) : (
                          part
                        ),
                      )}
                    {asset && (
                      <span className="vc-attachment">
                        <FileText size={15} />
                        {asset.kind} · v{asset.version}
                        {mediaHead(v.media, asset)?.id !== asset.id
                          ? " · Đã khóa"
                          : ""}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <p className="vc-event">
                <ClipboardCheck size={14} />
                {titles[e.position]} · {eventLabel(a)}
              </p>
            )}
          </div>
        );
      })}
      {!thread.events.length && (
        <p className="vc-empty">Hãy gửi tin nhắn đầu tiên cho nhóm.</p>
      )}
    </div>
  );
}

function Composer({ v, p, submit, busy }: RoomProps) {
  const [text, setText] = useState("");
  const [preview, confirmShare] = useState(false);
  const [inside, scope] = useState(can(v, "internal"));
  const hub = useHub();
  const internal = (inside || !!hub?.locked) && can(v, "internal");
  const prefix = hub?.reply
    ? "↪ " + titles[hub.reply.position] + " · " + hub.quote + "\n"
    : "";
  const payload = prefix + text.trim();
  const [attach, share] = useState("");
  const [tool, open] = useState<"mention" | "file" | null>(null);
  const [more, setMore] = useState(false);
  const phone = usePhone();
  const input = useRef<HTMLTextAreaElement>(null);
  const files = v.media.filter(
    (m) => m.brand === p.brand && mediaHead(v.media, m)?.id === m.id,
  );
  async function post(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    if (hub && text.startsWith("/")) {
      if (hub.run(text)) setText("");
      return;
    }
    if (payload.length > 1200) return;
    if (!internal && can(v, "internal")) {
      confirmShare(true);
      return;
    }
    await deliver();
  }
  async function deliver() {
    if (!text.trim() || busy) return;
    confirmShare(false);
    if (
      await submit({
        op: "message",
        text: payload,
        internal,
        ...(attach ? { asset: attach } : {}),
      })
    ) {
      setText("");
      hub?.respond(undefined);
      scope(can(v, "internal"));
      share("");
      open(null);
      setMore(false);
      input.current?.focus();
    }
  }
  if (!can(v, "message"))
    return <p className="vc-empty">Bạn có quyền xem hội thoại này.</p>;
  return (
    <form
      className={
        "vc-compose" +
        (more ? " vc-open" : "") +
        (text.length > 14 || text.includes("\n") ? " vc-long" : "")
      }
      onSubmit={post}
      onKeyDown={(e) => {
        if (e.key === "Escape") open(null);
      }}
    >
      {preview && (
        <Modal
          label="Xác nhận gửi cùng đại lý"
          close={() => confirmShare(false)}
        >
          <p>
            Nhóm {p.name} và đại lý có quyền xem phòng sẽ đọc được nội dung này.
          </p>
          <p className="cw-preview">{payload}</p>
          {hub && (
            <small>
              Chỉ gửi đoạn trên và tệp đã chọn. Ghi chú, việc nội bộ và lịch sử
              khác không được gửi.
            </small>
          )}
          {attach && (
            <p>
              Tệp đính kèm ·{" "}
              {files.find((f) => f.id === attach)?.kind ?? "Đã khóa"}
            </p>
          )}
          <div className="cw-actions">
            <button type="button" onClick={() => confirmShare(false)}>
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
              Gửi cùng đại lý
            </button>
          </div>
        </Modal>
      )}
      {hub && <QuickCommands text={text} change={setText} />}
      {hub?.reply && (
        <div className="ph-quote">
          <span>{prefix}</span>
          <button
            type="button"
            aria-label="Bỏ trích dẫn"
            onClick={() => hub.respond(undefined)}
          >
            <X size={14} />
          </button>
        </div>
      )}
      {payload.length > 1200 && (
        <small role="alert">
          Rút ngắn tin nhắn và trích dẫn còn 1.200 ký tự.
        </small>
      )}
      {tool && (
        <div className="vc-pop">
          {tool === "mention"
            ? positions
                .filter(
                  (r) => r !== v.position && (!internal || r !== "dealer"),
                )
                .map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setText(
                        (t) =>
                          (t.endsWith("@")
                            ? t.slice(0, -1)
                            : t + (t && !t.endsWith(" ") ? " " : "")) +
                          handles[r] +
                          " ",
                      );
                      open(null);
                      input.current?.focus();
                    }}
                  >
                    <AtSign size={14} />
                    {titles[r]}
                  </button>
                ))
            : files.map((f) => (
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
              ))}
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
        rows={2}
        maxLength={1200}
        value={text}
        readOnly={busy}
        placeholder={
          phone
            ? "Nhắn tin"
            : hub
              ? "Nhập tin nhắn…  @ nhắc tên  / lệnh nhanh"
              : "Nhập tin nhắn…  @ để nhắc tên"
        }
        onChange={(e) => {
          setText(e.target.value);
          open(e.target.value.endsWith("@") ? "mention" : null);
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
            onClick={() => open(tool === "mention" ? null : "mention")}
          >
            <AtSign size={18} />
          </button>
          {can(v, "share") && (
            <button
              type="button"
              className="vc-icon"
              title="Chia sẻ tài sản"
              aria-label="Chia sẻ tài sản"
              aria-expanded={tool === "file"}
              onClick={() => open(tool === "file" ? null : "file")}
            >
              <Paperclip size={18} />
            </button>
          )}
          {hub && (
            <ComposerTools
              insert={(s) => {
                setText((t) => (t + s).slice(0, 1200));
                input.current?.focus();
              }}
            />
          )}
        </div>
        <label className={"vc-scope" + (internal ? "" : " vc-shared")}>
          {internal ? <LockKeyhole size={14} /> : <Users size={15} />}
          <span aria-hidden>{internal ? "Nội bộ" : "Cùng đại lý"}</span>
          <select
            aria-label="Phạm vi tin nhắn"
            disabled={!!hub?.locked}
            value={internal ? "private" : "shared"}
            onChange={(e) => {
              scope(e.target.value === "private");
              open(null);
            }}
          >
            {can(v, "internal") && <option value="private">Nội bộ</option>}
            <option value="shared">Cùng đại lý</option>
          </select>
        </label>
        <button
          type="submit"
          disabled={!text.trim() || busy || payload.length > 1200}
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

function Details({ v, p, thread: t, busy, submit }: RoomProps) {
  const [reason, write] = useState("");
  const participants = Array.from(
    new Set<Position>([...t.events.map((e) => e.position), v.position]),
  );
  const files = v.media.filter((f) =>
    t.events.some((e) => e.action.op === "message" && e.action.asset === f.id),
  );
  return (
    <div className="vc-scroll">
      <div className="vc-profile">
        <Avatar label={p.name} />
        <strong>{p.name}</strong>
        <small>Agentwork · Trao đổi nhóm</small>
      </div>
      {t.sample && (
        <section className="vc-approval">
          <h3>
            <ClipboardCheck size={17} />
            Phê duyệt trong nhóm
          </h3>
          <p>
            {t.sample.finish} · {t.sample.light} · Bản vẽ v{t.file?.version}
          </p>
          {t.obsolete ? (
            <small>Bản cũ đã khóa</small>
          ) : v.now >= p.until ? (
            <small>Đã hết hạn bảo vệ</small>
          ) : pending(v, t) ? (
            <>
              <textarea
                rows={2}
                aria-label="Lý do trả mẫu"
                placeholder="Lý do nếu trả mẫu…"
                maxLength={320}
                value={reason}
                onChange={(e) => write(e.target.value)}
              />
              <div className="vc-decide">
                <button
                  disabled={busy || !reason.trim()}
                  onClick={() =>
                    submit({ op: "review", accept: false, reason })
                  }
                >
                  Trả mẫu
                </button>
                <button
                  className="vc-send"
                  disabled={busy}
                  onClick={() =>
                    submit({ op: "review", accept: true, reason: "" })
                  }
                >
                  <Check size={14} />
                  Duyệt mẫu
                </button>
              </div>
            </>
          ) : (
            <small>
              {t.reason
                ? "Đã trả mẫu · " + t.reason
                : t.phase >= 4
                  ? "Đã duyệt mẫu"
                  : t.label}
            </small>
          )}
        </section>
      )}
      <section className="vc-block">
        <h3>
          <Users size={16} />
          Đã tham gia · {participants.length}
        </h3>
        {participants.map((r) => (
          <div className="vc-person" key={r}>
            <Avatar label={titles[r]} />
            <span>
              {titles[r]}
              {r === v.position ? " (Bạn)" : ""}
              <small>{handles[r]}</small>
            </span>
          </div>
        ))}
      </section>
      <section className="vc-block">
        <h3>
          <Paperclip size={16} />
          Tệp đã chia sẻ · {files.length}
        </h3>
        {files.map((m) => (
          <div key={m.id} className="vc-attachment">
            <FileText size={16} />
            {m.kind} · v{m.version}
            {mediaHead(v.media, m)?.id !== m.id ? " · Đã khóa" : ""}
          </div>
        ))}
        {!files.length && <small>Chưa có tệp được chia sẻ.</small>}
      </section>
    </div>
  );
}

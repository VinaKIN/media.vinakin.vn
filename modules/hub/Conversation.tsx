import { useRef, useState, useEffect } from "react";
import {
  AtSign,
  ClipboardPlus,
  LockKeyhole,
  Reply,
  Send,
  Share2,
  CheckCheck,
  Users,
  Sparkles,
  Ellipsis,
  Paperclip,
  Camera,
  ImagePlus,
  Mic,
  ChartNoAxesColumn,
  FolderOpen,
} from "lucide-react";
import { MessageBar, MoreTools } from "../../components/chat/rooms/MessageBar";
import { Sticker } from "../../components/chat/rooms/parts";
import { stickerOf } from "../../lib/group/chat-extra";
import type { Hub } from "./state";
import { saveDevice, useDevice } from "../../components/chat/rooms/store";
import { canShare, key, type Thread } from "./logic/inbox";
import {
  isOutside,
  memberName,
  type Message,
  hasOutside,
} from "../../lib/group/chat-rooms";
import { partText } from "../../lib/group/chat-parts";
import { useAttach } from "../../components/chat/rooms/Attach";
import { MessageActions, QuickPoll, RichMessage } from "./MessageActions";
import { RoomGuide, RoomCRM } from "./RoomGuide";
import { noContact } from "../../lib/crm/web-view";
import {
  assistantCommand,
  unfinishedCommand,
  reviewRisks,
} from "./logic/guided";
import { PromiseAction } from "./Guided";
import { timeline } from "../../lib/group/model";
import { awaiting, customerOf, type Agent } from "./logic/attention";
import { link, day } from "./logic/overview";

export function Conversation({
  h,
  t,
  next,
  focusMessage,
}: {
  h: Hub;
  t: Thread;
  next?: () => void;
  focusMessage?: string;
}) {
  const { me, chat, subject } = h,
    { room: r, messages } = t;
  const [more, setMore] = useState("");
  const [expandedTools, setExpandedTools] = useState(false);
  const [external, toggle] = useState(false);
  const out = external && hasOutside(r);
  const customer = customerOf(h.db, t);
  const blocked = customer && noContact(customer);
  const slot = me.id + "." + r.id + (out ? ".ngoai" : "");
  const box = useAttach();
  const [guide, openGuide] = useState<{
    agent?: Agent;
    query: string;
    people: boolean;
    typing: boolean;
  }>();
  const [answered, replySent] = useState(false);
  const [ack, acceptRisk] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [panel, show] = useState("");
  const [target, inspect] = useState("");
  const [confirm, verify] = useState(false);
  const capture = useRef<HTMLInputElement>(null);
  const timer = useRef<number>(undefined);
  const action = messages.find(
    (m) => m.id === target && !m.recalled && (!out || !m.internal),
  );
  function close() {
    setExpandedTools(false);
    show("");
    inspect("");
    openGuide(undefined);
  }
  function assist(agent?: Agent, query = "", people = false, typing = false) {
    close();
    openGuide({ agent, query, people, typing });
  }
  function changeSide() {
    if (box.list.length || box.loading) {
      note("Bỏ tệp đính kèm trước khi đổi người nhận.");
      return;
    }
    close();
    edit("");
    share(false);
    note("");
    verify(false);
    quote(undefined);
    type(undefined);
    setMore("");
    setExpandedTools(false);
    toggle(!out);
    replySent(false);
  }
  const device = useDevice();
  const [fresh, type] = useState<string>();
  const value = fresh ?? device.drafts[slot] ?? "";
  const [reply, quote] = useState<Message>();
  const [mode, edit] = useState("");
  const [notice, note] = useState("");
  const [owner, assign] = useState(me.id);
  const [due, date] = useState(day);
  const [text, task] = useState("");
  const [shared, share] = useState(false);
  const busy = useRef(false);
  const list = useRef<HTMLDivElement>(null);
  const guideOpen = !!guide;
  const shown = messages.filter((m) => !out || !m.internal);
  const last = shown.at(-1);
  const project = r.kind === "project" ? t.project : undefined;
  const recipient = r.members
    .filter((m) => isOutside(r, m.id))
    .map((m) => memberName(r, m.id))
    .join(", ");
  const drawing = t.project ? timeline(h.v, t.project) : undefined;
  const warnings = out
    ? reviewRisks(
        value,
        box.list.map((p) => ("name" in p.file ? p.file.name : p.file.kind)),
        [r.link?.id ?? "", customer?.id ?? ""],
        drawing?.head?.version,
        drawing?.obsolete,
      )
    : [];
  const approvalKey = JSON.stringify([
    warnings,
    recipient,
    value,
    box.list.map((p) => p.file.id),
    drawing?.head?.id,
  ]);
  const approved = !warnings.length || ack === approvalKey;
  const allowed =
    !r.closed &&
    (!r.onlyLead ||
      r.members.some((m) => me.id === m.id && m.rank !== "member"));
  const members = r.members.filter((m) => !isOutside(r, m.id));
  const card =
    !out && subject && canShare(subject, r, h.db) ? subject : undefined;
  function write(next: string) {
    verify(false);
    type(next);
    saveDevice((d) => {
      const drafts = { ...d.drafts };
      if (next) drafts[slot] = next;
      else delete drafts[slot];
      return { ...d, drafts };
    });
  }
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [last?.id, guideOpen, panel, target]);
  useEffect(() => {
    if (!focusMessage || !list.current) return;
    const row = Array.from(list.current.querySelectorAll("article")).find(
      (n) => n.dataset.item === focusMessage,
    );
    row?.scrollIntoView({ block: "center" });
  }, [focusMessage]);
  useEffect(() => {
    if (more)
      list.current
        ?.querySelector("article footer")
        ?.scrollIntoView({ block: "nearest" });
  }, [more]);
  function mark() {
    const message = out ? last?.id : t.lastItem;
    if (
      message &&
      chat.run({
        op: "seen",
        room: r.id,
        message,
        ...(out ? { side: "out" } : {}),
      })
    )
      h.save((p) => ({ ...p, unread: p.unread.filter((id) => id !== r.id) }));
  }
  function startTask(t: string) {
    close();
    edit("task");
    task(t.slice(0, 180));
    assign(me.id);
  }
  function insert(text: string) {
    const joined = [value.replace(/(^|\s)@\S*$/, "").trim(), text]
      .filter(Boolean)
      .join(" ");
    if (joined.length > (project ? 1200 : 2000)) {
      note("Nháp quá dài. Rút gọn trước khi chèn.");
      return;
    }
    write(joined);
    close();
    note("Đã chèn bản nháp. Kiểm tra trước khi gửi.");
  }
  const active = !!(value || box.list.length || box.loading);
  async function send(confirmed = false, preset?: string) {
    const body = preset ?? value;
    if (
      (!body.trim() && !box.list.length) ||
      busy.current ||
      !allowed ||
      box.loading
    )
      return;
    const command = assistantCommand(body);
    if (command) {
      write(command.draft);
      assist(command.agent, command.question);
      return;
    }
    if (unfinishedCommand(body)) {
      note("Chọn trợ lý hoặc xóa lệnh @ đang gõ trước khi gửi.");
      return;
    }
    if (out && /(?:^|\s)@\S*/.test(body)) {
      note("Xóa lệnh @ hoặc chọn trợ lý trước khi trả lời khách.");
      return;
    }
    if (out && blocked) {
      note("Khách đã rút đồng ý liên hệ.");
      return;
    }
    if (out && (!confirmed || !approved)) {
      if (preset) write(preset);
      acceptRisk("");
      verify(true);
      return;
    }
    if (body.length > (project ? 1200 : 2000)) {
      note("Nội dung vượt giới hạn. Vui lòng rút gọn.");
      return;
    }
    busy.current = true;
    try {
      const files = box.list.length ? await box.save(box.list) : [];
      if (!files) return;
      const ok = await chat.post({
        op: "say",
        room: r.id,
        id: key(),
        text: body.trim(),
        internal: !out,
        ...(reply && !reply.recalled ? { reply: reply.id } : {}),
        ...(files.length ? { part: { kind: "files", files } } : {}),
      });
      if (ok) {
        write("");
        quote(undefined);
        edit("");
        box.clear();
        note("");
        replySent(out);
        close();
      }
    } finally {
      busy.current = false;
      verify(false);
    }
  }
  function shareCard() {
    if (!card || !["customer", "product", "quote", "order"].includes(card.kind))
      return;
    const kind = card.kind;
    if (
      kind !== "customer" &&
      kind !== "product" &&
      kind !== "quote" &&
      kind !== "order"
    )
      return;
    if (
      chat.run({
        op: "say",
        id: key(),
        room: r.id,
        text: "",
        internal: true,
        card: { kind, id: card.id },
      })
    ) {
      share(false);
      note("Đã chia sẻ liên kết nội bộ.");
    }
  }
  function create() {
    const message = text.trim();
    if (!message) return;
    const id = key();
    const ok = project
      ? chat.run({ op: "todo", room: r.id, id, text: message, owner, due })
      : chat.run({
          op: "say",
          room: r.id,
          id,
          text: "",
          internal: true,
          part:
            mode === "task"
              ? { kind: "task", text: message, owner, due }
              : { kind: "ask", text: message, to: owner },
        });
    if (ok) {
      edit("");
      task("");
      note(
        mode === "task" ? "Đã giao việc trong nhóm." : "Đã gửi yêu cầu duyệt.",
      );
    }
  }
  return (
    <>
      <div className="vm-context">
        <div className={"vh-scope" + (out ? " vq-external" : "")}>
          {out ? <Users /> : <LockKeyhole />}
          {out ? "Cùng khách" : "Nội bộ"}
          {hasOutside(r) && !guide && (
            <button
              className={!out && awaiting(r, messages) ? "vg-reply" : undefined}
              onClick={changeSide}
            >
              {out
                ? "Về nội bộ"
                : awaiting(r, messages)
                  ? "Trả lời khách"
                  : "Cùng khách"}
            </button>
          )}
          <button
            aria-label="Hồ sơ liên kết"
            title="Hồ sơ liên kết"
            onClick={() => {
              close();
              show("crm");
            }}
          >
            <FolderOpen />
          </button>
          {t.unread > 0 && (out ? last : t.lastItem) && (
            <button title="Đã đọc" aria-label="Đã đọc" onClick={mark}>
              <CheckCheck />
            </button>
          )}
        </div>
        {allowed &&
          !mode &&
          !shared &&
          !confirm &&
          (!guide || guide.typing) && (
            <>
              <button
                className="vq-ask"
                title="Hỏi trợ lý AI"
                aria-label="Hỏi trợ lý AI"
                aria-pressed={!!guide}
                onClick={() => (guide ? close() : assist())}
              >
                <Sparkles />
              </button>
              {!out && (
                <button
                  aria-label="Bình chọn"
                  title="Bình chọn"
                  onClick={() => {
                    close();
                    show("poll");
                  }}
                >
                  <ChartNoAxesColumn />
                </button>
              )}

              {!active && (
                <MoreTools
                  expanded={expandedTools}
                  toggle={() => setExpandedTools(!expandedTools)}
                />
              )}
            </>
          )}
      </div>
      {answered && next && !guide && !awaiting(r, messages) && (
        <button className="vg-next" onClick={next}>
          Đã trả lời · Xử lý tiếp →
        </button>
      )}
      {notice && <small role="status">{notice}</small>}
      {guide ? (
        <RoomGuide
          h={h}
          t={t}
          initial={guide.agent}
          pick={(agent) => {
            if (guide.typing || guide.people)
              write(value.replace(/(^|\s)@\S*$/, "").trimEnd());
            assist(agent);
          }}
          people={guide.people}
          query={guide.query}
          key={(guide.agent ?? "") + String(guide.people)}
          close={() => {
            close();
            note("");
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
          insert={insert}
          assign={startTask}
          mention={(name) => {
            const base = value.replace(/(^|\s)@\S*$/, "").trimEnd();
            write((base ? base + " " : "") + "@" + name + " ");
            close();
          }}
        />
      ) : panel === "crm" ? (
        <RoomCRM h={h} t={t} close={close} />
      ) : panel === "poll" ? (
        <QuickPoll
          close={close}
          create={async (question, options) => {
            if (busy.current) return;
            busy.current = true;
            try {
              if (
                await chat.post({
                  op: "say",
                  room: r.id,
                  id: key(),
                  text: "",
                  internal: true,
                  poll: { question, options, many: false },
                })
              )
                close();
            } finally {
              busy.current = false;
            }
          }}
        />
      ) : action ? (
        <MessageActions
          key={action.id}
          h={h}
          t={t}
          m={action}
          close={close}
          ask={() => assist("AI", action.text.slice(0, 250))}
          task={() => startTask(action.text)}
        />
      ) : (
        <div className="vh-content vh-messages" ref={list}>
          {!last && (
            <p className="vh-empty">Bắt đầu trao đổi trong nhóm {t.name}.</p>
          )}
          {shown.map((m) => {
            const part = m.part,
              ref = m.card && h.db[m.card.id];
            const mine = m.by === me.id;
            const quoted = shown.find((x) => x.id === m.reply && !x.recalled);
            return (
              <article
                key={m.id}
                data-item={m.id}
                className={
                  (mine ? "vh-mine" : "") +
                  (m.id === focusMessage ? " vg-mark" : "")
                }
                onContextMenu={(e) => {
                  if (!m.recalled && allowed) {
                    e.preventDefault();
                    inspect(m.id);
                  }
                }}
                onPointerDown={(e) => {
                  if (e.pointerType === "touch" && !m.recalled && allowed)
                    timer.current = window.setTimeout(() => inspect(m.id), 550);
                }}
                onPointerMove={() => clearTimeout(timer.current)}
                onPointerCancel={() => clearTimeout(timer.current)}
                onPointerUp={() => clearTimeout(timer.current)}
              >
                <small>
                  {memberName(r, m.by)} ·{" "}
                  {new Date(m.at).toLocaleTimeString("vi-VN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "Asia/Ho_Chi_Minh",
                  })}{" "}
                  · {m.internal ? "Nội bộ" : "Cùng khách"}
                </small>
                <div className="vh-text">
                  {quoted && (
                    <blockquote>{quoted.text.slice(0, 100)}</blockquote>
                  )}
                  {m.recalled ? (
                    "Tin đã thu hồi"
                  ) : stickerOf(m.text) ? (
                    <Sticker text={m.text} />
                  ) : (
                    m.text
                  )}
                  {!m.recalled && part && partText(part)}
                  {!m.recalled && <RichMessage h={h} t={t} m={m} />}
                  {part?.kind === "ask" && (
                    <b>
                      {" "}
                      ·{" "}
                      {part.state === "wait"
                        ? "Chờ duyệt"
                        : part.state === "yes"
                          ? "Đã duyệt"
                          : "Đã trả lại"}{" "}
                      {part.reason}
                    </b>
                  )}
                  {part?.kind === "task" && (
                    <b>
                      {" "}
                      ·{" "}
                      {r.todos.find((task) => task.id === part.todo)?.done
                        ? "Hoàn thành"
                        : "Đang làm"}
                    </b>
                  )}
                  {ref && (
                    <a href={link(ref, h.portable)}>
                      {ref.id} · {ref.name}
                    </a>
                  )}
                </div>
                {allowed && <PromiseAction h={h} t={t} message={m} />}
                {allowed && !m.recalled && (
                  <button
                    className="vh-message-menu"
                    aria-label="Tùy chọn tin nhắn"
                    title="Tùy chọn tin nhắn"
                    aria-expanded={more === m.id}
                    onClick={() => setMore(more === m.id ? "" : m.id)}
                  >
                    <Ellipsis />
                  </button>
                )}
                {allowed && !m.recalled && more === m.id && (
                  <footer onClick={() => setMore("")}>
                    {(!project || r.messages.some((x) => x.id === m.id)) && (
                      <button
                        title="Trả lời"
                        aria-label="Trả lời"
                        onClick={() => quote(m)}
                      >
                        <Reply />
                      </button>
                    )}
                    <button
                      onClick={() => {
                        task((m.text || "").slice(0, 180));
                        edit("task");
                        assign(me.id);
                      }}
                    >
                      <ClipboardPlus />
                      Giao việc
                    </button>
                    {!project && members.some((m) => m.id !== me.id) && (
                      <button
                        onClick={() => {
                          edit("ask");
                          task(m.text.slice(0, 180));
                          assign(members.find((m) => m.id !== me.id)?.id ?? "");
                        }}
                      >
                        Xin duyệt
                      </button>
                    )}
                    <button
                      aria-label="Thao tác tin nhắn"
                      title="Thao tác khác"
                      onClick={() => inspect(m.id)}
                    >
                      <Ellipsis />
                    </button>
                  </footer>
                )}
              </article>
            );
          })}
          {!out && allowed && awaiting(r, messages) && !mode && (
            <section className="vg-wait">
              <b>{recipient} đang chờ</b>
              <small>Tin nội bộ chỉ đồng nghiệp đọc được.</small>
              <button
                className="vh-primary"
                onClick={changeSide}
                disabled={!!blocked}
              >
                Trả lời {recipient} <Send />
              </button>
            </section>
          )}
        </div>
      )}
      {guide && !guide.typing ? null : mode === "task" || mode === "ask" ? (
        <form
          className="vh-compose"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <b>
            {mode === "task" ? "Giao nhiệm vụ" : "Xin duyệt nội dung nội bộ"}
          </b>
          <input
            aria-label="Nội dung yêu cầu"
            value={text}
            onChange={(e) => task(e.target.value)}
            maxLength={180}
            required
          />
          <div className="vh-row">
            <select
              aria-label="Người nhận"
              value={owner}
              onChange={(e) => assign(e.target.value)}
            >
              {members
                .filter((m) => mode === "task" || m.id !== me.id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {memberName(r, m.id)}
                  </option>
                ))}
            </select>
            {mode === "task" && (
              <input
                aria-label="Hạn làm việc"
                type="date"
                required
                value={due}
                onChange={(e) => date(e.target.value)}
              />
            )}
          </div>
          <div className="vh-row">
            <button type="button" onClick={() => edit("")}>
              Hủy
            </button>
            <button className="vh-primary" disabled={!text.trim()}>
              Xác nhận
            </button>
          </div>
        </form>
      ) : shared && card ? (
        <div className="vh-compose">
          <p>
            Chia sẻ {card.id} trong nhóm {t.name} với {r.members.length} thành
            viên?
          </p>
          <button onClick={() => share(false)}>Hủy</button>
          <button className="vh-primary" onClick={shareCard}>
            Chia sẻ liên kết
          </button>
        </div>
      ) : confirm && out ? (
        <div className="vh-compose">
          <b>Xem lại · {t.name}</b>
          <small>
            Cùng khách ·{" "}
            {r.members
              .filter((m) => isOutside(r, m.id))
              .map((m) => memberName(r, m.id))
              .join(", ")}
          </small>
          <p>{value}</p>
          {box.list.map((p) => (
            <small key={p.file.id}>
              {p.file.kind === "photo"
                ? "Ảnh"
                : p.file.kind === "voice"
                  ? "Ghi âm"
                  : p.file.name}
            </small>
          ))}
          {drawing?.head && (
            <small>
              Bản vẽ hiện hành · {t.project?.brand} v{drawing.head.version}
            </small>
          )}
          {!!warnings.length && (
            <div className="vg-review">
              {warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
              <label>
                <input
                  type="checkbox"
                  checked={approved}
                  onChange={(e) =>
                    acceptRisk(e.target.checked ? approvalKey : "")
                  }
                />{" "}
                Tôi đã kiểm tra người nhận và nội dung
              </label>
            </div>
          )}
          <small>Chỉ lưu trong phòng dùng thử. Không gửi ra kênh thật.</small>
          <div className="vh-row">
            <button onClick={() => verify(false)}>Sửa</button>
            <button
              className="vh-primary"
              disabled={!approved || h.group.busy}
              onClick={() => send(true)}
            >
              Xác nhận gửi thử
            </button>
          </div>
        </div>
      ) : allowed ? (
        <div className="vh-compose vh-editor">
          {reply && (
            <button onClick={() => quote(undefined)}>
              Trả lời {memberName(r, reply.by)} ×
            </button>
          )}
          <div
            className="vq-composebar"
            hidden={!expandedTools}
            onClick={() => setExpandedTools(false)}
          >
            {card && (
              <button
                aria-label={"Chia sẻ " + card.id}
                title={"Chia sẻ " + card.id}
                onClick={() => share(true)}
              >
                <Share2 />
              </button>
            )}
            {active && (
              <button
                aria-label="Chọn ảnh"
                title="Chọn ảnh"
                onClick={box.pickPhoto}
              >
                <ImagePlus />
              </button>
            )}
            <button
              aria-label="Chụp ảnh"
              title="Chụp ảnh"
              onClick={() => capture.current?.click()}
            >
              <Camera />
            </button>
            <input
              ref={capture}
              type="file"
              hidden
              capture="environment"
              accept="image/*"
              aria-label="Ảnh chụp"
              onChange={(e) => {
                void box.add(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
            <button
              aria-label="Đính kèm tệp"
              title="Đính kèm tệp"
              onClick={box.pickFile}
            >
              <Paperclip />
            </button>
            {active && (
              <button aria-label="Ghi âm" title="Ghi âm" onClick={box.record}>
                <Mic />
              </button>
            )}
            <button
              aria-label="Nhắc tên"
              title="Nhắc tên"
              onClick={() => assist(undefined, "", !out)}
            >
              <AtSign />
            </button>
            <button
              aria-label="Giao việc mới"
              title="Giao việc mới"
              onClick={() => {
                edit("task");
                task("");
                assign(me.id);
              }}
            >
              <ClipboardPlus />
            </button>
          </div>
          {box.tray}
          {out && <strong className="vg-recipient">Trả lời {recipient}</strong>}
          <MessageBar
            key={slot}
            input={inputRef}
            active={active}
            disabled={
              h.group.busy ||
              box.loading ||
              (active && !value.trim() && !box.list.length)
            }
            expanded={expandedTools}
            toggle={() => setExpandedTools(!expandedTools)}
            record={box.record}
            photo={box.pickPhoto}
            change={write}
            sendLabel={out ? "Xem lại" : "Gửi nội bộ"}
            send={(preset) => void send(false, preset)}
          >
            <textarea
              ref={inputRef}
              onFocus={() => setExpandedTools(false)}
              aria-label={out ? "Tin nhắn cùng khách" : "Tin nhắn nội bộ"}
              rows={1}
              placeholder={out ? "Phản hồi…" : "Tin nhắn"}
              maxLength={project ? 1200 : 2000}
              value={value}
              onChange={(e) => {
                const next = e.target.value;
                write(next);
                note("");
                const m = /(?:^|\s)@(\S*)$/.exec(next);
                if (m) assist(undefined, m[1], !out, true);
                else if (guide && !guide.agent) close();
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  void send();
                }
              }}
            />
          </MessageBar>
        </div>
      ) : (
        <p>Nhóm đã đóng hoặc hạn chế người gửi.</p>
      )}
    </>
  );
}

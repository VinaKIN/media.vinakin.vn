"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowDown,
  Camera,
  CirclePlus,
  FilePlus2,
  Clock3,
  LogOut,
  Mic,
  Pin,
  Reply,
  Send,
  Sticker as StickerIcon,
  Users,
  X,
} from "lucide-react";
import { ThemeButton, useTheme } from "../../crm/Appearance";
import { stickerOf } from "../../../lib/group/chat-extra";
import { partText } from "../../../lib/group/chat-parts";
import { serveGuest, type GuestAnswer } from "../../../lib/group/chat-guest";
import {
  emojis,
  readRooms,
  roomsKey,
  type GuestMessage,
  type GuestView,
} from "../../../lib/group/chat-rooms";
import { usePhone, usePhoneKeyboard } from "../usePhoneKeyboard";
import { useAttach } from "./Attach";
import { guestShelf, hereShelf, ShelfContext } from "./files";
import { Pull } from "./Log";
import { Avatar, clock, day, PickSticker, Rich, Sticker } from "./parts";
import { PartView } from "./PartView";
import { newToken, saveRooms } from "./store";
import { useTouch } from "./useTouch";

type Ask =
  | { op: "look" }
  | { op: "join"; name: string }
  | { op: "do"; command: { op: string } & Record<string, unknown> };
const idKey = "vk.chat.guest";
// Without the trial server the room is in this browser: enough to try the
// whole way of an invitation on one computer.
function here(token: string, ask: Ask): GuestAnswer {
  let me = "";
  try {
    me = localStorage.getItem(idKey) ?? "";
    if (!me) {
      me = "khach-" + newToken();
      localStorage.setItem(idKey, me);
    }
  } catch {}
  return serveGuest(
    () => {
      try {
        return readRooms(localStorage.getItem(roomsKey));
      } catch {
        return null;
      }
    },
    saveRooms,
    { ...ask, token } as Parameters<typeof serveGuest>[2],
    me,
    new Date().toISOString(),
  );
}
async function call(
  token: string,
  ask: Ask,
  local: boolean,
): Promise<GuestAnswer | null> {
  if (local) return here(token, ask);
  const r = await fetch("/__sync/guest", {
    method: "POST",
    cache: "no-store",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...ask, token }),
  });
  // No trial server in front of this page.
  if (r.status === 404 || r.status === 405) return null;
  if (r.status === 429)
    throw Error("Bạn gửi hơi nhanh. Chờ một phút rồi thử lại.");
  if (!r.ok) throw Error("Chưa kết nối được. Bạn thử lại nhé.");
  return (await r.json()) as GuestAnswer;
}

export function Guest({
  token,
  portable = false,
  closed = false,
}: {
  token: string;
  portable?: boolean;
  closed?: boolean;
}) {
  const app = useRef<HTMLDivElement>(null),
    local = useRef(portable),
    [shelf, stock] = useState(() => (portable ? hereShelf : guestShelf(token))),
    turn = useRef(0),
    [light, toggle] = useTheme(),
    [view, see] = useState<GuestView>(),
    [error, tell] = useState(""),
    [offline, lose] = useState(false);
  const good = /^[\w-]{24,64}$/.test(token) && !closed;
  usePhoneKeyboard(app);
  const send = useCallback(
    async (ask: Ask) => {
      const mine = ++turn.current;
      try {
        let done = await call(token, ask, local.current);
        if (!done) {
          local.current = true;
          stock(hereShelf);
          done = here(token, ask);
        }
        // An older answer must not replace a newer one.
        if (mine === turn.current || ask.op !== "look") {
          const next = JSON.stringify(done.view);
          see((old) => (JSON.stringify(old) === next ? old : done.view));
        }
        lose(false);
        if (ask.op !== "look") tell(done.error ?? "");
        return !done.error;
      } catch (e) {
        if (ask.op === "look") lose(true);
        else
          tell(
            e instanceof TypeError
              ? "Mất kết nối. Tin vẫn còn trong ô nhập."
              : (e as Error).message,
          );
        return false;
      }
    },
    [token],
  );
  useEffect(() => {
    if (!good) return;
    const look = () => {
      if (!document.hidden) void send({ op: "look" });
    };
    const first = setTimeout(look),
      timer = setInterval(look, 2000);
    window.addEventListener("storage", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("storage", look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [good, send]);
  const status = good ? view?.status : "over";
  return (
    <div
      ref={app}
      className={"vc-app cr-guest " + (light ? "vc-day" : "vc-dark")}
    >
      <header className="vc-top">
        <div className="vc-brand">
          <span className="vc-logo" aria-hidden />
          <h1>
            VINAKIN <span>CHAT</span>
          </h1>
        </div>
        <div className="vc-controls">
          <span className="vc-demo">Bản dùng thử</span>
          <ThemeButton className="vc-icon" light={light} toggle={toggle} />
        </div>
      </header>
      {offline && (
        <div className="vc-alert" role="alert">
          Mất kết nối. Trang sẽ tự thử lại.
        </div>
      )}
      {!status ? (
        <p className="vc-empty" role="status">
          Đang mở lời mời…
        </p>
      ) : status === "over" ? (
        <Sheet title="Mã mời không dùng được">
          <p>
            Mã có thể đã hết hạn, hết lượt hoặc bị tắt. Bạn nhờ người mời gửi mã
            mới.
          </p>
        </Sheet>
      ) : status === "ask" ? (
        <Join error={error} send={send} />
      ) : status === "wait" ? (
        <Sheet title="Đang chờ duyệt">
          <Clock3 size={34} />
          <p>
            Trưởng nhóm đã nhận được yêu cầu. Trang này tự mở phòng khi bạn được
            duyệt.
          </p>
        </Sheet>
      ) : (
        view?.status === "in" && (
          <ShelfContext.Provider value={shelf}>
            <Room
              view={view}
              error={error}
              send={send}
              clear={() => tell("")}
            />
          </ShelfContext.Provider>
        )
      )}
    </div>
  );
}
function Sheet({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="cr-sheet">
      <h2>{title}</h2>
      {children}
    </main>
  );
}
function Join({
  send,
  error,
}: {
  send: (a: Ask) => Promise<boolean>;
  error: string;
}) {
  const [name, write] = useState(""),
    [busy, hold] = useState(false);
  return (
    <Sheet title="Bạn được mời vào phòng chat VinaKIN">
      <form
        className="cw-form"
        onSubmit={async (e) => {
          e.preventDefault();
          hold(true);
          await send({ op: "join", name });
          hold(false);
        }}
      >
        <label>
          Tên của bạn
          <input
            required
            maxLength={60}
            autoComplete="name"
            value={name}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <small>
          Người trong nhóm thấy tên và tin của bạn. Đây là bản dùng thử, đừng
          gửi mật khẩu, giấy tờ hay số tài khoản.
        </small>
        {error && <p role="alert">{error}</p>}
        <button className="vc-send" disabled={!name.trim() || busy}>
          Xin vào phòng
        </button>
      </form>
    </Sheet>
  );
}

function Room({
  view,
  error,
  send,
  clear,
}: {
  view: Extract<GuestView, { status: "in" }>;
  error: string;
  send: (a: Ask) => Promise<boolean>;
  clear: () => void;
}) {
  const list = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    [text, write] = useState(""),
    [reply, respond] = useState<GuestMessage>(),
    [chosen, choose] = useState(""),
    [editing, edit] = useState(""),
    [people, open] = useState(false),
    [sticks, stick] = useState(false),
    [more, unfold] = useState(false),
    box = useAttach(),
    [busy, hold] = useState(false),
    [low, sink] = useState(true);
  const last = view.messages.at(-1),
    names = view.members.map((m) => m.name),
    pin = view.messages.find((m) => m.id === view.pins[0]),
    act = (command: { op: string } & Record<string, unknown>) =>
      send({ op: "do", command });
  const lastId = last?.id,
    lastMine = last?.mine;
  useEffect(() => {
    const p = list.current;
    if (p && (low || lastMine)) p.scrollTop = p.scrollHeight;
    if (lastId)
      void send({ op: "do", command: { op: "seen", message: lastId } });
    // Scrolls for a new message only, not when the reader moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId, lastMine, send]);
  async function post(e: FormEvent) {
    e.preventDefault();
    if ((!text.trim() && (editing || !box.list.length)) || busy || box.loading)
      return;
    hold(true);
    const files = !editing && box.list.length ? await box.save(box.list) : [];
    if (!files) return hold(false);
    const ok = await act(
      editing
        ? { op: "edit", message: editing, text }
        : {
            op: "say",
            id: newToken(),
            text,
            internal: false,
            ...(reply ? { reply: reply.id } : {}),
            ...(files.length ? { part: { kind: "files", files } } : {}),
          },
    );
    hold(false);
    if (!ok) return;
    write("");
    if (!editing) box.clear();
    respond(undefined);
    edit("");
    input.current?.focus();
  }
  async function sendSticker(text: string) {
    if (busy) return;
    hold(true);
    const ok = await act({ op: "say", id: newToken(), text, internal: false });
    hold(false);
    if (ok) stick(false);
  }
  return (
    <main className="vc-conversation">
      <div className="vc-room-head">
        <Avatar label={view.room} />
        <div>
          <h2>{view.room}</h2>
          <small>Bạn vào với tên {view.name}</small>
        </div>
        <span className="cr-head">
          <button
            className="vc-icon"
            aria-label="Người trong phòng"
            title="Người trong phòng"
            aria-expanded={people}
            onClick={() => open(!people)}
          >
            <Users size={18} />
          </button>
          <button
            className="vc-icon"
            aria-label="Rời phòng"
            title="Rời phòng"
            onClick={() => {
              if (window.confirm("Rời phòng chat này?"))
                void act({ op: "leave" });
            }}
          >
            <LogOut size={18} />
          </button>
        </span>
      </div>
      {people && (
        <p className="cr-names">
          {view.members
            .map((m) => m.name + (m.outside ? "" : " (VinaKIN)"))
            .join(", ")}
        </p>
      )}
      {pin && (
        <div className="cr-pinned">
          <Pin size={14} />
          <span>
            <strong>{pin.who}</strong> {shortOf(pin)}
          </span>
        </div>
      )}
      <div className="cr-log">
        <div
          className="vc-log"
          ref={list}
          role="log"
          aria-label="Tin nhắn"
          tabIndex={0}
          onScroll={(e) => {
            const p = e.currentTarget;
            sink(p.scrollHeight - p.scrollTop - p.clientHeight < 80);
          }}
        >
          {view.messages.map((m, n) => {
            const before = view.messages[n - 1],
              other = !before || day(before.at) !== day(m.at);
            return (
              <div key={m.id}>
                {other && (
                  <div className="vc-date">
                    <span>{day(m.at)}</span>
                  </div>
                )}
                <Bubble
                  m={m}
                  names={names}
                  open={chosen === m.id}
                  toggle={() => choose(chosen === m.id ? "" : m.id)}
                  act={act}
                  answer={() => {
                    choose("");
                    respond(m);
                    input.current?.focus();
                  }}
                  edit={() => {
                    choose("");
                    respond(undefined);
                    edit(m.id);
                    write(m.text);
                    input.current?.focus();
                  }}
                />
              </div>
            );
          })}
          {!view.messages.length && (
            <p className="vc-empty">
              Bạn đã vào phòng. Tin gửi từ lúc này sẽ hiện ở đây.
            </p>
          )}
        </div>
        {!low && (
          <button
            className="cr-down"
            aria-label="Xuống tin mới nhất"
            onClick={() =>
              list.current?.scrollTo({ top: list.current.scrollHeight })
            }
          >
            <ArrowDown size={17} />
          </button>
        )}
      </div>
      {error && (
        <div className="vc-alert" role="alert">
          {error}
          <button onClick={clear} aria-label="Đóng">
            <X size={15} />
          </button>
        </div>
      )}
      {view.canSay ? (
        <form className="vc-compose cr-plain" onSubmit={post}>
          {(reply || editing) && (
            <div className="ph-quote">
              <span>
                {editing ? (
                  "Đang sửa tin của bạn"
                ) : (
                  <>
                    Trả lời <strong>{reply?.who}</strong>:{" "}
                    {reply && shortOf(reply)}
                  </>
                )}
              </span>
              <button
                type="button"
                aria-label="Bỏ"
                onClick={() => {
                  respond(undefined);
                  if (editing) write("");
                  edit("");
                }}
              >
                <X size={14} />
              </button>
            </div>
          )}
          {sticks && (
            <div className="vc-pop cr-stick-pop">
              <PickSticker pick={(s) => void sendSticker(s)} />
              <small>Chạm nhãn dán là gửi ngay.</small>
            </div>
          )}
          {more && (
            <div className="vc-pop cr-guest-add">
              {(
                [
                  ["Ảnh", Camera, box.pickPhoto],
                  ["Tệp từ máy", FilePlus2, box.pickFile],
                  ["Ghi âm", Mic, box.record],
                ] as const
              ).map(([name, Icon, run]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    unfold(false);
                    run();
                  }}
                >
                  <i className="cr-tile" data-tone="gui">
                    <Icon size={16} />
                  </i>
                  {name}
                </button>
              ))}
            </div>
          )}
          {box.tray}
          <button
            type="button"
            className="vc-icon vc-more"
            aria-label={more ? "Đóng gửi tệp" : "Gửi ảnh, tệp, ghi âm"}
            aria-expanded={more}
            disabled={!!editing}
            onClick={() => {
              stick(false);
              unfold(!more);
            }}
          >
            <CirclePlus size={22} />
          </button>
          <button
            type="button"
            className="vc-icon vc-more cr-stick-open"
            aria-label={sticks ? "Đóng nhãn dán" : "Mở nhãn dán"}
            aria-expanded={sticks}
            onClick={() => {
              unfold(false);
              stick(!sticks);
            }}
          >
            <StickerIcon size={22} />
          </button>
          <textarea
            ref={input}
            aria-label="Tin nhắn"
            rows={1}
            maxLength={2000}
            placeholder="Nhắn tin"
            value={text}
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <div className="vc-tools">
            <button
              className="vc-send"
              aria-label="Gửi"
              disabled={
                (!text.trim() && !box.list.length) || busy || box.loading
              }
            >
              <Send size={16} />
              <span>Gửi</span>
            </button>
          </div>
        </form>
      ) : (
        <p className="cr-shut-note">Phòng đang tạm dừng nhận tin.</p>
      )}
    </main>
  );
}
const shortOf = (m: GuestMessage) =>
  m.text || m.poll?.question || (m.part ? partText(m.part) : "");
function Bubble({
  m,
  names,
  open,
  toggle,
  act,
  answer,
  edit,
}: {
  m: GuestMessage;
  names: string[];
  open: boolean;
  toggle: () => void;
  act: (c: { op: string } & Record<string, unknown>) => Promise<boolean>;
  answer: () => void;
  edit: () => void;
}) {
  const phone = usePhone(),
    sticker = !m.recalled && !m.reply && !!stickerOf(m.text),
    { pull, touch } = useTouch(phone && !m.recalled, m.mine, {
      answer,
      like: () => {
        if (m.reacted !== "👍")
          void act({ op: "react", message: m.id, emoji: "👍" });
      },
      more: toggle,
    });
  return (
    <div className={"vc-msg" + (m.mine ? " vc-own" : "")}>
      {!m.mine && <Avatar label={m.who} />}
      <div>
        <small>
          {m.mine ? "Bạn" : m.who} · {clock(m.at)}
        </small>
        <div
          className="cr-line"
          style={
            pull
              ? { transform: `translateX(${m.mine ? -pull : pull}px)` }
              : undefined
          }
        >
          {pull > 0 && <Pull by={pull} own={m.mine} />}
          <div
            className={
              "vc-bubble" +
              (m.recalled ? " cr-gone" : "") +
              (sticker ? " cr-bare" : "")
            }
            onClick={(e) => {
              if (
                !m.recalled &&
                !(e.target as Element).closest("a,button,audio,dialog")
              )
                toggle();
            }}
            {...touch}
          >
            {m.reply && (
              <span className="cr-quote">
                <strong>{m.reply.who || "Trích dẫn"}</strong>
                {m.reply.text}
              </span>
            )}
            {m.recalled ? (
              "Tin đã thu hồi"
            ) : m.poll ? (
              <span className="cr-poll">
                <strong>{m.poll.question}</strong>
                <small>
                  {m.poll.closed
                    ? "Đã kết thúc"
                    : m.poll.many
                      ? "Chọn nhiều"
                      : "Chọn một"}
                </small>
                {m.poll.options.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    disabled={m.poll!.closed}
                    aria-pressed={o.mine}
                    onClick={() =>
                      void act({ op: "vote", message: m.id, option: o.id })
                    }
                  >
                    <span>{o.text}</span>
                    <b>{o.votes}</b>
                  </button>
                ))}
              </span>
            ) : m.part ? (
              <>
                <PartView part={m.part} />
                {!!m.text && <Rich text={m.text} names={names} />}
              </>
            ) : sticker ? (
              <Sticker text={m.text} />
            ) : (
              <Rich text={m.text} names={names} />
            )}
            {m.edited && !m.recalled && <i className="cr-edited">Đã sửa</i>}
          </div>
        </div>
        {!m.recalled && (
          <button
            type="button"
            className="cr-link cr-act"
            aria-expanded={open}
            onClick={toggle}
          >
            Thao tác
          </button>
        )}
        {open && !m.recalled && (
          <div className="cr-acts">
            {emojis.map((e) => (
              <button
                key={e}
                type="button"
                aria-pressed={m.reacted === e}
                onClick={() => {
                  toggle();
                  void act({ op: "react", message: m.id, emoji: e });
                }}
              >
                {e}
              </button>
            ))}
            <button type="button" onClick={answer}>
              <Reply size={13} />
              Trả lời
            </button>
            {m.mine && !m.poll && !m.part && !sticker && (
              <button type="button" onClick={edit}>
                Sửa
              </button>
            )}
            {m.mine && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("Thu hồi tin này với mọi người?"))
                    void act({ op: "recall", message: m.id });
                }}
              >
                Thu hồi
              </button>
            )}
          </div>
        )}
        {!!Object.keys(m.reactions).length && (
          <div className="cr-reacts">
            {Object.entries(m.reactions).map(([e, n]) => (
              <button
                key={e}
                type="button"
                aria-pressed={m.reacted === e}
                onClick={() =>
                  void act({ op: "react", message: m.id, emoji: e })
                }
              >
                {e} {n}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

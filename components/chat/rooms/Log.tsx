import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ClipboardCheck,
  Ellipsis,
  FileText,
  Pin,
  Reply,
  Smile,
  ThumbsUp,
} from "lucide-react";
import { stickerOf } from "../../../lib/group/chat-extra";
import { emojis, memberName, seenAt } from "../../../lib/group/chat-rooms";
import { seenBy, textOf, type Item } from "../../../lib/group/chat-view";
import { mediaHead, titles } from "../../../lib/group/model";
import { usePhone } from "../usePhoneKeyboard";
import { useCurrent, type Current } from "./context";
import { Avatar, CardView, clock, day, Rich, Sticker } from "./parts";
import { AskView, PartView, TaskView } from "./PartView";
import { useTouch } from "./useTouch";

const near = 5 * 60000;
export function Log({ look }: { look: (last: string) => void }) {
  const c = useCurrent()!,
    { shown: items, room, me } = c,
    list = useRef<HTMLDivElement>(null),
    [since, hold] = useState<string | null>(null),
    [low, sink] = useState(true),
    // The newest message when the reader moved up, to count what came after.
    [left, leave] = useState(""),
    bottom = useRef(true),
    last = items.at(-1)?.id,
    seen = c.split ? seenAt(room, me.id, c.side) : room.seen[me.id];
  // Runs only while the log is really on screen, so a room behind another
  // page never counts as read.
  const visible = useCallback(() => {
    if (!list.current?.clientHeight || document.hidden) return;
    hold((s) => s ?? seen ?? "");
    // Someone reading older messages has not seen the newest ones yet.
    if (last && last !== seen && bottom.current) look(last);
  }, [last, seen, look]);
  const mine = items.at(-1)?.mine;
  useEffect(() => {
    const panel = list.current;
    if (!panel) return;
    const down = () => {
      panel.scrollTop = panel.scrollHeight;
    };
    // Someone reading older messages is not pulled away from them.
    if (low || mine) down();
    visible();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => {
      if (!panel.clientHeight) return;
      if (low) down();
      visible();
    });
    watch.observe(panel);
    document.addEventListener("visibilitychange", visible);
    return () => {
      watch.disconnect();
      document.removeEventListener("visibilitychange", visible);
    };
    // `low` is read when a message comes, not a reason to scroll by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last, visible, mine]);

  // Counted in the whole room: the mark may be a message of the other side.
  const at = since === null ? -1 : c.items.findIndex((i) => i.id === since),
    fresh =
      since === null || (since && at < 0)
        ? undefined
        : c.items.slice(at + 1).find((i) => !i.mine && items.includes(i))?.id,
    own = items.findLast((i) => i.mine && !i.step),
    from = left ? items.findIndex((i) => i.id === left) : -1,
    news =
      low || from < 0 ? 0 : items.slice(from + 1).filter((i) => !i.mine).length;
  return (
    <div className="cr-log">
      <div
        className="vc-log"
        ref={list}
        role="log"
        aria-label="Tin nhắn"
        tabIndex={0}
        onScroll={(e) => {
          const p = e.currentTarget;
          const down = p.scrollHeight - p.scrollTop - p.clientHeight < 80;
          if (down === bottom.current) return;
          bottom.current = down;
          sink(down);
          leave(down ? "" : (last ?? ""));
          if (down) visible();
        }}
      >
        {items.map((i, n) => {
          const before = items[n - 1],
            other = !before || day(before.at) !== day(i.at),
            joined =
              !other &&
              i.id !== fresh &&
              !before.step &&
              before.by === i.by &&
              before.internal === i.internal &&
              Date.parse(i.at) - Date.parse(before.at) < near;
          return (
            <div key={i.id} id={"event-" + i.id}>
              {other && (
                <div className="vc-date">
                  <span>{day(i.at)}</span>
                </div>
              )}
              {i.id === fresh && n > 0 && (
                <div className="vc-date cr-fresh">
                  <span>Tin mới</span>
                </div>
              )}
              {i.step ? (
                <p className="vc-event">
                  <ClipboardCheck size={14} />
                  {i.who} · {i.text}
                </p>
              ) : (
                <Bubble c={c} i={i} joined={joined} />
              )}
              {i === own && <Receipt c={c} i={i} />}
            </div>
          );
        })}
        {!items.length && (
          <p className="vc-empty">
            {c.split && c.side === "out"
              ? "Chưa có tin nào ở ngăn này. " +
                c.outside.join(", ") +
                " đọc được mọi tin bạn gửi ở đây."
              : "Hãy gửi tin nhắn đầu tiên cho nhóm."}
          </p>
        )}
      </div>
      {!low && (
        <button
          className="cr-down"
          aria-label={
            news ? news + " tin mới, xuống xem" : "Xuống tin mới nhất"
          }
          title="Xuống tin mới nhất"
          onClick={() =>
            list.current?.scrollTo({
              top: list.current.scrollHeight,
              behavior: "smooth",
            })
          }
        >
          <ArrowDown size={17} />
          {!!news && <b>{news} tin mới</b>}
        </button>
      )}
    </div>
  );
}
function Receipt({ c, i }: { c: Current; i: Item }) {
  const read = seenBy(c.room, c.items, i.id).map((m) =>
    memberName(c.room, m.id),
  );
  return (
    <small className="cr-read" title={read.join(", ")}>
      {read.length
        ? "Đã xem: " +
          (read.length > 3
            ? read.slice(0, 2).join(", ") +
              " và " +
              (read.length - 2) +
              " người"
            : read.join(", "))
        : "Đã gửi"}
    </small>
  );
}
function Bubble({ c, i, joined }: { c: Current; i: Item; joined: boolean }) {
  const phone = usePhone(),
    [smile, open] = useState(false),
    m = i.message,
    names = c.room.members.map((x) => memberName(c.room, x.id)),
    quoted =
      m?.reply && !m.recalled
        ? c.items.find((x) => x.id === m.reply)
        : undefined,
    action = i.event?.action,
    asset =
      action?.op === "message" && action.asset && !m?.recalled
        ? c.v.media.find((x) => x.id === action.asset)
        : undefined,
    reactions = Object.entries(c.room.reactions[i.id] ?? {}),
    counts = emojis
      .map((e) => ({ e, who: reactions.filter((r) => r[1] === e) }))
      .filter((x) => x.who.length),
    react = (emoji: (typeof emojis)[number]) => {
      open(false);
      c.run({ op: "react", room: c.room.id, message: i.id, emoji });
    },
    part = m?.part,
    sticker = !m?.recalled && !m?.reply && !!stickerOf(i.text);
  const { pull, touch } = useTouch(phone && !m?.recalled, i.mine, {
    answer: () => c.respond(i),
    // Tapping twice only ever likes; taking it back is one tap on the count.
    like: () => {
      if (c.room.reactions[i.id]?.[c.me.id] !== "👍") react("👍");
    },
    more: () => c.show({ kind: "message", item: i }),
  });
  return (
    <div
      className={
        "vc-msg" + (i.mine ? " vc-own" : "") + (joined ? " cr-next" : "")
      }
    >
      {!i.mine && <Avatar label={i.who} title={i.who} />}
      <div>
        {!joined && (
          <small>
            {i.mine ? "Bạn" : i.who}
            {i.outside && !i.mine && <em className="cr-out">Người ngoài</em>}
            {!i.outside && !m && i.event && " · " + titles[i.event.position]}
            {" · " + clock(i.at)}
          </small>
        )}
        <div
          className="cr-line"
          style={
            pull
              ? { transform: `translateX(${i.mine ? -pull : pull}px)` }
              : undefined
          }
        >
          {pull > 0 && <Pull by={pull} own={i.mine} />}
          <div
            className={
              "vc-bubble" +
              (m?.recalled ? " cr-gone" : "") +
              (sticker ? " cr-bare" : "")
            }
            title={clock(i.at) + " " + day(i.at)}
            {...touch}
          >
            {m?.from && !m.recalled && (
              <span className="cr-from">Chuyển từ {m.from}</span>
            )}
            {m?.reply && !m.recalled && (
              <button
                type="button"
                className="cr-quote"
                disabled={!quoted}
                onClick={() => quoted && c.jump(quoted.id)}
              >
                <strong>{quoted?.who ?? "Trích dẫn"}</strong>
                {quoted ? textOf(quoted) : "Tin này bạn không xem được"}
              </button>
            )}
            {m?.card ? (
              <CardView card={m.card} />
            ) : m?.poll ? (
              <Poll c={c} i={i} />
            ) : part?.kind === "task" ? (
              <TaskView c={c} p={part} />
            ) : part?.kind === "ask" ? (
              <AskView c={c} p={part} message={i.id} />
            ) : part ? (
              <>
                <PartView
                  part={part}
                  again={
                    part.kind === "measure"
                      ? () => c.show({ kind: "measure", from: part })
                      : undefined
                  }
                />
                {!!m?.text && <Rich text={m.text} names={names} />}
              </>
            ) : m?.recalled ? (
              i.text
            ) : sticker ? (
              <Sticker text={i.text} />
            ) : (
              <Rich text={i.text} names={names} />
            )}
            {asset && (
              <span className="vc-attachment">
                <FileText size={15} />
                {asset.kind} · v{asset.version}
                {mediaHead(c.v.media, asset)?.id !== asset.id
                  ? " · Đã khóa"
                  : ""}
              </span>
            )}
            {m?.edited && !m.recalled && <i className="cr-edited">Đã sửa</i>}
            {c.room.pins.includes(i.id) && (
              <Pin className="cr-pin" size={12} aria-label="Đã ghim" />
            )}
          </div>
          {phone &&
            !i.mine &&
            !m?.recalled &&
            !c.room.reactions[i.id]?.[c.me.id] && (
              <button
                type="button"
                className="cr-like"
                aria-label={"Thích tin của " + i.who}
                onClick={() => react("👍")}
              >
                <ThumbsUp size={15} />
              </button>
            )}
          {!m?.recalled && (
            <div className="cr-do">
              <button
                type="button"
                title="Trả lời"
                aria-label="Trả lời"
                onClick={() => c.respond(i)}
              >
                <Reply size={15} />
              </button>
              <button
                type="button"
                title="Thả cảm xúc"
                aria-label="Thả cảm xúc"
                aria-expanded={smile}
                onClick={() => open(!smile)}
              >
                <Smile size={15} />
              </button>
              <button
                type="button"
                title="Thao tác tin nhắn"
                aria-label="Thao tác tin nhắn"
                onClick={() => c.show({ kind: "message", item: i })}
              >
                <Ellipsis size={15} />
              </button>
              {smile && (
                <span className="cr-faces">
                  {emojis.map((e) => (
                    <button key={e} type="button" onClick={() => react(e)}>
                      {e}
                    </button>
                  ))}
                </span>
              )}
            </div>
          )}
        </div>
        {!!counts.length && (
          <div className="cr-reacts">
            {counts.map(({ e, who }) => (
              <button
                key={e}
                type="button"
                aria-pressed={who.some((w) => w[0] === c.me.id)}
                title={who.map((w) => memberName(c.room, w[0])).join(", ")}
                onClick={() => react(e)}
              >
                {e} {who.length}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
// The arrow that comes out while a message is pulled aside.
export function Pull({ by, own }: { by: number; own: boolean }) {
  return (
    <span
      aria-hidden
      className={"cr-pull" + (by >= 48 ? " on" : "")}
      style={{ [own ? "right" : "left"]: -by, opacity: Math.min(1, by / 48) }}
    >
      <Reply size={16} />
    </span>
  );
}
export function Poll({ c, i }: { c: Current; i: Item }) {
  const p = i.message!.poll!,
    all = new Set(p.options.flatMap((o) => o.votes)).size;
  return (
    <span className="cr-poll">
      <strong>{p.question}</strong>
      <small>
        {p.closed ? "Đã kết thúc" : p.many ? "Chọn nhiều" : "Chọn một"} · {all}{" "}
        người đã chọn
      </small>
      {p.options.map((o) => (
        <button
          key={o.id}
          type="button"
          disabled={p.closed || c.room.closed}
          aria-pressed={o.votes.includes(c.me.id)}
          title={o.votes.map((x) => memberName(c.room, x)).join(", ")}
          style={{
            backgroundSize: (all ? (o.votes.length / all) * 100 : 0) + "% 100%",
          }}
          onClick={() =>
            c.run({ op: "vote", room: c.room.id, message: i.id, option: o.id })
          }
        >
          <span>{o.text}</span>
          <b>{o.votes.length}</b>
        </button>
      ))}
      {!p.closed && (i.message!.by === c.me.id || c.lead) && (
        <button
          type="button"
          className="cr-link"
          onClick={() =>
            c.run({ op: "endPoll", room: c.room.id, message: i.id })
          }
        >
          Kết thúc bình chọn
        </button>
      )}
    </span>
  );
}

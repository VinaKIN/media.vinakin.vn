import { createPortal } from "react-dom";
import { HeaderPanel } from "../../crm/SuiteHeader";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  Info,
  LockKeyhole,
  MessageCircle,
  Users,
} from "lucide-react";
import { partText } from "../../../lib/group/chat-parts";
import type { Person } from "../../../lib/group/chat-people";
import { quiet, type Device } from "../../../lib/group/chat-prefs";
import {
  applyRoom,
  memberOf,
  hasOutside,
  roomCommand,
  type Rooms,
  type Side,
} from "../../../lib/group/chat-rooms";
import {
  callsMe,
  cardLabel,
  itemsOf,
  onSide,
  outsiders,
  projectView,
  textOf,
  titleOf,
  unreadBySide,
  type Item,
} from "../../../lib/group/chat-view";
import { pending, type Section } from "../../../lib/group/chat-work";
import {
  check,
  timeline,
  type Command,
  type View,
} from "../../../lib/group/model";
import { HubScope } from "../HubContext";
import { HubFrame, RoomInfo, RoomTools } from "../HubTools";
import { usePhone } from "../usePhoneKeyboard";
import { Workspace } from "../Workspace";
import { Compose } from "./Compose";
import {
  useCurrent,
  CurrentContext,
  DeskContext,
  type Current,
  type Desk as DeskValue,
  type Dialog,
  type Draft,
  type Entry,
} from "./context";
import { useAlerts } from "./alerts";
import { ShelfContext, useStaffShelf } from "./files";
import { DeskDialogs, RoomDialogs } from "./Dialogs";
import { Inbox } from "./Inbox";
import { Log } from "./Log";
import {
  CallButtons,
  DueBar,
  GroupPanel,
  PinBar,
  RoomButtons,
  WaitBar,
} from "./Panel";
import { Avatar } from "./parts";
import { Track } from "./Track";
import {
  saveDevice,
  saveRooms,
  uid,
  useNow,
  usePrefs,
  useRooms,
} from "./store";

type Pane = "auto" | "list" | "room" | "details";
export type DeskProps = {
  inboxTarget?: HTMLElement|null;
  base: View;
  me: Person;
  busy: boolean;
  send: (c: Command, uid?: string) => Promise<boolean>;
  portable: boolean;
  selected?: string;
  device: Device;
  pane: Pane;
  show: (p: Pane) => void;
  searching: boolean;
  setSearch: (on: boolean) => void;
  light: boolean;
  toggleTheme: () => void;
};
const wide = () => window.matchMedia("(min-width: 1206px)").matches;
const small = () => window.matchMedia("(max-width: 760px)").matches;

// The trial chat: people, groups and projects of one person.
export function Desk(props: DeskProps) {
  const { base, me, busy, send, pane, show } = props;
  const { state, error, warn, run } = useRooms(me.id),
    { prefs, save } = usePrefs(me.id),
    now = useNow(),
    phone = usePhone();
  const [chosen, choose] = useState(props.selected),
    [page, turn] = useState<Section>(props.selected ? "messages" : "home"),
    [dialog, ask] = useState<Dialog | null>(null),
    [target, aim] = useState(""),
    shelf = useStaffShelf(),
    [sides, setSides] = useState<Record<string, Side>>({});
  // Projects registered after the groups were first saved get a room on the fly.
  const rooms = useMemo<Rooms | null>(
    () => state && complete(state, base),
    [state, base],
  );
  const v = useMemo(
    () => (rooms ? projectView(base, rooms, me.id) : base),
    [base, rooms, me.id],
  );
  const entries = useMemo<Entry[]>(() => {
    if (!rooms || !prefs) return [];
    return rooms.rooms
      .filter((r) => memberOf(r, me.id))
      .map((room) => {
        const items = itemsOf(room, me.id, v),
          fresh = unreadBySide(room, items, me.id).all;
        return {
          room,
          items,
          title: titleOf(room, me.id),
          unread: Math.max(
            fresh.length,
            prefs.unread.includes(room.id) ? 1 : 0,
          ),
          calls: fresh.filter((i) => callsMe(i, me.id, v.position)).length,
          quiet: quiet(prefs, room.id, now),
        };
      })
      .filter(
        (e) =>
          e.room.kind !== "project" ||
          v.projects.some((p) => p.id === e.room.id),
      )
      .sort(
        (a, b) =>
          Number(prefs.pins.includes(b.room.id)) -
            Number(prefs.pins.includes(a.room.id)) ||
          (b.items.at(-1)?.at ?? b.room.at).localeCompare(
            a.items.at(-1)?.at ?? a.room.at,
          ),
      );
  }, [rooms, prefs, v, me.id, now]);
  const entry = entries.find((e) => e.room.id === chosen) ?? entries[0],
    alerts = entries.reduce((n, e) => n + (e.quiet ? 0 : e.unread), 0);
  useAlerts(
    entries,
    props.device,
    page === "messages" && !(phone && (pane === "list" || pane === "auto"))
      ? entry?.room.id
      : undefined,
  );
  useEffect(() => {
    document.title = (alerts ? "(" + alerts + ") " : "") + "VINAKIN CHAT";
  }, [alerts]);

  const reveal = useCallback(
    (info: boolean) => {
      if (!wide()) return show(info ? "details" : "room");
      if (info) saveDevice((d) => ({ ...d, panel: true }));
      show("auto");
    },
    [show],
  );
  // Shows a message, on whichever side of the room it is.
  const reach = useCallback(
    (room: string, message: string) => {
      const item = entries
        .find((e) => e.room.id === room)
        ?.items.find((i) => i.id === message);
      if (item && !item.step)
        setSides((s) => ({ ...s, [room]: item.internal ? "in" : "out" }));
      aim(message);
    },
    [entries],
  );
  const open = useCallback(
    (room: string, message = "") => {
      const e = entries.find((x) => x.room.id === room);
      if (message) reach(room, message);
      else if (e) setSides((s) => ({ ...s, [room]: firstSide(e, me.id) }));
      choose(room);
      aim(message);
      turn("messages");
      ask(null);
      props.setSearch(false);
      show(small() ? "room" : "auto");
      if (prefs?.unread.includes(room))
        save((p) => ({ ...p, unread: p.unread.filter((x) => x !== room) }));
    },
    // The setters of the parent never change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [prefs, save, show, entries, reach],
  );
  useEffect(() => {
    if (!target) return;
    const timer = requestAnimationFrame(() => {
      flash(target);
      aim("");
    });
    return () => cancelAnimationFrame(timer);
  }, [target, entry]);

  // Project messages live in the project's own history, so the CRM keeps
  // seeing them; who wrote them is added to the group record.
  async function toProject(
    project: string,
    text: string,
    internal: boolean,
    extra: Partial<Draft> & { from?: string },
  ) {
    const p = v.projects.find((x) => x.id === project);
    if (!p || !rooms) return "Không tìm thấy phòng.";
    const id = extra.id ?? uid(),
      command: Command = {
        op: "append",
        project,
        revision: timeline(v, p).revision,
        action: {
          op: "message",
          text,
          internal,
          ...(extra.asset ? { asset: extra.asset } : {}),
        },
      },
      note = roomCommand.safeParse(
        extra.from
          ? { op: "forward", room: project, id, text, from: extra.from }
          : {
              op: "say",
              room: project,
              id,
              text: extra.part
                ? (extra.text ?? "")
                : extra.card || extra.poll
                  ? ""
                  : text,
              internal,
              ...(extra.reply ? { reply: extra.reply } : {}),
              ...(extra.card ? { card: extra.card } : {}),
              ...(extra.poll ? { poll: extra.poll } : {}),
              ...(extra.part ? { part: extra.part } : {}),
            },
      ),
      refused = check(v, command);
    if (refused) return refused;
    if (!note.success) return "Kiểm tra lại nội dung vừa nhập.";
    const sign = (s: Rooms) =>
      applyRoom(complete(s, base), me.id, note.data, new Date().toISOString());
    try {
      // Tried first without saving: both stores accept it, or neither does.
      sign(rooms);
    } catch (e) {
      return e instanceof Error ? e.message : "Chưa gửi được.";
    }
    if (!(await send(command, id)))
      return "Chưa gửi được. Tin vẫn còn trong ô nhập, bạn thử lại.";
    return saveRooms(sign);
  }
  async function say(room: string, d: Draft) {
    if (busy) return false;
    if (rooms?.rooms.find((r) => r.id === room)?.kind !== "project")
      return run({
        op: "say",
        room,
        id: d.id ?? uid(),
        text: d.text,
        internal: d.internal,
        ...(d.reply ? { reply: d.reply } : {}),
        ...(d.card ? { card: d.card } : {}),
        ...(d.poll ? { poll: d.poll } : {}),
        ...(d.part ? { part: d.part } : {}),
      });
    const quoted = entries
      .find((e) => e.room.id === room)
      ?.items.find((i) => i.id === d.reply);
    const problem =
      quoted?.internal && !d.internal
        ? "Tin nội bộ không được trích ra cho người ngoài."
        : await toProject(
            room,
            d.part
              ? (partText(d.part) + (d.text ? ": " + d.text : "")).slice(
                  0,
                  1200,
                )
              : d.card
                ? "Thẻ " + cardLabel(d.card.kind) + " · " + d.card.id
                : d.poll
                  ? "Bình chọn: " + d.poll.question
                  : d.text,
            d.internal,
            d,
          );
    warn(problem);
    return !problem;
  }
  async function forward(item: Item, from: string, to: string[]) {
    for (const id of to) {
      const target = entries.find((e) => e.room.id === id),
        text = item.text || textOf(item);
      if (!target) return "Không tìm thấy phòng.";
      const problem =
        target.room.kind === "project"
          ? await toProject(id, text.slice(0, 1200), true, { from })
          : saveRooms((s) =>
              applyRoom(
                s,
                me.id,
                { op: "forward", room: id, id: uid(), text, from },
                new Date().toISOString(),
              ),
            );
      if (problem) return target.title + ": " + problem;
    }
    return "";
  }
  const direct = (who: string) => {
    const old = entries.find(
      (e) => e.room.kind === "direct" && memberOf(e.room, who),
    );
    if (old) return open(old.room.id);
    const id = uid();
    if (run({ op: "direct", id, with: who })) open(id);
  };
  // Projects without a saved room are written on their first change.
  const act: DeskValue["run"] = (c) => {
    if (!("room" in c) || state?.rooms.some((r) => r.id === c.room))
      return run(c);
    const problem = saveRooms((s) =>
      applyRoom(complete(s, base), me.id, c, new Date().toISOString()),
    );
    warn(problem);
    return !problem;
  };

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && key === "g" && !me.outside)
        ask({ kind: "new" });
      else if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        key === "f" &&
        page === "messages"
      )
        ask({ kind: "search" });
      else if (
        e.altKey &&
        (key === "arrowup" || key === "arrowdown") &&
        page === "messages" &&
        entry
      ) {
        const to =
          entries[entries.indexOf(entry) + (key === "arrowup" ? -1 : 1)];
        if (to) open(to.room.id);
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [entries, entry, me.outside, open, page]);

  if (!rooms || !prefs)
    return (
      <p className="vc-empty" role="alert">
        Không đọc được dữ liệu nhóm. Đã khóa ghi để bảo vệ dữ liệu.
      </p>
    );
  const desk: DeskValue = {
    v,
    me,
    state: rooms,
    now,
    portable: props.portable,
    entries,
    prefs,
    savePrefs: save,
    run: act,
    error,
    warn,
    open,
    direct,
    dialog,
    show: ask,
    say,
    forward,
  };
  const project =
    entry?.room.kind === "project"
      ? v.projects.find((p) => p.id === entry.room.id)
      : undefined;
  const thread = project && timeline(v, project);
  const body = entry && (
    <Conversation
      key={entry.room.id}
      desk={desk}
      entry={entry}
      chosen={sides[entry.room.id]}
      turn={(side) => setSides((s) => ({ ...s, [entry.room.id]: side }))}
      back={() => show("list")}
      jump={(id) => {
        if (small()) show("room");
        reach(entry.room.id, id);
      }}
      toggle={() => {
        if (!wide()) return show(pane === "details" ? "room" : "details");
        const shown =
          pane === "details" || (pane === "auto" && props.device.panel);
        saveDevice((d) => ({ ...d, panel: !shown }));
        show("auto");
      }}
      hide={() => {
        if (wide()) saveDevice((d) => ({ ...d, panel: false }));
        show(wide() ? "auto" : "room");
      }}
    />
  );
  const inbox = (
    <HubFrame>
      <Inbox
        chosen={entry?.room.id}
        review={(e) => {
          const p = v.projects.find((x) => x.id === e.room.id);
          return !!p && v.now < p.until && pending(v, timeline(v, p));
        }}
      />
      {body ?? (
        <div className="vc-empty">
          <MessageCircle />
          Chưa có cuộc trò chuyện nào.
        </div>
      )}
    </HubFrame>
  );
  return (
    <ShelfContext.Provider value={shelf}>
      <DeskContext.Provider value={desk}>
        {props.inboxTarget &&
          createPortal(
            <HeaderPanel title="Thông báo" count={alerts}>
              {!alerts && <p>Không có tin nhắn chưa đọc.</p>}
              {entries
                .filter((e) => !e.quiet && e.unread)
                .map((e) => (
                  <button
                    key={e.room.id}
                    type="button"
                    onClick={(event) => {
                      event.currentTarget
                        .closest<HTMLElement>("[popover]")
                        ?.hidePopover();
                      open(e.room.id);
                    }}
                  >
                    {e.room.name} · {e.unread}
                  </button>
                ))}
            </HeaderPanel>,
            props.inboxTarget,
          )}
        <Workspace
          v={v}
          page={page}
          setPage={(next) => {
            turn(next);
            // The room behind another page must not hold a Back step.
            if (next !== "messages") show("auto");
          }}
          light={props.light}
          toggleTheme={props.toggleTheme}
          roomy={props.device.roomy}
          setRoomy={(roomy) => saveDevice((d) => ({ ...d, roomy }))}
          searching={props.searching}
          setSearch={props.setSearch}
          openRoom={(id, details) => {
            open(id);
            if (details) reveal(true);
          }}
        >
          {project && thread ? (
            <HubScope
              key={project.id}
              room={{
                v,
                p: project,
                thread,
                busy,
                submit: (action) =>
                  action.op === "message"
                    ? say(project.id, {
                        text: action.text,
                        internal: action.internal,
                        ...(action.asset ? { asset: action.asset } : {}),
                      })
                    : send({
                        op: "append",
                        project: project.id,
                        revision: thread.revision,
                        action,
                      }),
              }}
              show={reveal}
              reach={(id) => reach(project.id, id)}
            >
              {inbox}
            </HubScope>
          ) : (
            <div className="ph-frame">{inbox}</div>
          )}
        </Workspace>
        <DeskDialogs />
        {error && !dialog && (
          <div className="cw-toast" role="alert">
            {error}
            <button onClick={() => warn("")}>Đóng</button>
          </div>
        )}
      </DeskContext.Provider>
    </ShelfContext.Provider>
  );
}
// Rooms for projects that have none yet, led by the sale in charge.
function complete(s: Rooms, v: View): Rooms {
  const missing = v.projects.filter((p) => !s.rooms.some((r) => r.id === p.id));
  if (!missing.length) return s;
  return {
    rooms: [
      ...s.rooms,
      ...missing.map((p): Rooms["rooms"][number] => ({
        id: p.id,
        kind: "project",
        name: p.name.slice(0, 80),
        at: p.at,
        members: [
          { id: "sale-1", rank: "lead" },
          { id: "gd", rank: "member" },
          { id: "ql-1", rank: "member" },
          { id: "dl-1", rank: "member", outside: true },
        ],
        waiting: [],
        blocked: [],
        invites: [],
        messages: [],
        reactions: {},
        seen: {},
        pins: [],
        notes: [],
        decisions: [],
        todos: [],
        reminders: [],
        onlyLead: false,
        closed: false,
        log: [],
      })),
    ],
  };
}
// A room opens on the inside, unless only the shared side has news.
function firstSide(e: Entry, me: string): Side {
  const fresh = unreadBySide(e.room, e.items, me);
  return fresh.out.length && !fresh.in.length ? "out" : "in";
}
function flash(id: string) {
  const node = document.getElementById("event-" + id);
  node?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  node?.animate?.(
    [{ backgroundColor: "#f4bc5366" }, { backgroundColor: "transparent" }],
    { duration: 2000 },
  );
}

function Conversation({
  desk,
  entry,
  chosen,
  turn,
  back,
  jump,
  toggle,
  hide,
}: {
  desk: DeskValue;
  entry: Entry;
  chosen?: Side;
  turn: (s: Side) => void;
  back: () => void;
  jump: (id: string) => void;
  toggle: () => void;
  hide: () => void;
}) {
  const { room, items, title } = entry,
    mine = memberOf(room, desk.me.id)!,
    [reply, respond] = useState<Item>(),
    // Kept from when the room was opened, for the summary.
    [fresh] = useState(() => unreadBySide(room, items, desk.me.id).all),
    [first] = useState(() => firstSide(entry, desk.me.id)),
    outside = outsiders(room).filter((n) => n !== desk.me.name),
    split = !desk.me.outside && hasOutside(room),
    side = split ? (chosen ?? first) : desk.me.outside ? "out" : "in",
    unread = unreadBySide(room, items, desk.me.id);
  const c: Current = {
    ...desk,
    entry,
    room,
    items,
    title,
    lead: mine.rank === "lead",
    helper: mine.rank !== "member",
    outside: desk.me.outside ? [] : outside,
    // A quote of a message that was taken back meanwhile is dropped.
    reply:
      reply && items.find((i) => i.id === reply.id && !i.message?.recalled),
    respond,
    side,
    split,
    shown: split ? items.filter((i) => onSide(i, side)) : items,
    turn: (s) => {
      // A quote from one side must not travel to the other.
      respond(undefined);
      turn(s);
    },
    waits: { in: unread.in.length, out: unread.out.length },
    fresh,
    jump,
  };
  // Nobody follows a quote across: jumping to the other side drops it too.
  if (c.reply && split && !onSide(c.reply, side)) c.reply = undefined;
  const { me } = desk,
    look = useCallback(
      (last: string) => {
        // Marking as read must never show an error over the conversation.
        saveRooms((s) =>
          s.rooms.some((r) => r.id === room.id)
            ? applyRoom(
                s,
                me.id,
                {
                  op: "seen",
                  room: room.id,
                  message: last,
                  ...(split ? { side } : {}),
                },
                new Date().toISOString(),
              )
            : s,
        );
      },
      [me.id, room.id, split, side],
    );
  const staff = room.members.length - outsiders(room).length;
  const wrap = (children: ReactNode) => (
    <CurrentContext.Provider value={c}>{children}</CurrentContext.Provider>
  );
  return wrap(
    <>
      <div className="vc-conversation">
        <div className="vc-room-head">
          <button
            className="vc-icon vc-back"
            aria-label="Về hộp thư"
            onClick={back}
          >
            <ArrowLeft size={20} />
          </button>
          <Avatar label={title} />
          <div>
            <h2>{title}</h2>
            <small>
              {room.kind === "direct"
                ? "Chat riêng"
                : staff +
                  " nhân viên" +
                  (outsiders(room).length
                    ? " · " + outsiders(room).length + " người ngoài"
                    : "")}
              {room.link &&
                room.link.kind !== "project" &&
                " · " + cardLabel(room.link.kind) + " " + room.link.id}
            </small>
          </div>
          <RoomButtons />
          <CallButtons />
          <RoomTools />
          <button
            className="vc-icon vc-info"
            aria-label="Thông tin hội thoại"
            aria-controls="vc-details"
            title="Thông tin hội thoại"
            onClick={toggle}
          >
            <Info size={19} />
          </button>
        </div>
        <Sides />
        <Track />
        <WaitBar />
        <PinBar />
        <DueBar />
        <Log key={"log-" + side} look={look} />
        <Compose key={"o-" + side} />
      </div>
      <RoomInfo close={hide}>
        <GroupPanel close={hide} />
      </RoomInfo>
      <RoomDialogs />
    </>,
  );
}

// The dealer's name when there is one, else how many people are outside.
export const outName = (c: Current) =>
  c.outside.length === 1
    ? c.outside[0]
    : (c.room.kind === "project" ? "Đại lý" : "Người ngoài") +
      " · " +
      c.outside.length;
function Sides() {
  const c = useCurrent()!;
  if (!c.split) return null;
  return (
    <div className="cr-sides" role="group" aria-label="Ngăn trò chuyện">
      {(["in", "out"] as const).map((s) => (
        <button
          key={s}
          type="button"
          className={"cr-side-" + s}
          aria-pressed={c.side === s}
          onClick={() => c.side !== s && c.turn(s)}
        >
          {s === "in" ? <LockKeyhole size={14} /> : <Users size={15} />}
          <span>{s === "in" ? "Nội bộ" : outName(c)}</span>
          {!!c.waits[s] && c.side !== s && (
            <b aria-label={c.waits[s] + " tin mới"}>
              {c.waits[s] > 99 ? "99+" : c.waits[s]}
            </b>
          )}
        </button>
      ))}
    </div>
  );
}

import { meOf, person } from "./chat-people";
import { stickerOf } from "./chat-extra";
import { partLines, partText } from "./chat-parts";
import { fold, handles } from "./chat-work";
import {
  allName,
  hasOutside,
  isOutside,
  memberName,
  memberOf,
  mentions,
  readable,
  seenAt,
  type Message,
  type Room,
  type Rooms,
  type Side,
} from "./chat-rooms";
import {
  eventLabel,
  timeline,
  type GroupEvent,
  type Position,
  type View,
} from "./model";

export const recalledText = "Tin đã thu hồi";
// One line of a conversation, whichever store it came from.
export type Item = {
  id: string;
  at: string;
  by: string;
  who: string;
  mine: boolean;
  outside: boolean;
  internal: boolean;
  text: string;
  // Set for messages of groups, and of projects since people have names.
  message?: Message;
  // Set for everything in a project room.
  event?: GroupEvent;
  step?: true;
};

const roomOf = (s: Rooms, id: string) => s.rooms.find((r) => r.id === id);
// Project data as this person may see it: only rooms they are in, and only the
// present text of messages that were edited or taken back.
export function projectView(v: View, s: Rooms, me: string): View {
  const mine = new Set(
    v.projects
      .filter((p) => {
        const r = roomOf(s, p.id);
        // Projects registered later belong to whoever holds the role.
        return r ? memberOf(r, me) : meOf(v.position).id === me;
      })
      .map((p) => p.id),
  );
  const text = new Map(
    s.rooms
      .filter((r) => r.kind === "project")
      .flatMap((r) => r.messages.map((m) => [m.id, m] as const)),
  );
  return {
    ...v,
    projects: v.projects.filter((p) => mine.has(p.id)),
    events: v.events
      .filter((e) => mine.has(e.project))
      .map((e) => {
        const m = text.get(e.id);
        if (e.action.op !== "message" || !m) return e;
        if (!m.recalled && !m.edited) return e;
        const { op, internal } = e.action;
        return {
          ...e,
          action: { op, internal, text: m.recalled ? recalledText : m.text },
        };
      }),
  };
}

export function itemsOf(r: Room, me: string, v: View): Item[] {
  const own = (m: Message): Item => ({
    id: m.id,
    at: m.at,
    by: m.by,
    who: memberName(r, m.by),
    mine: m.by === me,
    outside: isOutside(r, m.by),
    internal: m.internal,
    text: m.recalled ? recalledText : m.text,
    message: m,
  });
  if (r.kind !== "project") return readable(r, me).map(own);
  const p = v.projects.find((x) => x.id === r.id);
  if (!p) return [];
  const events = timeline(v, p).events.map((e): Item => {
    const message = r.messages.find((m) => m.id === e.id),
      by = message?.by ?? meOf(e.position).id;
    return {
      id: e.id,
      at: message?.at ?? e.at,
      by,
      who: memberName(r, by),
      mine: by === me,
      outside: e.position === "dealer",
      internal: e.action.op === "message" && e.action.internal,
      text: eventLabel(e.action),
      event: e,
      ...(message ? { message } : {}),
      ...(e.action.op === "message" ? {} : { step: true as const }),
    };
  });
  // Guests who came in by a code write here only, not in the project history.
  const guests = readable(r, me)
    .filter((m) => isGuest(m.by) && !events.some((e) => e.id === m.id))
    .map(own);
  // The project keeps its own order; guests are placed in between.
  for (const g of guests)
    events.splice(events.findLastIndex((e) => e.at <= g.at) + 1, 0, g);
  return events;
}
// Not in the staff list: let in by a code.
const isGuest = (who: string) => !person(who);

// A step of the project belongs to both sides.
export const onSide = (i: Item, side: Side) =>
  !!i.step || i.internal === (side === "in");

export const titleOf = (r: Room, me: string) =>
  r.kind === "direct"
    ? memberName(r, r.members.find((m) => m.id !== me)?.id ?? me)
    : r.name;
export function unreadItems(list: Item[], seen?: string) {
  const at = seen ? list.findIndex((i) => i.id === seen) : -1;
  return list.slice(at + 1).filter((i) => !i.mine);
}
// Each side is read on its own; a step is read once either side shows it.
export function unreadBySide(r: Room, list: Item[], me: string) {
  const after = (side: Side) => {
      const seen = seenAt(r, me, side);
      return seen ? list.findIndex((i) => i.id === seen) : -1;
    },
    mark = { in: after("in"), out: after("out") },
    fresh = list.filter(
      (i, n) =>
        !i.mine &&
        n >
          (i.step
            ? Math.max(mark.in, mark.out)
            : i.internal
              ? mark.in
              : mark.out),
    );
  return {
    all: fresh,
    in: fresh.filter((i) => !i.step && i.internal),
    out: fresh.filter((i) => !i.step && !i.internal),
  };
}
// Handles by role come from messages written before people had names.
export const callsMe = (i: Item, me: string, role: Position) =>
  !i.message?.recalled &&
  (mentions(i.text, person(me)?.name ?? "") ||
    (meOf(role).id === me && i.text.includes(handles[role])));
export const seenBy = (r: Room, list: Item[], id: string) => {
  const at = list.findIndex((i) => i.id === id),
    item = list[at];
  if (!item) return [];
  return r.members.filter((m) => {
    if (m.id === item.by || (m.outside && item.internal)) return false;
    // An outsider has one side only; staff read each side apart.
    const seen = item.step
      ? [r.seen[m.id], seenAt(r, m.id, "out")]
      : [seenAt(r, m.id, m.outside || item.internal ? "in" : "out")];
    return seen.some((s) => list.findIndex((i) => i.id === s) >= at);
  });
};
// Kinds a search can be narrowed to.
export const finds = [
  { id: "file", name: "Ảnh, tệp" },
  { id: "link", name: "Liên kết" },
  { id: "poll", name: "Bình chọn" },
  { id: "card", name: "Thẻ hồ sơ" },
  { id: "measure", name: "Phiếu đo" },
  { id: "ask", name: "Xin duyệt" },
  { id: "task", name: "Giao việc" },
  { id: "sticker", name: "Nhãn dán" },
  { id: "step", name: "Bước công trình" },
] as const;
export type Find = (typeof finds)[number]["id"];
const isKind = (i: Item, kind: Find) => {
  switch (kind) {
    case "file":
      return (
        i.message?.part?.kind === "files" ||
        (i.event?.action.op === "message" && !!i.event.action.asset)
      );
    case "link":
      return !!textOf(i).match(linkPattern);
    case "poll":
      return !!i.message?.poll;
    case "card":
      return !!i.message?.card;
    case "measure":
    case "ask":
    case "task":
      return i.message?.part?.kind === kind;
    case "sticker":
      return !!stickerOf(i.text);
    case "step":
      return !!i.step;
  }
};
export function findIn(
  list: Item[],
  f: {
    text?: string;
    by?: string;
    from?: string;
    to?: string;
    kind?: Find | "";
    side?: Side | "";
  },
) {
  const words = fold(f.text ?? "")
    .split(/\s+/)
    .filter(Boolean);
  return list.filter((i) => {
    const day = new Date(Date.parse(i.at) + 7 * 3600000)
        .toISOString()
        .slice(0, 10),
      part = i.message?.part,
      text = fold(
        textOf(i) + " " + i.who + (part ? " " + partLines(part) : ""),
      );
    return (
      !i.message?.recalled &&
      words.every((w) => text.includes(w)) &&
      (!f.by || i.by === f.by) &&
      (!f.kind || isKind(i, f.kind)) &&
      (!f.side || (!i.step && onSide(i, f.side))) &&
      (!f.from || day >= f.from) &&
      (!f.to || day <= f.to)
    );
  });
}
export const textOf = (i: Item) =>
  i.message?.recalled
    ? recalledText
    : i.message?.part
      ? partText(i.message.part) + (i.message.text ? ": " + i.message.text : "")
      : i.message?.poll && !i.event
        ? "Bình chọn: " + i.message.poll.question
        : i.message?.card && !i.text
          ? "Thẻ " + cardLabel(i.message.card.kind) + " · " + i.message.card.id
          : i.text.replace(/\*\*([^*\n]+)\*\*/g, "$1");
export const cardLabel = (k: "customer" | "quote" | "order" | "product") =>
  ({
    customer: "khách hàng",
    quote: "báo giá",
    order: "đơn hàng",
    product: "hàng hóa",
  })[k];

export const linkPattern = /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)]/g;
export const linksIn = (list: Item[]) =>
  list.flatMap((i) =>
    (textOf(i).match(linkPattern) ?? []).map((url) => ({ url, item: i })),
  );
export type Piece = { kind: "text" | "bold" | "link" | "name"; text: string };
// Bold between ** **, links, and names of people in the room.
export function pieces(text: string, names: string[]): Piece[] {
  const known = [
    allName,
    ...names.map((n) => "@" + n),
    ...Object.values(handles),
  ]
    .sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const all = new RegExp(
    `(${linkPattern.source})|\\*\\*([^*\\n]+)\\*\\*|(${known.join("|")})`,
    "g",
  );
  const out: Piece[] = [];
  let last = 0;
  for (const m of text.matchAll(all)) {
    if (m.index > last)
      out.push({ kind: "text", text: text.slice(last, m.index) });
    out.push(
      m[1]
        ? { kind: "link", text: m[1] }
        : m[2]
          ? { kind: "bold", text: m[2] }
          : { kind: "name", text: m[3] },
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

// What happened while this person was away. Counting only, no AI.
export function digest(r: Room, fresh: Item[], me: string, role: Position) {
  const since = fresh[0]?.at ?? "";
  const by = new Map<string, number>();
  for (const i of fresh) by.set(i.who, (by.get(i.who) ?? 0) + 1);
  return {
    count: fresh.length,
    people: [...by].sort((a, b) => b[1] - a[1]),
    calls: fresh.filter((i) => callsMe(i, me, role)),
    steps: fresh.filter((i) => i.step),
    polls: fresh.filter((i) => i.message?.poll && !i.message.poll.closed),
    decisions: since ? r.decisions.filter((d) => d.at >= since) : [],
    todos: r.todos.filter((t) => !t.done && t.owner === me),
  };
}
export const outsiders = (r: Room) =>
  hasOutside(r)
    ? r.members.filter((m) => m.outside).map((m) => memberName(r, m.id))
    : [];

export function complete(s: Rooms, v: View): Rooms {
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

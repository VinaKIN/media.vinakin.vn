import {
  memberName,
  memberOf,
  mentions,
  hasOutside,
  type Message,
  type Room,
  type Rooms,
} from "../../../lib/group/chat-rooms";
import { meOf, person } from "../../../lib/group/chat-people";
import {
  itemsOf,
  projectView,
  unreadBySide,
} from "../../../lib/group/chat-view";
import { type View } from "../../../lib/group/model";
import { quiet, type Prefs } from "../../../lib/group/chat-prefs";
import type { DB, Row } from "../../../lib/crm/sales-model";
import { visible } from "../../../lib/crm/sales-store";
export function canShare(row: Row, room: Room, db: DB) {
  return (
    ["quote", "order", "customer", "product"].includes(row.kind) &&
    !hasOutside(room) &&
    !room.closed &&
    room.kind !== "project" &&
    room.members.every((m) => {
      const p = person(m.id);
      return (
        !!p?.role &&
        p.role !== "dealer" &&
        meOf(p.role).id === m.id &&
        visible(row, p.role, db)
      );
    })
  );
}
export function inbox(s: Rooms, v: View, me: string, db: DB, prefs: Prefs) {
  const view = projectView(v, s, me);
  const threads = s.rooms.flatMap((room) => {
    if (
      !memberOf(room, me) ||
      v.position === "dealer" ||
      meOf(v.position).id !== me
    )
      return [];
    if (
      room.link &&
      room.link.kind !== "project" &&
      db[room.link.id]?.kind !== room.link.kind
    )
      return [];
    const project = v.projects.find(
      (p) => p.id === (room.kind === "project" ? room.id : room.link?.id),
    );
    if ((room.kind === "project" || room.link?.kind === "project") && !project)
      return [];
    const items = itemsOf(room, me, view).filter(
      (i) =>
        !i.message?.card || db[i.message.card.id]?.kind === i.message.card.kind,
    );
    const messages: Message[] = items.flatMap((i) =>
      i.step
        ? []
        : [
            i.message ?? {
              id: i.id,
              by: i.by,
              at: i.at,
              internal: i.internal,
              text:
                i.event?.action.op === "message" ? i.event.action.text : i.text,
            },
          ],
    );
    const fresh = unreadBySide(room, items, me).all.filter(
      (i) => !i.message?.recalled,
    );
    const muted =
      quiet(prefs, room.id, v.now) || prefs.archived.includes(room.id);
    const unread = muted
      ? 0
      : Math.max(fresh.length, Number(prefs.unread.includes(room.id)));
    const name =
      room.kind === "direct"
        ? memberName(room, room.members.find((p) => p.id !== me)?.id ?? me)
        : room.name;
    const mentioned = fresh.some((m) => mentions(m.text, memberName(room, me)));
    const pinned = prefs.pins.includes(room.id);
    return [
      {
        room,
        name,
        messages,
        unread,
        mentioned,
        pinned,
        project,
        muted,
        personal: prefs.labels[room.id],
        lastItem: items.at(-1)?.id,
      },
    ];
  });
  return threads.sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      Number(b.unread > 0) - Number(a.unread > 0) ||
      (b.messages.at(-1)?.at ?? b.room.at).localeCompare(
        a.messages.at(-1)?.at ?? a.room.at,
      ),
  );
}
export type Thread = ReturnType<typeof inbox>[number];
export const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
export const key = () => crypto.randomUUID();
export const progress = [
  "Mới nhận",
  "Đã tiếp nhận",
  "Đang xử lý",
  "Chờ phản hồi",
  "Hoàn thành",
] as const;

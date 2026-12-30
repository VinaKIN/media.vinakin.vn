import type { DB } from "../../../lib/crm/sales-model";
import { people, staff } from "../../../lib/group/chat-people";
import { memberOf, type Room } from "../../../lib/group/chat-rooms";
import { sees } from "../../../lib/group/chat-cards";

export function groupChoices(me: string, db: DB, room?: Room) {
  if (
    !staff(me) ||
    (room && (!memberOf(room, me) || room.closed || room.kind === "direct"))
  )
    return [];
  const link = room?.link;
  const record = link && link.kind !== "project" ? db[link.id] : undefined;
  if (link && link.kind !== "project" && record?.kind !== link.kind) return [];
  return people.filter(
    (p) =>
      !p.outside &&
      p.id !== me &&
      (!room ||
        (!memberOf(room, p.id) && !room.blocked.some((b) => b.id === p.id))) &&
      (!record || sees(db, p.id, record)),
  );
}

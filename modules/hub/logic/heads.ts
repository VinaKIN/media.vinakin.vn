import type { Prefs } from "../../../lib/group/chat-prefs";
import type { Thread } from "./inbox";

export function dismissedRooms(raw: string | undefined | null): string[] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    if (Array.isArray(data)) {
      const ids = data.filter(
        (id: unknown): id is string =>
          typeof id === "string" && id.length > 0 && id.length <= 64,
      );
      return [...new Set(ids)];
    }
  } catch {
    // A damaged list of links must never block the user's inbox.
  }
  return [];
}
export function recentRooms(raw: string | undefined | null) {
  return dismissedRooms(raw).slice(0, 5);
}
export function rememberRoom(current: string[], id: string) {
  return [id, ...current.filter((room) => room !== id)].slice(0, 5);
}

// The list is a view of this user's inbox. A stored id cannot grant access.
export function chatHeads(
  threads: Thread[],
  prefs: Prefs,
  recent: string[],
  dismissed: string[] = [],
  added: string[] = [],
) {
  const available = threads.filter(
    (t) => !t.room.closed && !t.muted && !prefs.archived.includes(t.room.id),
  );
  const byId = new Map(available.map((t) => [t.room.id, t]));
  const order = new Set([...added, ...prefs.pins, ...recent]);
  const selected: Thread[] = [];
  for (const id of order) {
    const t = byId.get(id);
    if (t) selected.push(t);
    if (selected.length === 5) break;
  }
  for (const t of available) {
    if (selected.length >= 3) break;
    if (!order.has(t.room.id) && t.messages.length) selected.push(t);
  }
  // Filter after choosing defaults so closing a bubble does not refill its slot.
  return selected.filter((t) => !dismissed.includes(t.room.id));
}

export function avatarTone(id: string) {
  return Array.from(id).reduce((n, c) => (n * 5 + c.charCodeAt(0)) % 7, 0);
}

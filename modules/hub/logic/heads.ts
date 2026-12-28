import type { Prefs } from "../../../lib/group/chat-prefs";
import type { Thread } from "./inbox";

export function recentRooms(raw: string | undefined | null): string[] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    if (Array.isArray(data)) {
      const ids = data.filter(
        (id: unknown): id is string =>
          typeof id === "string" && id.length > 0 && id.length <= 64,
      );
      return [...new Set(ids)].slice(0, 5);
    }
  } catch {
    // A damaged list of links must never block the user's inbox.
  }
  return [];
}
export function rememberRoom(current: string[], id: string) {
  return [id, ...current.filter((room) => room !== id)].slice(0, 5);
}

// The list is a view of this user's inbox. A stored id cannot grant access.
export function chatHeads(threads: Thread[], prefs: Prefs, recent: string[]) {
  const available = threads.filter(
    (t) => !t.room.closed && !t.muted && !prefs.archived.includes(t.room.id),
  );
  const byId = new Map(available.map((t) => [t.room.id, t]));
  const order = new Set([...prefs.pins, ...recent]);
  const selected: Thread[] = [];
  for (const id of order) {
    const t = byId.get(id);
    if (t) selected.push(t);
    if (selected.length === 5) return selected;
  }
  for (const t of available) {
    if (selected.length >= 3) break;
    if (!order.has(t.room.id) && t.messages.length) selected.push(t);
  }
  return selected;
}

export function avatarTone(id: string) {
  return Array.from(id).reduce((n, c) => (n * 5 + c.charCodeAt(0)) % 7, 0);
}

import {
  dispatch,
  envelope,
  initial,
  nowFor,
  requireStep,
  switchSeat,
  view,
  type Review,
  type Seat,
  type Snapshot,
} from "./operations";
import { advance } from "./suite";
import { change, start } from "./ui/logic";

export type Room = {
  data: Review;
  last?: { key: string; actor: Seat; action: string };
};

// Only sample data. The role picker is scoped to this tab, not an authenticated identity.
export function applyPreview(
  room: Room,
  seat: Seat,
  body: unknown,
  now: number,
) {
  const { cmd, key, version } = envelope.parse(body);
  const s = room.data;
  const action = JSON.stringify([version, cmd]);
  if (room.last?.key === key) {
    if (room.last.actor !== seat || room.last.action !== action)
      throw Error("CONFLICT");
    return;
  }
  if (version !== s.version) throw Error("STALE");
  if (cmd.op === "step") {
    const role = requireStep(seat, s.flow, cmd.brand, cmd.step);
    s.flow = change(
      s.flow,
      cmd.brand,
      role,
      cmd.step,
      cmd.step === 5 ? cmd.fault : "Thành công",
      seat,
    );
  } else if (cmd.op === "round") {
    if (seat !== "Giám đốc") throw Error("FORBIDDEN");
    s.flow = start(s.flow.round + 1);
  } else dispatch(s, seat, cmd, now);
  s.version++;
  room.last = { key, actor: seat, action };
}

export function openReview() {
  let seat: Seat = "Giám đốc";
  return (route: string, body?: unknown) =>
    new Promise<Snapshot>((resolve, reject) => {
      const req = indexedDB.open("vinakin.marketing.preview.v10b", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("review");
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        // One read/write transaction serializes changes even across browser tabs.
        const tx = db.transaction("review", "readwrite");
        db.close();
        const store = tx.objectStore("review");
        const read = store.get("room");
        let next: Snapshot;
        tx.onabort = () => reject(tx.error ?? Error("STORAGE"));
        tx.oncomplete = () => {
          seat = next.seat;
          resolve(next);
        };
        read.onsuccess = () => {
          try {
            const wall = Date.now();
            const room: Room = read.result ?? { data: initial(wall, true) };
            const s = room.data,
              now = nowFor(s, wall);
            const actor =
              route === "/seat" ? switchSeat.parse(body).seat : seat;
            const before = s.version;
            if (route === "/run") applyPreview(room, actor, body, now);
            else if (route === "/view" || route === "/seat") {
              if (advance(s, now)) s.version++;
            } else throw Error("INVALID");
            next = view(s, actor, nowFor(s, wall));
            if (!read.result || before !== s.version) store.put(room, "room");
          } catch (e) {
            tx.abort();
            reject(e);
          }
        };
      };
    });
}

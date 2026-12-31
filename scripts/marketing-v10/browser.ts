// Phòng thử chỉ dùng vai trò mẫu. Không đọc phiên vận hành.
import {
  dispatch,
  envelope,
  initial,
  nowFor,
  requireStep,
  switchSeat,
  time,
  view,
  type Seat,
  type Review,
  type Snapshot,
} from "./operations";
import { advance, stopEmails } from "./suite";
import { z } from "zod";
import { previewOwners } from "../../lib/crm/marketing-owner";
import { change, start } from "./ui/logic";
import { sharedSeat, viewKey } from "../../shared/shell/marketing-data";

export type Room = {
  state: Review;
  studioOptOutRead?: boolean;
  receipts?: Record<string,{seat:Seat;command:string}>;
  last?: { key: string; seat: Seat; command: string };
};

const legacyStudio = z.object({ unsub: z.array(z.string()) });

// Chỉ nhập các lệnh hủy đã lưu trên máy của bản B trước khi chạy lịch lần đầu.
export function readStudioOptOut(room: Room, raw: string | null) {
  if (room.studioOptOutRead) return false;
  const db = room.state;
  const ids = new Set(db.leads.map(t => t.contactId));
  const blocked = raw ? legacyStudio.parse(JSON.parse(raw)).unsub : [];
  for (const id of new Set(blocked)) {
    if (!ids.has(id)) continue;
    (db.marketing.grants[id] ??= {}).Email = false;
    stopEmails(db, id);
  }
  room.studioOptOutRead = true;
  return true;
}

// Trước đây lần nhập đầu của Sale đặt quyền theo liên hệ. Chỉ trả quyền về
// chính nhu cầu đã ghi bằng chứng, không cấp cho dự án tiếp theo hay mở lại lệnh hủy.
function scopeLegacyConsent(db: Review) {
  let changed = false;
  for (const t of db.leads) {
    const a = t.life;
    if (!a?.by || a.channels) continue;
    a.channels = [];
    if (a.oa && a.proof) a.channels.push("Zalo OA");
    const grants = db.marketing.grants[t.contactId];
    if (grants && t.id === t.contactId) {
      for (const channel of ["Email", "SMS Brandname"] as const) {
        if (grants[channel] !== true) continue;
        if (a.proof) a.channels.push(channel);
        delete grants[channel];
      }
    }
    changed = true;
  }
  return changed;
}

export function transition(
  room: Room,
  seat: Seat,
  wall: number,
  request?: unknown,
) {
  const s = room.state;
  const scoped = scopeLegacyConsent(s);
  const now = nowFor(s, wall);
  if (request !== undefined) {
    const { cmd, key, version } = envelope.parse(request);
    const command = JSON.stringify(cmd);
    const receipt=room.receipts?.[key];
    if(receipt){if(receipt.seat!==seat||receipt.command!==command)throw Error("CONFLICT");return false}
    if (room.last?.key === key) {
      if (room.last.seat !== seat || room.last.command !== command)
        throw Error("CONFLICT");
      return false;
    }
    if (version !== s.version) throw Error("STALE");
    if (cmd.op === "step") {
      const role = requireStep(seat, s.flow, cmd.brand, cmd.step);
      s.flow = change(s.flow, cmd.brand, role, cmd.step, cmd.fault, seat);
      const last = s.flow.log.at(-1);
      if (last) last.at = time(now);
    } else if (cmd.op === "round") {
      if (seat !== "Giám đốc") throw Error("FORBIDDEN");
      s.flow = start(s.flow.round + 1);
    } else {
      const route = ["add", "need", "assign", "reconcile"].includes(cmd.op) ||
        (cmd.op === "marketing" && cmd.task.kind === "capture");
      const owners = route && !previewB && typeof window !== "undefined" && !("vkV5" in window)
        ? previewOwners() : undefined;
      dispatch(s, seat, cmd, now, owners);
    }
    if(cmd.op==="capture") (room.receipts??={})[key]={seat,command};
    room.last = { key, seat, command };
  } else if (!advance(s, now) && !scoped) return false;
  s.version++;
  return true;
}

// Một giao dịch đọc và ghi cho mỗi lệnh, kể cả khi hai thẻ cùng gửi.
import {previewB} from "./flag";
const previewKey=previewB?"vk.mkt.seat.previewB":viewKey;
const store = "preview";
function activeProfile() {
  if (typeof window === "undefined") return "director";
  try {
    return sessionStorage.getItem("vk.group.position") ?? "director";
  } catch {
    return "";
  }
}
export function canSelectSeat(next: Seat, profile = activeProfile()) {
  return profile === "director" || sharedSeat(profile) === next;
}
function initialSeat(): Seat | null {
  if (typeof window === "undefined") return "Giám đốc";
  try {
    const profile = activeProfile();
    const stored = sessionStorage.getItem(previewKey + "." + profile);
    if (!stored) return sharedSeat(profile);
    const selected = switchSeat.safeParse({ seat: stored });
    return selected.success && canSelectSeat(selected.data.seat, profile)
      ? selected.data.seat
      : null;
  } catch {
    return null;
  }
}
const openedProfile = activeProfile();
let seat = initialSeat();
export const profileChanged = () => activeProfile() !== openedProfile;
export const needsSelection = () => seat === null || profileChanged();
export function localReview(route: string, input?: unknown): Promise<Snapshot> {
  const acting = route === "/seat" ? switchSeat.parse(input).seat : seat;
  if (!acting || profileChanged() || !canSelectSeat(acting)) throw Error("FORBIDDEN");
  if (route === "/run" && !input) throw Error("INVALID");
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(previewB?"vinakin.marketing.preview.funnel":"vinakin.marketing.preview.v10", 1);
    open.onupgradeneeded = () => open.result.createObjectStore(store);
    open.onerror = () => reject(Error("STORAGE"));
    open.onblocked = () => reject(Error("STORAGE"));
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(store, "readwrite");
      const rows = tx.objectStore(store);
      const read = rows.get("room");
      let result: Snapshot;
      let failure: unknown;
      tx.oncomplete = () => {
        db.close();
        if (route === "/seat") {
          seat = acting;
          try {
            sessionStorage.setItem(previewKey + "." + activeProfile(), acting);
          } catch {
            /* Only keep the selection in this window. */
          }
        }
        resolve(result);
      };
      tx.onabort = () => {
        db.close();
        reject(failure ?? Error("STORAGE"));
      };
      read.onsuccess = () => {
        try {
          if (profileChanged()) throw Error("FORBIDDEN");
          const wall = Date.now();
          const room: Room = read.result ?? { state: initial(wall) };
          const migrated = previewB && !room.studioOptOutRead &&
            readStudioOptOut(room, localStorage.getItem("vk.b.studio.3012.v1"));
          const changed = transition(
            room,
            acting,
            wall,
            route === "/run" ? input : undefined,
          );
          if (migrated || changed || !read.result) rows.put(room, "room");
          result = view(room.state, acting, nowFor(room.state, wall));
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
    };
  });
}

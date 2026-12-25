import { BookSchema, PunchSchema, type Book, type Command, type Punch } from "./types";
import { transition, type Context } from "./logic/commands";
import { sample } from "./logic/sample";
import { vietnam } from "./logic/calendar";
const encoder = new TextEncoder();
const storageKey = "vk.hr.preview.1";
export function read() {
  const raw = localStorage.getItem(storageKey);
  return raw ? BookSchema.parse(JSON.parse(raw)) : sample(vietnam(new Date().toISOString()).slice(0, 10));
}
const exclusive = <T>(fn: () => Promise<T>) =>
  navigator.locks ? navigator.locks.request(storageKey, fn) : fn();
export const actionNames = {
  binDraft: "Chuyển nháp vào thùng rác",
  restoreDraft: "Khôi phục đơn nháp",
  reminder: "Cài nhắc việc cá nhân",
  cover: "Ủy quyền có thời hạn",
  upload: "Nhập dữ liệu Excel",
  undoUpload: "Hoàn tác Excel",
  segment: "Phân bổ giờ",
  project: "Điểm công trình",
  job: "Phân công",
  team: "Tổ đội",
  employees: "Ghi hồ sơ",
  shift: "Khai báo ca",
  assign: "Phân ca",
  punch: "Chấm công",
  review: "Đối chiếu mốc",
  draft: "Lưu đơn nháp",
  request: "Gửi đơn",
  comment: "Trao đổi",
  approve: "Duyệt đơn",
  return: "Yêu cầu bổ sung",
  reject: "Từ chối",
  withdraw: "Rút đơn",
  settle: "Quyết toán",
  send: "Gửi xác nhận",
  confirm: "Xác nhận công",
  lock: "Chốt công",
  export: "Xuất bảng công",
  device: "Thiết bị",
  policy: "Đổi thiết lập",
  schedule: "Lịch báo cáo",
};
async function append(db: Book, c: Command, ctx: Context) {
  const next = transition(db, c, ctx);
  if (next === db) return db;
  const payload = encoder.encode(JSON.stringify([db.log.at(-1)?.payload_hash, ctx, c]));
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", payload)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const key =
    "id" in c
      ? c.id
      : "month" in c
        ? c.month
        : c.action === "punch"
          ? c.punch.id
          : c.action === "request" || c.action === "draft"
            ? c.form.id
            : c.action === "shift"
              ? c.shift.id
              : c.action === "schedule"
                ? c.schedule.id
                : c.action === "device"
                  ? c.employee
                  : ctx.op;
  next.log.push({
    actor_id: ctx.actor,
    action: c.action,
    entity_type: "month" in c ? "period" : c.action,
    entity_id: key,
    created_at: ctx.at,
    payload_hash: hash,
    op: ctx.op,
  });
  return next;
}
type Envelope = {
  key: CryptoKey;
  cipher: ArrayBuffer;
  iv: Uint8Array<ArrayBuffer>;
};
async function queue() {
  const handle = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(storageKey, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("pending");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  async function transact(mode: "readwrite" | "readonly", entry?: Envelope) {
    return new Promise<Envelope | undefined>((resolve, reject) => {
      const tx = handle.transaction("pending", mode),
        items = tx.objectStore("pending");
      const r = items.get("queue");
      if (mode === "readwrite") {
        if (entry) items.put(entry, "queue");
        else items.delete("queue");
      }
      tx.oncomplete = () => resolve(r.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  try {
    const old = await transact("readonly");
    const items: Punch[] = old
      ? PunchSchema.array().parse(
          JSON.parse(
            new TextDecoder().decode(
              await crypto.subtle.decrypt({ name: "AES-GCM", iv: old.iv }, old.key, old.cipher),
            ),
          ),
        )
      : [];
    async function save(next: Punch[]) {
      if (!next.length) {
        await transact("readwrite");
        return;
      }
      const key =
        old?.key ??
        (await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      await transact("readwrite", {
        iv,
        key,
        cipher: await crypto.subtle.encrypt(
          { name: "AES-GCM", iv },
          key,
          encoder.encode(JSON.stringify(next)),
        ),
      });
    }
    return { items, save, close: () => handle.close() };
  } catch (err) {
    handle.close();
    throw err;
  }
}
export type Snapshot = { db: Book; pending: Punch[]; conflict: boolean };
export async function persist(ctx?: Context, c?: Command, forceOffline = false): Promise<Snapshot> {
  return exclusive(async (): Promise<Snapshot> => {
    const q = await queue();
    try {
      let db = read(),
        pending = q.items,
        conflict = false;
      const offline = forceOffline || navigator.onLine === false;
      if (c && ctx) {
        if (c.action === "punch" && (offline || pending.some((p) => p.employee === ctx.actor))) {
          const v = { ...c.punch, offline: true };
          const temp = { ...db, punches: [...db.punches, ...pending] };
          transition(temp, { action: "punch", punch: v }, ctx);
          if (!pending.some((p) => p.id === v.id)) pending = [...pending, v];
          await q.save(pending);
        } else {
          if (pending.length && ["send", "lock", "confirm", "upload", "undoUpload"].includes(c.action))
            throw Error("Còn mốc chưa đồng bộ. Kiểm tra kết nối trước khi xác nhận.");
          db = await append(db, c, ctx);
          if (c.action === "upload" && JSON.stringify(db).length * 2 > 5 * 1024 * 1024)
            throw Error(
              "Lô nhập vượt dung lượng bản thử. Hãy chia nhỏ hoặc giảm số dòng. Dữ liệu cũ được giữ nguyên.",
            );
          localStorage.setItem(storageKey, JSON.stringify(db));
        }
      }
      if (!offline && pending.length) {
        const left: Punch[] = [];
        for (const v of pending) {
          try {
            db = await append(
              db,
              { action: "punch", punch: v },
              {
                actor: v.employee,
                op: v.id,
                at: new Date().toISOString(),
                rev: db.rev,
              },
            );
          } catch {
            left.push(v);
            conflict = true;
          }
        }
        localStorage.setItem(storageKey, JSON.stringify(db));
        await q.save(left);
        pending = left;
      }
      return { db, pending, conflict };
    } finally {
      q.close();
    }
  });
}

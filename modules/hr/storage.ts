import { setSampleFormat } from "./system-options";
import { PunchSchema, type Book, type Command, type Punch } from "./types";
import { migrateBook } from "./logic/ledger";
import { transition, type Context } from "./logic/commands";
import { sample } from "./logic/sample";
import { vietnam } from "./logic/calendar";
const encoder = new TextEncoder();
const storageKey = "vk.hr.preview.1";
export function read() {
  const raw = localStorage.getItem(storageKey);
  const today = vietnam(new Date().toISOString()).slice(0, 10);
  return raw ? migrateBook(JSON.parse(raw), today) : sample(today);
}
const exclusive = <T>(fn: () => Promise<T>) =>
  navigator.locks ? navigator.locks.request(storageKey, fn) : fn();
export const actionNames = {
  inquiry: "Ghi nhận thắc mắc và phát sinh kỳ công",
  proofNote: "Bổ sung giải trình mốc",
  reviewMany: "Xét nhiều mốc chấm công",
  newRound: "Lập đợt đăng ký ca",
  changeRound: "Xử lý đợt đăng ký ca",
  chooseRound: "Chọn ca trong đợt",
  roster: "Tạo bảng phân ca",
  stopRoster: "Dừng bảng phân ca",
  calendar: "Thao tác lịch ca",
  reviseShift: "Thêm phiên bản ca",
  staffLink: "Xác minh mã nhân viên",
  handoff: "Xuất cho Kế toán",
  revokeHandoff: "Thu hồi lô công",
  receipt: "Kế toán đối chiếu tệp",
  accessProfile: "Tạo vai trò giới hạn",
  userAccess: "Phân quyền truy cập",
  viewProof: "Đối soát phiếu chấm công",
  archive: "Chuyển vào thùng rác",
  recover: "Khôi phục dữ liệu",
  systemOptions: "Cập nhật hệ thống",
  exportAudit: "Xuất nhật ký",
  payColumns: "Ghép cột bàn giao",
  backup: "Bản sao dữ liệu mẫu",
  changeDevice: "Yêu cầu đổi máy",
  templates: "Sửa biểu mẫu",
  siteLink: "Xác minh mã CRM của công trình",
  exportAvailability: "Xuất lịch vắng và tổng nhân công sang CRM",
  exportReport: "Xuất báo cáo",
  exportRequests: "Xuất danh sách đơn",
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
  leaveCredit: "Ghi sổ phép",
  closeLeave: "Chốt năm phép",
  openingOT: "Ghi giờ làm thêm đầu kỳ",
  newPlan: "Mở kế hoạch nghỉ",
  pickPlan: "Chọn ngày nghỉ dự kiến",
  managePlan: "Xử lý kế hoạch nghỉ",
  request: "Gửi đơn",
  requestRecall: "Yêu cầu thu hồi đơn",
  acceptRecall: "Xác nhận thu hồi đơn",
  denyRecall: "Giữ hiệu lực đơn",
  objectProxy: "Phản đối đơn lập hộ",
  assignReviewer: "Điều phối người duyệt",
  comment: "Trao đổi",
  approve: "Duyệt đơn",
  approveMany: "Duyệt nhóm đơn hợp lệ",
  peerDecision: "Phản hồi lời mời đổi ca",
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
  regulation: "Lưu phiên bản quy định",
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
    c.action === "exportReport"
      ? c.label
      : c.action === "staffLink"
        ? c.entries.length === 1
          ? c.entries[0].employee
          : c.entries.length + " mã"
        : "id" in c
          ? c.id
          : "month" in c
            ? c.month
            : c.action === "punch"
              ? c.punch.id
              : c.action === "request" || c.action === "draft"
                ? c.form.id
                : c.action === "shift" || c.action === "reviseShift"
                  ? c.shift.id
                  : c.action === "schedule"
                    ? c.schedule.id
                    : c.action === "device" || c.action === "changeDevice"
                      ? c.employee
                      : c.action === "userAccess"
                        ? c.account.employee
                        : c.action === "accessProfile"
                          ? c.profile.id
                          : ctx.op;
  const state = (book: Book) => {
    const form = book.forms.find((f) => f.id === key);
    const period = book.periods[key];
    const decision = book.reviews.find((r) => r.id === key);
    return JSON.stringify({
      revision: book.rev,
      reviewCount: c.action === "reviewMany" ? book.reviews.length : undefined,
      reviewIds: c.action === "reviewMany" || c.action === "approveMany" ? c.ids : undefined,
      notes: c.action === "proofNote" ? book.proofNotes?.length : undefined,
      calendar:
        c.action === "calendar" || c.action === "stopRoster" ? book.scheduleEvents?.at(-1) : undefined,
      roster: c.action === "roster" ? book.rosters?.length : undefined,
      links: c.action === "staffLink" ? book.staffLinks?.length : undefined,
      lot: "month" in c ? book.handoffs?.findLast((x) => x.month === c.month)?.id : undefined,
      handoffState:
        "month" in c
          ? book.handoffs?.findLast((x) => x.month === c.month)?.revoked
            ? "Đã thu hồi"
            : book.handoffs?.findLast((x) => x.month === c.month)?.receipt
              ? "Đã đối chiếu"
              : undefined
          : undefined,
      device:
        c.action === "changeDevice" || c.action === "device"
          ? book.deviceHistory?.findLast((e) => e.employee === key)?.action
          : undefined,
      backup: c.action === "backup" ? c.op : undefined,
      user: c.action === "userAccess" ? book.access?.users.find((u) => u.employee === key) : undefined,
      purpose: c.action === "viewProof" ? c.note.trim().slice(0, 90) : undefined,
      state: form?.status ?? period?.status,
      step: form?.step,
      recall: form?.recall?.state,
      reviewer: form?.flow?.[form.step]?.person,
      filedBy: form?.filedBy,
      confirmed: period?.confirmed.length,
      accepted: decision?.accept,
      policy: (book.policyHistory?.length ?? 0) + (book.regulations?.history.length ?? 0),
      punches: book.punches.length,
      ledger: book.ledger?.length,
    });
  };
  next.log.push({
    before: state(db),
    after: state(next),
    actor_id: ctx.actor,
    action: c.action,
    entity_type: "month" in c ? "period" : c.action,
    entity_id: c.action === "exportRequests" ? c.ids.length + " dòng" : key,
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
      setSampleFormat(db.system);
      return { db, pending, conflict };
    } finally {
      q.close();
    }
  });
}

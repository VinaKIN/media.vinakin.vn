import {
  project,
  reduce,
  type State,
  type Snapshot,
  type Action,
} from "./logic/model";
import { seed } from "./logic/seed";

// Chỉ dùng cho bản Workflow tĩnh. Tệp và dữ liệu cùng một giao dịch IndexedDB.
function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("vk.workflow.goals.preview", 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore("store");
    };
    open.onsuccess = () => resolve(open.result);
    open.onblocked = open.onerror = () =>
      reject(
        Error("Không mở được dữ liệu mẫu. Kiểm tra quyền lưu của trình duyệt."),
      );
  });
}
type Update = { version: number; action: Action; files?: Map<string, File> };
const attachments = (s: State) => s.goals.flatMap((g) => g.files);
export async function browserGoals(
  user: string,
  update?: Update,
): Promise<Snapshot> {
  const db = await database();
  try {
    return await new Promise<Snapshot>((resolve, reject) => {
      const tx = db.transaction("store", "readwrite"),
        storage = tx.objectStore("store");
      let result: Snapshot;
      const read = storage.get("sample");
      read.onsuccess = () => {
        try {
          const current: State = read.result ?? seed();
          if (!read.result) storage.add(current, "sample");
          let next = current;
          if (update) {
            if (current.version !== update.version)
              throw Error(
                "Dữ liệu đã thay đổi ở thẻ khác. Tải lại trang trước khi lưu.",
              );
            next = reduce(current, update.action, user);
            const before = new Map(attachments(current).map((f) => [f.id, f])),
              after = new Map(attachments(next).map((f) => [f.id, f]));
            for (const [id, f] of after) {
              if (before.has(id)) continue;
              const file = update.files?.get(id);
              if (!file || file.size !== f.size || file.name !== f.name)
                throw Error("Tệp đính kèm không hợp lệ.");
              storage.add(file, "file:" + id);
            }
            for (const id of before.keys())
              if (!after.has(id)) storage.delete("file:" + id);
            storage.put(next, "sample");
          }
          result = project(next, user);
        } catch (e) {
          tx.abort();
          reject(e);
        }
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () =>
        reject(
          Error(
            "Không lưu được trên trình duyệt này. Kiểm tra dung lượng trống và quyền lưu.",
          ),
        );
    });
  } finally {
    db.close();
  }
}
export async function downloadGoalFile(id: string) {
  const db = await database();
  try {
    const file = await new Promise<File>((ok, bad) => {
      const read = db
        .transaction("store")
        .objectStore("store")
        .get("file:" + id);
      read.onsuccess = () =>
        read.result instanceof File
          ? ok(read.result)
          : bad(Error("Không tìm thấy tệp mẫu."));
      read.onerror = () =>
        bad(Error("Không thể đọc tệp trên trình duyệt này."));
    });
    const url = URL.createObjectURL(file),
      a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } finally {
    db.close();
  }
}
export async function nextGoals(
  user?: string,
  update?: Update,
): Promise<Snapshot> {
  const body = new FormData();
  if (update && user) {
    body.set("viewer", user);
    body.set("action", JSON.stringify(update.action));
    body.set("version", String(update.version));
    update.files?.forEach((file, id) => body.set(id, file));
  }
  const response = await fetch(
    "/goals/data",
    update
      ? { method: "POST", headers: { "x-goals": "1" }, body }
      : { cache: "no-store" },
  );
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Không tải được mục tiêu.");
  return data;
}

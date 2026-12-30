import {
  type Book,
  type Flow,
  type Attachment,
  commit,
  seed,
  must,
} from "./logic/board";
export type Write = (flow: Flow, state: Book) => void;
function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("vinakin.workflow.process.preview.v1", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("board");
      req.result.createObjectStore("files");
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}
export function uid() {
  return crypto.randomUUID();
}
export function stash(items: File[], cache: Map<string, File>): Attachment[] {
  return items.map((file) => {
    must(
      file.size > 0 && file.size <= 10 * 1024 * 1024,
      "Mỗi tệp cần có nội dung và không vượt 10 MB",
    );
    const id = uid();
    cache.set(id, file);
    return { id, name: file.name };
  });
}
export async function downloadFile(a: Attachment, cache: Map<string, File>) {
  const db = await database();
  try {
    const file =
      cache.get(a.id) ||
      (await new Promise<File>((resolve, reject) => {
        const r = db.transaction("files").objectStore("files").get(a.id);
        r.onerror = () => reject(r.error);
        r.onsuccess = () => resolve(r.result);
      }));
    must(file, "Không tìm thấy tệp trong trình duyệt này");
    download(a.name, file);
  } finally {
    db.close();
  }
}
export function download(name: string, file: Blob) {
  const el = document.createElement("a"),
    url = URL.createObjectURL(file);
  el.href = url;
  el.download = name;
  el.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export async function readWrite(change?: {
  id: string;
  rev: number;
  token: string;
  by: number;
  what: string;
  apply: Write;
  uploads: Map<string, File>;
}) {
  const db = await database();
  try {
    return await new Promise<Book>((resolve, reject) => {
      const tx = db.transaction(["board", "files"], "readwrite"),
        store = tx.objectStore("board");
      const read = store.get("current");
      let next: Book;
      read.onsuccess = () => {
        try {
          const old: Book = read.result ?? seed(Date.now());
          next = change
            ? commit(
                old,
                change.rev,
                change.token,
                change.by,
                Date.now(),
                change.what,
                change.apply,
                change.id,
              )
            : old;
          if (!read.result || old !== next) {
            store.put(next, "current");
            if (change?.uploads.size) {
              const used = new Set(
                next.flows
                  .flatMap((f) => [
                    ...f.templates,
                    ...f.tasks.flatMap((t) => Object.values(t.files).flat()),
                  ])
                  .map((a) => a.id),
              );
              change.uploads.forEach((file, id) => {
                if (used.has(id)) tx.objectStore("files").put(file, id);
              });
            }
          }
        } catch (e) {
          tx.abort();
          reject(e);
        }
      };
      tx.oncomplete = () => resolve(next);
      tx.onabort = () =>
        reject(tx.error || new Error("Không thể lưu thay đổi"));
    });
  } finally {
    db.close();
  }
}

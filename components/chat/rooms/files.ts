import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import {
  isDocument,
  maxFile,
  sounds,
  type FileRef,
} from "../../../lib/group/chat-parts";

// Where the bytes of photos, recordings and documents are kept. The message
// itself only names them.
export type Shelf = {
  // What to tell people about where their files are.
  note: string;
  put: (id: string, blob: Blob) => Promise<void>;
  get: (id: string) => Promise<Blob | undefined>;
};
const dbName = "vk.chat.files.v1",
  table = "files";
function openDb() {
  return new Promise<IDBDatabase>((done, fail) => {
    const r = indexedDB.open(dbName, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(table);
    r.onsuccess = () => done(r.result);
    r.onerror = () => fail(r.error);
    r.onblocked = () => fail(Error("blocked"));
  });
}
async function inDb<T>(
  mode: IDBTransactionMode,
  work: (s: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await openDb();
  try {
    return await new Promise<T>((done, fail) => {
      const t = db.transaction(table, mode),
        r = work(t.objectStore(table));
      // Written for sure only when the whole step is through.
      t.oncomplete = () => done(r.result);
      t.onerror = t.onabort = () => fail(t.error);
    });
  } finally {
    db.close();
  }
}
export const hereShelf: Shelf = {
  note: "Bản dùng thử: ảnh và tệp chỉ lưu trên trình duyệt này.",
  // Kept as plain bytes: some phone browsers lose Blobs in this store.
  put: async (id, blob) => {
    const bytes = await blob.arrayBuffer();
    await inDb("readwrite", (s) => s.put(bytes, id));
  },
  get: async (id) => {
    const bytes = await inDb<ArrayBuffer | undefined>("readonly", (s) =>
      s.get(id),
    );
    return bytes && new Blob([bytes]);
  },
};
// Files of messages that were taken back. The trial server cleans up its own.
export function dropHere(ids: string[]) {
  if (!ids.length || typeof indexedDB === "undefined" || onTrial()) return;
  inDb("readwrite", (s) => {
    for (const id of ids.slice(1)) s.delete(id);
    return s.delete(ids[0]);
  }).catch(() => {});
}

// Set by the script the trial server adds to its pages.
const onTrial = () => typeof window !== "undefined" && "vkTrial" in window;
const answer = async (r: Response) => {
  if (r.status === 404) return undefined;
  if (!r.ok) throw Error();
  return r.blob();
};
const trialShelf: Shelf = {
  note: "Bản dùng thử: ảnh và tệp lưu trên máy chủ thử của công ty.",
  put: async (id, body) => {
    const r = await fetch("/__sync/file/" + id, {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body,
    });
    if (!r.ok) throw Error();
  },
  get: async (id) => answer(await fetch("/__sync/file/" + id)),
};
// Someone let in by a code: the server checks each file against their room.
export const guestShelf = (token: string): Shelf => ({
  note: "Bản dùng thử: ảnh và tệp lưu trên máy chủ thử của VinaKIN.",
  put: async (id, body) => {
    const r = await fetch("/__sync/guest/file", {
      method: "POST",
      headers: {
        "content-type": "application/octet-stream",
        "x-vk-room": token,
        "x-vk-file": id,
      },
      body,
    });
    if (!r.ok) throw Error();
  },
  get: async (id) =>
    answer(
      await fetch("/__sync/guest/file", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, file: id }),
      }),
    ),
});
// The server cannot know which one it is, so the page starts with the same
// answer as the server and changes right after.
export const useStaffShelf = () =>
  useSyncExternalStore(
    () => () => {},
    () => (onTrial() ? trialShelf : hereShelf),
    () => hereShelf,
  );
export const ShelfContext = createContext<Shelf>(hereShelf);
export const useShelf = () => useContext(ShelfContext);

const mimeOf = (f: FileRef) =>
  f.kind === "photo"
    ? "image/jpeg"
    : f.kind === "voice"
      ? f.type
      : "application/octet-stream";
// An address for bytes in memory, given back when the picture leaves the page.
// The type comes from our own list, never from what the store answers.
export function useFile(f: FileRef, given?: Blob) {
  const shelf = useShelf(),
    [url, set] = useState<string | null>(""),
    type = mimeOf(f);
  useEffect(() => {
    let on = true,
      made = "";
    const load = given ? Promise.resolve(given) : shelf.get(f.id);
    load
      .then((blob) => {
        if (!on) return;
        if (!blob) return set(null);
        made = URL.createObjectURL(new Blob([blob], { type }));
        set(made);
      })
      .catch(() => on && set(null));
    return () => {
      on = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [shelf, f.id, type, given]);
  return url;
}

// ---- Before sending ----
export type Pending = { file: FileRef; blob: Blob };
const longest = 1600,
  // A phone photo is far below this; more would freeze the page.
  maxSource = 40 * 1024 * 1024;
// Smaller, turned the right way, and without the place and device details
// that phones write into photos.
async function photo(source: File, id: string): Promise<Pending> {
  const image = await createImageBitmap(source, {
    imageOrientation: "from-image",
  });
  const by = Math.min(1, longest / Math.max(image.width, image.height)),
    w = Math.max(1, Math.round(image.width * by)),
    h = Math.max(1, Math.round(image.height * by)),
    canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, w, h);
  pen.drawImage(image, 0, 0, w, h);
  image.close();
  const blob = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, "image/jpeg", 0.82),
  );
  if (!blob) throw Error();
  return { blob, file: { kind: "photo", id, size: blob.size, w, h } };
}
export const soundOf = (type: string) => {
  const plain = type.split(";")[0].toLowerCase();
  return plain === "audio/x-m4a" || plain === "audio/m4a"
    ? "audio/mp4"
    : plain === "audio/x-wav"
      ? "audio/wav"
      : sounds.find((s) => s === plain);
};
// Returns what can be sent, or a sentence saying why not.
export async function prepare(source: File): Promise<Pending | string> {
  const id = crypto.randomUUID(),
    label = "“" + source.name.slice(0, 60) + "”";
  if (!source.size) return label + " không có nội dung.";
  if (source.type.startsWith("image/") && source.type !== "image/svg+xml") {
    if (source.size > maxSource) return label + " quá lớn.";
    try {
      return await photo(source, id);
    } catch {
      return "Không mở được ảnh " + label + ". Thử ảnh JPG hoặc PNG.";
    }
  }
  if (source.size > maxFile)
    return label + " lớn hơn " + maxFile / 1024 / 1024 + " MB.";
  const sound = soundOf(source.type);
  if (sound)
    return {
      blob: source,
      file: { kind: "voice", id, size: source.size, type: sound },
    };
  const name = shorten(source.name.trim());
  if (!isDocument(name))
    return (
      "Chưa gửi được " +
      label +
      ". Nhận ảnh, ghi âm, PDF, Word, Excel, bản vẽ DWG/DXF, ZIP."
    );
  return { blob: source, file: { kind: "file", id, size: source.size, name } };
}
// Keeps the ending: it says what kind of file this is.
const shorten = (name: string) => {
  if (name.length <= 120) return name;
  const dot = name.lastIndexOf(".");
  return name.slice(0, 120 - (name.length - dot)) + name.slice(dot);
};

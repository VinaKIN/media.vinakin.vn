// Ảnh cá nhân trên bản thử. Không đẩy lên máy chủ hoặc nhúng vào hồ sơ gốc.
export const photoKey = (parts: string[]) =>
  JSON.stringify(["vk.local.photos.v1", ...parts]);
export function acceptImage(file: { size: number; type: string }) {
  return (
    ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
    file.size > 0 &&
    file.size <= 10 * 1024 * 1024
  );
}
export type LocalPhoto = {
  id: string;
  blob: Blob;
  caption: string;
  fit: "cover" | "contain";
  x: number;
  y: number;
};
export type Album = { rev: number; photos: LocalPhoto[]; cover: string };
export const emptyAlbum = (): Album => ({ rev: 0, photos: [], cover: "" });
async function openDB() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("vk.local.project-images.v1", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("albums");
    request.onsuccess = () => resolve(request.result);
    request.onblocked = request.onerror = () =>
      reject(Error("Không mở được kho ảnh trên máy."));
  });
}
export async function readAlbum(key: string) {
  const db = await openDB();
  try {
    return await new Promise<Album>((ok, fail) => {
      const req = db.transaction("albums").objectStore("albums").get(key);
      req.onsuccess = () => ok(req.result ?? emptyAlbum());
      req.onerror = () => fail(Error("Không đọc được ảnh."));
    });
  } finally {
    db.close();
  }
}
export async function saveAlbum(key: string, next: Album) {
  const db = await openDB();
  try {
    return await new Promise<Album>((ok, fail) => {
      const tx = db.transaction("albums", "readwrite"),
        table = tx.objectStore("albums"),
        check = table.get(key);
      const value = { ...next, rev: next.rev + 1 };
      let conflict = false;
      check.onsuccess = () => {
        if ((check.result?.rev ?? 0) !== next.rev) {
          conflict = true;
          tx.abort();
          return;
        }
        table.put(value, key);
      };
      tx.oncomplete = () => {
        window.dispatchEvent(new CustomEvent("vk-album", { detail: key }));
        ok(value);
      };
      tx.onabort = () =>
        fail(
          Error(
            conflict
              ? "Ảnh đã thay đổi ở thẻ khác. Đóng và mở lại để xem bản mới."
              : "Không lưu được. Kiểm tra dung lượng trình duyệt.",
          ),
        );
    });
  } finally {
    db.close();
  }
}
export async function preparePhoto(file: File): Promise<LocalPhoto> {
  if (!acceptImage(file))
    throw Error("Chọn ảnh JPG, PNG hoặc WebP tối đa 10 MB mỗi ảnh.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("Ảnh lỗi hoặc không đọc được.");
  });
  try {
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw Error("Trình duyệt chưa hỗ trợ xử lý ảnh.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((ok, fail) =>
      canvas.toBlob(
        (b) => (b ? ok(b) : fail(Error("Không thể chuẩn bị ảnh."))),
        "image/webp",
        0.93,
      ),
    );
    return {
      id: crypto.randomUUID(),
      blob,
      caption: file.name.replace(/\.[^.]+$/, "").slice(0, 110),
      fit: "cover",
      x: 50,
      y: 50,
    };
  } finally {
    bitmap.close();
  }
}

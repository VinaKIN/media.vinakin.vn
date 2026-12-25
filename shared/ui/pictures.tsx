import { useEffect, useState, type ReactNode } from "react";

// Product pictures live in a store of their own in this browser, away from the
// records. Without that store the drawing already on screen is shown instead.
const base = "vk.crm.anh",
  shelf = "pictures",
  longest = 480,
  heaviest = 60 * 1024;
export const pictureError =
  "Trình duyệt này không giữ được ảnh. Hình minh họa vẫn dùng như cũ.";
function open() {
  return new Promise<IDBDatabase>((done, fail) => {
    try {
      const asked = indexedDB.open(base, 1);
      asked.onupgradeneeded = () => asked.result.createObjectStore(shelf);
      asked.onsuccess = () => done(asked.result);
      asked.onerror = () => fail(asked.error);
      asked.onblocked = () => fail(Error("blocked"));
    } catch (e) {
      fail(e as Error);
    }
  });
}
async function inStore<T>(
  mode: IDBTransactionMode,
  work: (s: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await open();
  try {
    return await new Promise<T>((done, fail) => {
      const t = db.transaction(shelf, mode),
        asked = work(t.objectStore(shelf));
      t.oncomplete = () => done(asked.result);
      t.onerror = t.onabort = () => fail(t.error);
    });
  } finally {
    db.close();
  }
}
export const keepPicture = (key: string, picture: Blob) =>
  inStore("readwrite", (s) => s.put(picture, key));
export const dropPicture = (key: string) =>
  inStore("readwrite", (s) => s.delete(key));
const findPicture = (key: string) =>
  inStore<Blob | undefined>("readonly", (s) => s.get(key));

export const fitSize = (w: number, h: number, most = longest) => {
  const scale = Math.min(1, most / Math.max(w, h, 1));
  return [
    Math.max(1, Math.round(w * scale)),
    Math.max(1, Math.round(h * scale)),
  ] as const;
};
// Drawn again on a canvas, so nothing the camera wrote in the file is kept.
export async function shrink(file: Blob) {
  if (!/^image\/(png|jpeg|webp|gif|bmp|avif)$/.test(file.type))
    throw Error("Chọn tệp ảnh PNG, JPG hoặc WebP.");
  if (file.size > 20 * 1024 * 1024) throw Error("Ảnh lớn hơn 20 MB.");
  const image = await createImageBitmap(file).catch(() => {
    throw Error("Không đọc được ảnh này.");
  });
  try {
    for (let most = longest; most >= 120; most = Math.round(most * 0.75)) {
      const canvas = document.createElement("canvas"),
        [w, h] = fitSize(image.width, image.height, most);
      canvas.width = w;
      canvas.height = h;
      const pen = canvas.getContext("2d");
      if (!pen) throw Error(pictureError);
      pen.fillStyle = "#fff";
      pen.fillRect(0, 0, w, h);
      pen.drawImage(image, 0, 0, w, h);
      for (const quality of [0.86, 0.72, 0.58, 0.44]) {
        const out = await new Promise<Blob | null>((done) =>
          canvas.toBlob(done, "image/jpeg", quality),
        );
        if (out && out.size <= heaviest) return out;
      }
    }
  } finally {
    image.close();
  }
  throw Error("Không thu nhỏ được ảnh xuống 60 KB.");
}
export function Picture({
  id,
  blob,
  label,
  children,
}: {
  // Key in the store, or a picture not kept yet.
  id?: string;
  blob?: Blob;
  label: string;
  // Drawn while there is no picture, or none can be read.
  children: ReactNode;
}) {
  const [found, show] = useState<{ of: string | Blob; url: string }>();
  const wanted = blob ?? id;
  useEffect(() => {
    if (!wanted) return;
    let live = true,
      url = "";
    const put = (b: Blob | undefined) => {
      if (!live || !b) return;
      url = URL.createObjectURL(b);
      show({ of: wanted, url });
    };
    if (typeof wanted === "string") findPicture(wanted).then(put, () => {});
    else put(wanted);
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [wanted]);
  return wanted && found?.of === wanted ? (
    // A local blob address: there is nothing for an image service to do.
    // eslint-disable-next-line @next/next/no-img-element
    <img className="ui-picture" src={found.url} alt={label} />
  ) : (
    children
  );
}

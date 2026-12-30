"use client";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
// Chỉ dùng ảnh thử đã dựng lại bằng canvas. Tách hẳn kho tài liệu.
export function photoStore<T>(
  write: boolean,
  run: (store: IDBObjectStore) => () => T,
) {
  return new Promise<T>((resolve, reject) => {
    const request = indexedDB.open("vk.people.preview.portrait.1", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("photos");
    request.onerror = () => reject();
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("photos", write ? "readwrite" : "readonly");
      tx.onabort = () => {
        db.close();
        reject();
      };
      try {
        const done = run(tx.objectStore("photos"));
        tx.oncomplete = () => {
          db.close();
          resolve(done());
        };
      } catch {
        tx.abort();
      }
    };
  });
}
export function PersonImage({
  token,
  children,
}: {
  token?: string;
  children?: ReactNode;
}) {
  const [image, set] = useState<{ key: string; url: string }>();
  useEffect(() => {
    if (!token) return;
    let alive = true,
      url = "";
    void photoStore<Blob>(false, (s) => {
      const f = s.get(token);
      return () => f.result;
    })
      .then((blob) => {
        if (!alive || !(blob instanceof Blob) || blob.type !== "image/jpeg")
          return;
        url = URL.createObjectURL(blob);
        set({ key: token, url });
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [token]);
  if (!token || !image || image.key !== token) return <>{children}</>;
  return (
    <span
      aria-hidden="true"
      data-portrait=""
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        borderRadius: "inherit",
        background: "center / cover no-repeat url(" + image.url + ")",
      }}
    />
  );
}
const activeKey = "vk.people.preview.pinned.1",
  prefix = "vk.people.preview.visible.1.";
function listen(on: () => void) {
  window.addEventListener("storage", on);
  window.addEventListener("portrait-updated", on);
  return () => {
    window.removeEventListener("storage", on);
    window.removeEventListener("portrait-updated", on);
  };
}
function get(key: string) {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
export function pinPerson(id: string) {
  localStorage.setItem(activeKey + ".photo", "");
  localStorage.setItem(activeKey, id);
  window.dispatchEvent(new Event("portrait-updated"));
}
export function usePinned() {
  const value = useSyncExternalStore(
    listen,
    () => get(activeKey),
    () => "",
  );
  return /^[A-Z0-9][A-Z0-9_-]{1,23}$/.test(value) ? value : "";
}
export function refreshPerson(
  id: string,
  token: string,
  active: boolean,
  listed: boolean,
) {
  let changed = false;
  const put = (key: string, value: string) => {
    if (get(key) === value) return;
    localStorage.setItem(key, value);
    changed = true;
  };
  put(prefix + id, active && listed ? token : "");
  if (get(activeKey) === id) {
    if (!active) pinPerson("");
    else put(activeKey + ".photo", token ? id + "/" + token : "");
  }
  if (changed) window.dispatchEvent(new Event("portrait-updated"));
}
export function SharedPortrait({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  const token = useSyncExternalStore(
    listen,
    () => get(prefix + id),
    () => "",
  );
  return <PersonImage token={token}>{children}</PersonImage>;
}
export function SuiteProfileLink({ portable }: { portable: boolean }) {
  const id = usePinned();
  const token = useSyncExternalStore(
    listen,
    () => {
      const key = get(activeKey + ".photo");
      return id && key.startsWith(id + "/") ? key.slice(id.length + 1) : "";
    },
    () => "",
  );
  if (!id) return null;
  return (
    <a
      style={{
        display: "flex",
        alignItems: "center",
        gap: 9,
        padding: "6px 12px",
        fontWeight: 600,
        textDecoration: "none",
        color: "inherit",
      }}
      href={
        (portable ? "people.html" : "/people") +
        "?tab=personal&role=" +
        encodeURIComponent(id)
      }
      aria-label={"Hồ sơ cá nhân · " + id}
    >
      <span
        style={{
          display: "grid",
          placeItems: "center",
          borderRadius: 30,
          background: "#193b62",
          color: "white",
          width: 34,
          height: 34,
        }}
      >
        <PersonImage token={token}>{id.slice(-2)}</PersonImage>
      </span>
      Hồ sơ cá nhân · {id}
    </a>
  );
}

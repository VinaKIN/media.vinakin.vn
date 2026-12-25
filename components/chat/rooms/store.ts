import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { demoNow } from "../../../lib/group/demo";
import {
  deviceKey,
  prefsKey,
  readDevice,
  readPrefs,
  type Device,
  type Prefs,
} from "../../../lib/group/chat-prefs";
import {
  applyRoom,
  fileIds,
  readRooms,
  roomsKey,
  type RoomCommand,
  type Rooms,
} from "../../../lib/group/chat-rooms";

import { dropHere } from "./files";

const names = ["storage", "pageshow", "vk-rooms"];
function subscribe(f: () => void) {
  names.forEach((n) => window.addEventListener(n, f));
  return () => names.forEach((n) => window.removeEventListener(n, f));
}
function get(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return undefined;
  }
}
const useStored = (key: string) =>
  useSyncExternalStore(
    subscribe,
    () => get(key),
    () => null,
  );
const changed = () => window.dispatchEvent(new Event("vk-rooms"));

// Saves on top of the newest copy. Another device may write in between, so the
// change is worked out again on what it left, a few times at most.
export function saveRooms(change: (now: Rooms) => Rooms): string {
  for (let turn = 0; turn < 6; turn++) {
    const raw = get(roomsKey),
      state = readRooms(raw);
    if (!state) return "Không đọc được dữ liệu nhóm. Đã khóa ghi để bảo vệ.";
    let next: Rooms;
    try {
      next = change(state);
    } catch (e) {
      return e instanceof Error && e.name !== "ZodError"
        ? e.message
        : "Kiểm tra lại nội dung vừa nhập.";
    }
    if (next === state) return "";
    try {
      localStorage.setItem(roomsKey, JSON.stringify(next));
      changed();
      const kept = new Set(fileIds(next));
      dropHere(fileIds(state).filter((id) => !kept.has(id)));
      return "";
    } catch {
      if (get(roomsKey) === raw)
        return "Chưa lưu được. Kiểm tra bộ nhớ hoặc kết nối rồi thử lại.";
    }
  }
  return "Nhiều người đang gửi cùng lúc. Bạn thử lại nhé.";
}
export function useRooms(me: string) {
  const raw = useStored(roomsKey),
    state = useMemo(() => readRooms(raw), [raw]);
  const [error, warn] = useState("");
  const run = useCallback(
    (c: RoomCommand) => {
      const problem = saveRooms((s) =>
        applyRoom(s, me, c, new Date().toISOString()),
      );
      warn(problem);
      return !problem;
    },
    [me],
  );
  return { state, error, warn, run };
}
export function usePrefs(me: string) {
  const key = prefsKey(me),
    raw = useStored(key),
    prefs = useMemo(() => readPrefs(raw), [raw]);
  const save = useCallback(
    (change: (now: Prefs) => Prefs) => {
      const now = readPrefs(get(key));
      if (!now) return false;
      try {
        localStorage.setItem(key, JSON.stringify(change(now)));
        changed();
        return true;
      } catch {
        return false;
      }
    },
    [key],
  );
  return { prefs, save };
}
export function saveDevice(change: (now: Device) => Device) {
  try {
    localStorage.setItem(
      deviceKey,
      JSON.stringify(change(readDevice(get(deviceKey)))),
    );
    changed();
  } catch {}
}
export function useDevice() {
  const raw = useStored(deviceKey);
  return useMemo(() => readDevice(raw), [raw]);
}

// The clock on the wall. Groups run on real time; only the project steps keep
// the fixed day of the sample data.
const tick = 20000;
function everyTick(f: () => void) {
  const timer = setInterval(f, tick);
  return () => clearInterval(timer);
}
export function useNow() {
  const n = useSyncExternalStore(
    everyTick,
    () => Math.floor(Date.now() / tick),
    () => Math.floor(Date.parse(demoNow) / tick),
  );
  return new Date(n * tick).toISOString();
}
export const uid = () => crypto.randomUUID();
export function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_");
}

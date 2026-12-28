"use client";
import { useMemo, useSyncExternalStore } from "react";
import { useGroup } from "../../components/crm/useGroup";
import {
  applyRoom,
  type RoomCommand,
  type Rooms,
} from "../../lib/group/chat-rooms";
import { complete } from "../../lib/group/chat-view";
import { timeline } from "../../lib/group/model";
import {
  useRooms,
  usePrefs,
  saveRooms,
} from "../../components/chat/rooms/store";
import { demoNow, roleKey } from "../../lib/group/demo";
import { meOf } from "../../lib/group/chat-people";
import { customerKey, decodeDirectory } from "../../lib/crm/customer-demo";
import { live, salesKey, roles } from "../../lib/crm/sales-model";
import { seedAll } from "../../lib/crm/sales-seed-web";
import {
  mergeDirectory,
  loadChanges,
  scope,
  execute,
  writeChanges,
} from "../../lib/crm/sales-store";
import { day, report, waiting, recordAt } from "./logic/overview";
import {
  assignmentVersion,
  received,
  receiveLead,
  pendingLead,
} from "./logic/receipts";
import { inbox } from "./logic/inbox";
const events = [
  "vk-group",
  "storage",
  "vk-sales",
  "vk-customers",
  "pageshow",
  "popstate",
  "hashchange",
  "vk-home",
];
function subscribe(fn: () => void) {
  events.forEach((e) => window.addEventListener(e, fn));
  return () => events.forEach((e) => window.removeEventListener(e, fn));
}
export const useReady = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
export function get(key: string, session = false) {
  try {
    return (session ? sessionStorage : localStorage).getItem(key);
  } catch {
    return undefined;
  }
}
export function put(key: string, value: string, session = false) {
  try {
    (session ? sessionStorage : localStorage).setItem(key, value);
    window.dispatchEvent(new Event("vk-home"));
    return true;
  } catch {
    return false;
  }
}
export const useValue = (key: string, session = false) =>
  useSyncExternalStore(
    subscribe,
    () => get(key, session),
    () => null,
  );
let base: ReturnType<typeof seedAll> | undefined;
export function useHub(portable: boolean) {
  const group = useGroup(false, false);
  const role = group.current?.position;
  const selected = useValue(roleKey, true);
  const raw = useValue(salesKey),
    dir = useValue(customerKey);
  const me = meOf(role ?? "dealer");
  const chat = useRooms(me.id),
    settings = usePrefs(me.id);
  const data = useMemo(() => {
    if (
      !role ||
      role === "dealer" ||
      selected === undefined ||
      !roles.safeParse(selected ?? "director").success
    )
      return null;
    try {
      if (dir === undefined) return null;
      const delta = loadChanges(raw),
        directory = decodeDirectory(dir);
      if (!delta || !directory) return null;
      base ??= seedAll(demoNow);
      const original = mergeDirectory(base, directory, day);
      const db = scope(live({ ...original, ...delta.rows }), role);
      return { db, x: report(db), original, delta };
    } catch {
      return null;
    }
  }, [raw, dir, role, selected]);
  const url = useSyncExternalStore(
    subscribe,
    () => location.href,
    () => "",
  );
  const v = group.current;
  if (!data || !v || !role || !chat.state || !settings.prefs) return null;
  const { db, x } = data;
  const rooms = complete(chat.state, v);
  const threads = inbox(rooms, v, me.id, db, settings.prefs);
  function guard(s: Rooms, op: RoomCommand) {
    if (
      !v ||
      get(roleKey, true) !== selected ||
      get(salesKey) !== raw ||
      get(customerKey) !== dir
    )
      throw Error("Phạm vi đã thay đổi. Mở lại hội thoại.");
    const now = complete(s, v);
    if ("room" in op) {
      const current = now.rooms.find((x) => x.id === op.room);
      const active = threads.find((x) => x.room.id === op.room);
      if (
        !current ||
        !active ||
        JSON.stringify(current) !== JSON.stringify(active.room)
      )
        throw Error("Hội thoại vừa thay đổi. Kiểm tra lại trước khi tiếp tục.");
    }
    return applyRoom(now, me.id, op, new Date().toISOString());
  }
  function run(op: RoomCommand) {
    const error = saveRooms((s) => guard(s, op));
    chat.warn(error);
    return !error;
  }
  async function post(op: Extract<RoomCommand, { op: "say" }>) {
    const current = threads.find((t) => t.room.id === op.room);
    if (!current || !v || !chat.state) return false;
    const p = current.room.kind === "project" ? current.project : undefined;
    if (!p) return run(op);
    try {
      guard(chat.state, op);
    } catch {
      chat.warn("Kiểm tra lại nội dung và quyền gửi trong phòng.");
      return false;
    }
    const body =
      op.part?.kind === "files"
        ? "Tệp đính kèm · " + op.part.files.length + " " + op.text
        : op.poll
          ? "Bình chọn · " + op.poll.question
          : op.text;
    const sent = await group.send(
      {
        op: "append",
        project: p.id,
        revision: timeline(v, p).revision,
        action: {
          op: "message",
          text: body.slice(0, 1200),
          internal: op.internal,
        },
      },
      op.id,
    );
    if (!sent) return false;
    if (!run(op))
      chat.warn(
        "Lịch sử công trình đã ghi. Kiểm tra lại tệp và nội dung trong Chat trước khi gửi tiếp.",
      );
    return true;
  }
  const subject = url ? recordAt(db, url) : undefined;
  const pending = waiting(v).filter((item) =>
    threads.some((t) => t.room.id === item.project.id),
  );
  const asks = threads.flatMap((t) =>
    t.messages.flatMap((m) =>
      m.part?.kind === "ask" && m.part.state === "wait" && m.part.to === me.id
        ? [{ room: t.room, id: m.id, text: m.part.text }]
        : [],
    ),
  );
  const docs = [
    ...x.quotes,
    ...Object.values(db).filter((r) => r.kind === "order"),
  ].filter(
    (r) =>
      r.status === "Chờ duyệt" &&
      r.approval?.[r.approved?.length ?? 0] === role &&
      r.creator !== role &&
      r.sender !== role &&
      !r.approved?.includes(role),
  );
  const totalPending = pending.length + asks.length + docs.length;
  async function decide(id: string, accept: boolean, reason: string) {
    const commit = () => {
      if (
        !role ||
        !data ||
        !docs.some((r) => r.id === id) ||
        get(roleKey, true) !== selected ||
        get(customerKey) !== dir ||
        get(salesKey) !== raw
      )
        throw Error("Hồ sơ vừa thay đổi. Vui lòng mở lại.");
      const next = execute(
        data.original,
        data.delta,
        role,
        { id, action: accept ? "approve" : "reject", reason },
        demoNow,
      );
      writeChanges(localStorage, raw, next);
      window.dispatchEvent(new Event("vk-sales"));
    };
    if (navigator.locks) await navigator.locks.request(salesKey, commit);
    else commit();
  }
  const handovers = x.leads.filter(pendingLead).map((row) => {
    const version = assignmentVersion(row, data.delta);
    return {
      row,
      version,
      accepted: received(db, row, version),
      mine: role === "sale" && row.rep === me.name,
    };
  });
  async function acknowledge(id: string, version: string) {
    const commit = () => {
      if (
        !data ||
        !role ||
        get(roleKey, true) !== selected ||
        get(customerKey) !== dir ||
        get(salesKey) !== raw
      )
        throw Error("Thông tin vừa thay đổi. Mở lại bàn giao.");
      const next = receiveLead(
        data.original,
        data.delta,
        role,
        id,
        version,
        demoNow,
      );
      if (next !== data.delta) {
        writeChanges(localStorage, raw, next);
        window.dispatchEvent(new Event("vk-sales"));
      }
    };
    if (navigator.locks) await navigator.locks.request(salesKey, commit);
    else commit();
  }
  const unread = threads.reduce((n, t) => n + t.unread, 0);
  const todos = threads.flatMap((t) =>
    t.room.todos.map((task) => ({ room: t.room, task })),
  );
  const baseLink = portable ? "chat.html" : "/crm/chat";
  const chatLink = (id?: string) =>
    baseLink + (id ? "?view=" + encodeURIComponent(id) : "");
  function syncPerson() {
    return (
      put("vk.chat.position", role ?? "dealer", true) &&
      put("vk.chat.person", me.id, true)
    );
  }
  return {
    group,
    chat: { ...chat, run, post },
    save: settings.save,
    prefs: settings.prefs,
    me,
    role,
    v,
    db,
    x,
    subject,
    threads,
    unread,
    pending,
    handovers,
    acknowledge,
    todos,
    portable,
    chatLink,
    syncPerson,
    docs,
    asks,
    totalPending,
    decide,
    revision: data.delta.revision,
  };
}
export type Hub = NonNullable<ReturnType<typeof useHub>>;

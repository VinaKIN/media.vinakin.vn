import { z } from "zod";

// What each person arranges for themselves. Nobody else sees it.
export const prefsKey = (person: string) => "vk.chat.prefs.v1." + person;
export const labels = [
  { id: "khach", name: "Khách hàng", color: "#d6336c" },
  { id: "cong-trinh", name: "Công trình", color: "#1c6fd6" },
  { id: "noi-bo", name: "Nội bộ", color: "#0a7d6e" },
  { id: "uu-tien", name: "Ưu tiên", color: "#c2500a" },
  { id: "tra-loi-sau", name: "Trả lời sau", color: "#6b4fd8" },
] as const;
const room = z.string().max(64);
const prefs = z.strictObject({
  pins: z.array(room),
  labels: z.record(room, z.enum(labels.map((l) => l.id))),
  // "luon" keeps a room quiet until it is switched back on.
  mute: z.record(room, z.union([z.literal("luon"), z.iso.datetime()])),
  unread: z.array(room),
  archived: z.array(room),
  replies: z.array(z.string().trim().min(1).max(300)).max(20),
});
export type Prefs = z.infer<typeof prefs>;
export const emptyPrefs = (): Prefs => ({
  pins: [],
  labels: {},
  mute: {},
  unread: [],
  archived: [],
  replies: [
    "Dạ em nhận thông tin rồi ạ.",
    "Em kiểm tra và báo lại trong hôm nay ạ.",
    "Anh/chị gửi giúp em kích thước ô cửa nhé.",
  ],
});
export function readPrefs(raw: string | null | undefined): Prefs | null {
  if (raw === null) return emptyPrefs();
  try {
    return raw ? (prefs.safeParse(JSON.parse(raw)).data ?? null) : null;
  } catch {
    return null;
  }
}
export const flipIn = (list: string[], id: string) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
export const quiet = (p: Prefs, room: string, now: string) =>
  !!p.mute[room] && (p.mute[room] === "luon" || p.mute[room] > now);

// Per device, never shared: unsent text and how the frame looks here.
export const deviceKey = "vk.chat.device.v1";
const device = z.object({
  drafts: z.record(z.string(), z.string().max(2000)).catch({}),
  roomy: z.boolean().catch(false),
  panel: z.boolean().catch(true),
  // Phone numbers typed on this device to call from Chat, by person.
  phones: z.record(z.string(), z.string().max(20)).catch({}),
});
export type Device = z.infer<typeof device>;
export function readDevice(raw: string | null | undefined): Device {
  try {
    return device.parse(JSON.parse(raw || "{}"));
  } catch {
    return { drafts: {}, roomy: false, panel: true, phones: {} };
  }
}
// A Vietnamese number as it is dialled, or "" when it is not one.
export function phoneOf(typed: string) {
  const n = typed.replace(/[\s.()-]/g, "").replace(/^(\+84|0084)/, "0");
  return /^0\d{9,10}$/.test(n) ? n : "";
}
export const showPhone = (n: string) =>
  n.replace(/^(\d{4})(\d{3})(\d+)$/, "$1 $2 $3");
export const dialUrl = (n: string) => "tel:" + n;
export const zaloUrl = (n: string) => "https://zalo.me/" + n;

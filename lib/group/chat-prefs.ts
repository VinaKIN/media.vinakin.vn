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
export const sizes = [
  { id: "nho", name: "Nhỏ" },
  { id: "vua", name: "Vừa" },
  { id: "lon", name: "Lớn" },
  { id: "rat-lon", name: "Rất lớn" },
] as const;
export const walls = [
  { id: "tron", name: "Trơn" },
  { id: "cham", name: "Chấm" },
  { id: "o-cua", name: "Ô cửa" },
  { id: "soc", name: "Sọc nhôm" },
  { id: "am", name: "Nắng ấm" },
] as const;
// Buttons in one row of the function grid.
export const row = 4;
const device = z.object({
  drafts: z.record(z.string(), z.string().max(2000)).catch({}),
  roomy: z.boolean().catch(false),
  panel: z.boolean().catch(true),
  // Phone numbers typed on this device to call from Chat, by person.
  phones: z.record(z.string(), z.string().max(20)).catch({}),
  // How often each button of the function grid was used, and the pinned ones.
  used: z.record(z.string(), z.number().int().nonnegative()).catch({}),
  pinned: z.array(z.string()).max(row).catch([]),
  size: z.enum(sizes.map((s) => s.id)).catch("vua"),
  wall: z.enum(walls.map((w) => w.id)).catch("tron"),
  hints: z.boolean().catch(true),
  // The list of today's work in the inbox is folded.
  folded: z.boolean().catch(false),
  sound: z.boolean().catch(false),
  buzz: z.boolean().catch(false),
  hush: z
    .object({ on: z.boolean(), from: z.iso.time(), to: z.iso.time() })
    .catch({ on: false, from: "21:00", to: "07:00" }),
});
export type Device = z.infer<typeof device>;
export function readDevice(raw: string | null | undefined): Device {
  try {
    return device.parse(JSON.parse(raw || "{}"));
  } catch {
    return device.parse({});
  }
}
// Pinned buttons first, then the most used ones up to one row; the rest stays
// where people learned to find it.
export function arrange<T extends { id: string }>(
  all: T[],
  d: Pick<Device, "used" | "pinned">,
) {
  const pins = d.pinned.flatMap((id) => all.find((a) => a.id === id) ?? []),
    often = all
      .filter((a) => !pins.includes(a) && d.used[a.id])
      .sort((a, b) => d.used[b.id] - d.used[a.id])
      .slice(0, Math.max(0, row - pins.length)),
    top = [...pins, ...often];
  return [...top, ...all.filter((a) => !top.includes(a))];
}
// Quiet hours on the clock in Vietnam; they may run past midnight.
export function hushed(h: Device["hush"], now: string) {
  if (!h.on || h.from === h.to) return false;
  const at = new Date(Date.parse(now) + 7 * 3600000)
    .toISOString()
    .slice(11, 16);
  return h.from < h.to ? at >= h.from && at < h.to : at >= h.from || at < h.to;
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

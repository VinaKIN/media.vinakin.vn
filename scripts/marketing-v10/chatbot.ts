import { z } from "zod";
import type { Seat } from "./operations";

// Only the preview's chatbot fields cross this boundary. In particular never
// spread the legacy object (it also contains unrelated connection settings).
export const archiveKey = "vk_sim_v2";
const line = z
  .string()
  .nullish()
  .transform((value) => value ?? "");
const revision = z.object({
  text: z.string(),
  ver: z.number().int(),
  at: line,
  status: line,
});
const template = z.object({
  key: z.string(),
  title: z.string(),
  text: z.string(),
  status: z.string(),
  ver: z.number().int(),
  hist: z.array(revision).default([]),
});
const lead = z.object({
  channel: z.string(),
  name: line,
  at: line,
  need: line,
  region: line,
  sale: line,
  status: line,
  sandbox: z.literal(true),
  sample: z.boolean().optional(),
});
const thread = z.object({
  id: z.string(),
  channel: z.string(),
  name: line,
  at: line,
  handler: line,
  human: z.boolean().default(false),
  sandbox: z.literal(true),
  sample: z.boolean().optional(),
  msgs: z.array(z.object({ r: z.string(), t: z.string(), at: line })),
});
const snapshot = z.object({
  v: z.literal(2),
  templates: z.record(z.string(), template),
  order: z.array(z.string()),
  convs: z.record(z.string(), thread),
  leads: z.array(lead),
  unanswered: z.array(z.object({ q: z.string(), at: line, ch: line })),
  sales: z
    .object({ rows: z.array(z.object({ nm: line, kv: line })) })
    .nullish(),
  channels: z.record(z.string(), z.object({ bot: z.boolean() })).optional(),
});
export function archive(input: unknown) {
  const parsed = snapshot.safeParse(input);
  if (!parsed.success) return null;
  const data = parsed.data;
  const ids = new Set([...data.order, ...Object.keys(data.convs)]);
  const threads = Array.from(ids).flatMap((id) =>
    Object.hasOwn(data.convs, id) ? [data.convs[id]] : [],
  );
  return {
    threads,
    templates: Object.values(data.templates),
    leads: data.leads,
    unanswered: data.unanswered,
    sales: data.sales?.rows ?? [],
    channels: data.channels ?? {},
  };
}
export type Archive = NonNullable<ReturnType<typeof archive>>;
export type ArchiveResult =
  | { state: "ready"; data: Archive }
  | { state: "empty" | "denied" | "locked" | "invalid" | "unavailable" };

// A legacy sign-in flag is a preview affordance only, never server identity.
// No storage initialization, writes, migration or resets on read failure.
export function readArchive(
  seat: Seat,
  local: Pick<Storage, "getItem">,
  session: Pick<Storage, "getItem">,
): ArchiveResult {
  if (seat !== "Giám đốc" && seat !== "Marketing") return { state: "denied" };
  let raw: string | null;
  try {
    raw = local.getItem(archiveKey);
    if (raw === null) return { state: "empty" };
  } catch {
    return { state: "unavailable" };
  }
  let data;
  try {
    data = archive(JSON.parse(raw));
  } catch {
    return { state: "invalid" };
  }
  if (!data) return { state: "invalid" };
  try {
    if (
      session.getItem("vk_static_login") !== "1" &&
      local.getItem("vk_static_login") !== "1"
    )
      return { state: "locked" };
    return { state: "ready", data };
  } catch {
    return { state: "unavailable" };
  }
}

export const botTabs = [
  "Tổng quan",
  "Zalo",
  "Messenger",
  "TikTok",
  "Web",
  "Kịch bản",
  "Đào tạo",
  "Khách",
  "Bình luận",
  "Cài đặt kênh",
] as const;
export type BotTab = (typeof botTabs)[number];
// Offline rehearsal only. No worker, credential, or outbound action.
export function intent(q: string) {
  if (/giá|bao nhiêu|chiết khấu|khuyến mãi|ưu đãi|rẻ|đắt/i.test(q))
    return "hoi_gia";
  if (/bảo hành/i.test(q)) return "bao_hanh";
  if (/showroom|địa chỉ|ở đâu|đến xem|ghé xem/i.test(q)) return "showroom";
  if (/tư vấn viên|gặp người|nhân viên|gọi lại|nói chuyện với người/i.test(q))
    return "human";
  return "none";
}
export function checkTemplate(text: string) {
  if (!text.trim()) return "Thiếu nội dung";
  if (/\[(CHỜ|CẦN)[^\]]*\]/i.test(text)) return "Cần xác nhận nội dung";
  if (/\d{3}[\s.]?\d{3}[\s.]?\d{3,4}|giá\s*\d/i.test(text))
    return "Cần kiểm tra giá hoặc số điện thoại";
  return "";
}
export function channelName(channel: string) {
  switch (channel.toLowerCase()) {
    case "zalo":
    case "zalo oa":
      return "Zalo";
    case "facebook":
    case "messenger":
      return "Messenger";
    case "sandbox":
    case "website":
    case "web":
      return "Web";
    case "tiktok":
      return "TikTok";
    case "instagram":
      return "Instagram";
    default:
      return channel;
  }
}

import { z } from "zod";
import { contentItem } from "./editorial";
import { previewB } from "./flag";
export const channels = ["Email", "Zalo ZNS", "SMS Brandname"] as const;
const value = z.string().trim().max(150),
  text = value.min(1),
  copy = z.string().trim().min(1).max(5000);
const money = z.int().min(0).max(1e12);
const number = z.int().min(0).max(10080);
export const rule = z.strictObject({
  brand: value,
  region: value,
  min: z.int().min(0).max(100),
  join: z.enum(["AND", "OR"]),
});
export const spend = z.strictObject({
  title: text,
  source: text,
  from: z.int().min(1).max(28),
  to: z.int().min(1).max(28),
  amount: money.min(1),
});
export const surfaces = [
  "Email",
  "Landing page",
  "Form",
  "Banner",
  "CTA",
] as const;
export const sources = [
  "Website",
  "Facebook",
  "Zalo OA",
  "Email",
  "Sự kiện",
  "Google Ads",
  "Meta",
  "TikTok",
] as const;
export const task = z.discriminatedUnion("kind", [
 z.strictObject({kind:z.literal("bundle"),campaign:text,title:text,article:text,day:z.int().min(1).max(31)}),
 z.strictObject({kind:z.literal("approveSet"),campaign:text,ids:z.array(text).min(1).max(7),minutes:z.int().min(1).max(10080)}),
 z.strictObject({kind:z.literal("manualPost"),campaign:text,id:text,channel:z.enum(["Nhóm Zalo","Zalo của Sale"])}),
  z.strictObject({
    kind: z.literal("campaign"),
    name: text,
    brand: text,
    budget: money,
  }),
  z.strictObject({
    kind: z.literal("cost"),
    campaign: text,
    rows: z.array(spend).min(1).max(1000),
  }),
  z.strictObject({
    kind: z.literal("ads"),
    campaign: text,
    source: z.enum(["Meta", "Google Ads"]),
  }),
  z.strictObject({
    kind: z.literal("import-content"),
    campaign: text,
    items: z.array(contentItem).min(1).max(100),
  }),
  z.strictObject({
    kind: z.literal("post"),
    id: text.optional(),
    campaign: text,
    title: text,
    body: copy,
    format: z.enum(["Bài viết", "Hình ảnh", "Video"]),
    channel: text,
    topic: value.optional(),
    keyword: value.optional(),
    mediaId: value.optional(),
  }),
  z.strictObject({
    kind: z.literal("publish"),
    id: text,
    action: z.enum(["Trình duyệt", "Duyệt", "Trả lại", "Lên lịch", "Đăng thử"]),
    minutes: z.int().min(0).max(43200),
    at: z.int().positive().optional(),
    reason: value,
  }),
  z.strictObject({
    kind: z.literal("art"),
    surface: z.enum(surfaces),
    campaign: text,
    source: z.string().max(12582912),
  }),
  z.strictObject({
    kind: z.literal("link"),
    campaign: text,
    url: z.string().max(2048),
    source: text,
  }),
  z.strictObject({
    kind: z.literal("capture"),
    campaign: text,
    name: text,
    email: value,
    phone: value,
    region: value,
    ward: value,
    brand: text,
    interest: text,
    medium: text,
    opt: z.boolean(),
    share: z.boolean().optional(),
    project: value,
    addressKind: z.enum(["Công trình", "Điểm kinh doanh"]).optional(),
    extra: z
      .array(z.strictObject({ label: text, value: text }))
      .max(8)
      .optional(),
    asset: value.optional(),
    thread: value.optional(),
    url: z.string().max(2048).optional(),
  }),
  z.strictObject({
    kind: z.literal("group"),
    name: text,
    rule,
    manual: z.boolean(),
    ids: z.array(text).max(12000),
  }),
  z.strictObject({
    kind: z.literal("consent"),
    id: text,
    channel: z.enum(channels),
    grant: z.boolean(),
    proof: text,
  }),
  z.strictObject({
    kind: z.literal("signal"),
    id: text,
    event: z.enum([
      "Mở thư",
      "Nhấp liên kết",
      "Hủy nhận",
      "Dừng chăm sóc",
      "Chăm sóc lại",
    ]),
    reason: value.optional(),
  }),
  z.strictObject({
    kind: z.literal("workflow"),
    state: z.enum(["Đang chạy", "Tạm dừng", "Đã dừng"]),
    audience: value.optional(),
    trigger: z.enum(["Mở hoặc nhấp", "Nhấp liên kết"]).optional(),
    wait: number,
    timeout: number.min(1),
  }),
  z.strictObject({
    kind: z.literal("batch"),
    campaign: text,
    channel: z.enum(channels),
    group: value,
    title: text,
    body: copy,
    wait: number,
    asset: value.optional(),
    alternate: text.optional(),
    repeat: z
      .strictObject({
        times: z.int().min(2).max(12),
        minutes: z.int().min(30).max(43200),
      })
      .optional(),
  }),
  z.strictObject({
    kind: z.literal("response"),
    id: text,
    lead: text,
    action: z.enum(["open", "click"]),
  }),
  z.strictObject({
    kind: z.literal("schedule"),
    id: text,
    action: z.enum(["pause", "resume", "stop"]),
  }),
  z.strictObject({ kind: z.literal("cancel"), id: text }),
  z.strictObject({
    kind: z.literal("shift"),
    id: text,
    action: z.enum(["Nhận trực", "Chuyển ca", "Nhận ca", "Hủy chuyển"]),
    note: value,
  }),
  z.strictObject({
    kind: z.literal("message"),
    id: text,
    body: copy,
    internal: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal("inbound"),
    source: z.enum(["Facebook", "Zalo OA", "Chatbot"]),
    name: text,
    body: copy,
  }),
  z.strictObject({
    kind: z.literal("config"),
    name: z.enum([
      "Tài liệu",
      "Trả lời",
      "Người gửi",
      "Trường bổ sung",
      "Tên miền",
      "Kết nối",
      "Nguồn",
    ]),
    title: text,
    body: copy,
  }),
  z.strictObject({ kind: z.literal("read"), page: text }),
  z.strictObject({
    kind: z.literal("points"),
    submit: number.max(100),
    open: number.max(100),
    click: number.max(100),
  }),
]).refine(c=>previewB||!["bundle","approveSet","manualPost"].includes(c.kind),"Chỉ có trên bản thử B");
export type Task = z.infer<typeof task>;

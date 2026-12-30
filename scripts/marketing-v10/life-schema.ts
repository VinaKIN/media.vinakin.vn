import { z } from "zod";
export const segments = [
  "Đại lý",
  "Chủ đầu tư",
  "Kiến trúc sư",
  "Nhà thầu nhôm kính",
  "Chủ nhà",
] as const;
export const sources = [
  "Sale tự tìm",
  "Khách giới thiệu",
  "Khảo sát công trình",
  "Showroom",
  "Hotline",
  "Hội chợ",
  "Sự kiện",
  "Đại lý",
  "QR",
  "Website",
  "Facebook",
  "Google Ads",
  "TikTok",
  "Zalo OA",
  "Email",
  "Excel / CSV",
] as const;
export const touch = ["Email", "Zalo OA", "SMS Brandname"] as const;
export const programs = [
  "Khách mới",
  "Bổ sung thông tin",
  "Trước hẹn showroom",
  "Sale trả về",
  "Khách nguội",
  "Sau khi mua",
  "Bảo hành",
  "Mua lại",
  "Giới thiệu",
  "Nhu cầu mới",
] as const;
export const phases = [
  "Nhận biết",
  "Quan tâm",
  "Thu thập",
  "Nuôi dưỡng",
  "Chuyển đổi",
  "Mua hàng",
  "Duy trì",
  "Tái mua và giới thiệu",
];
export const events = [
  "Nhờ chăm sóc",
  "Sale tiếp quản",
  "Khách phản hồi",
  "Rút đồng ý",
  "Đã báo giá",
  "Đã mua",
  "Đã giao hàng",
  "Đã hỏi thăm",
  "Hoàn tất nhắc bảo hành",
  "Đã nhắc mua lại",
  "Tái mua",
  "Giới thiệu khách",
] as const;
const field = z.string().trim().max(240),
  required = field.min(1);
export const capture = z.strictObject({
  op: z.literal("capture"),
  device: z.enum(["desktop", "mobile"]),
  name: required,
  phone: field,
  email: field,
  source: z.enum(sources),
  brand: required,
  interest: field,
  segment: z.enum(segments),
  note: field,
  expected: field,
  request: z.boolean(),
  ads: z.boolean(),
  proof: field,
  channels: z.array(z.enum(touch)).max(3),
  place: z.strictObject({
    kind: z.enum(["Công trình", "Điểm kinh doanh"]),
    region: field,
    ward: field,
    project: field,
  }),
});
export const actions = [
  z.strictObject({
    op: z.literal("audience"),
    ids: z.array(required).min(1).max(5000),
    channel: z.enum(touch),
    kind: z.enum(programs),
    delay: z.int().min(1).max(43200),
  }),
  capture,
  z.strictObject({ op: z.literal("resolveArea"), id: required }),
  z.strictObject({
    op: z.literal("reconcile"),
    id: required,
    match: required,
    note: required,
  }),
  z.strictObject({
    op: z.literal("life"),
    id: required,
    event: z.enum(events),
    cycle: z.int().min(1).max(3650).optional(),
    warranty: z.int().positive().max(253402275599000).optional(),
  }),
  z.strictObject({
    op: z.literal("nurture"),
    id: required,
    kind: z.enum(programs),
    channel: z.enum(touch),
    delay: z.int().min(1).max(43200),
  }),
] as const;
export type Capture = z.infer<typeof capture>;
export type Action = z.infer<(typeof actions)[number]>;

import { z } from "zod";
import { documentSchema } from "./templates";
import { queueSchema } from "./queue";
import { nodeSchema, sampleGraph } from "./flow";
export const rights = {
  "content.review": "Sơ duyệt nội dung",
  "contact.phone": "Xem điện thoại",
  export: "Xuất dữ liệu",
  send: "Gửi hàng loạt (chưa bật)",
  desk: "Bàn làm việc",
  write: "Sản xuất nội dung",
  approve: "Duyệt và cho đăng",
  plan: "Phân lịch",
  design: "Kho mẫu và trình dựng",
  email: "Lập lịch email",
  flow: "Quy trình",
  inbox: "Phân công hội thoại",
  lead: "Xử lý Lead",
  segments: "Nhóm liên hệ",
  report: "Xem báo cáo",
};
export type Right = keyof typeof rights;
const keys = z.enum([
  "content.review",
  "contact.phone",
  "export",
  "send",
  "desk",
  "write",
  "approve",
  "plan",
  "design",
  "email",
  "flow",
  "inbox",
  "lead",
  "segments",
  "report",
]);
const short = z.string().max(200);
export const profile = z.strictObject({
  name: short.trim().min(1),
  rights: z.array(keys),
  members: z.array(short),
});
export const stages = [
  "Ý tưởng",
  "Viết bài",
  "Thiết kế",
  "Duyệt",
  "Lên lịch",
  "Đã đăng",
];
export const channels = ["Facebook", "Website", "Zalo OA", "YouTube"];
const post = z.strictObject({
  id: short,
  title: short,
  stage: z.int().min(0).max(5),
  author: short,
  brand: short,
  channel: short,
  due: short,
  draft: z.string().max(8000),
  cover: short,
  alt: short,
  hours: z.int().min(1).max(16),
  day: z.int().min(-1).max(6),
  hour: z.int().min(0).max(23),
  approved: short,
  reviewed: short.default(""),
  creator: short.default(""),
  assignee: short.default(""),
  note: short,
});
export type Post = z.infer<typeof post>;
const layout = z
  .array(
    z.strictObject({
      key: short,
      width: z.union([
        z.literal(3),
        z.literal(4),
        z.literal(5),
        z.literal(6),
        z.literal(7),
        z.literal(12),
      ]),
    }),
  )
  .max(25);
export type Layout = z.infer<typeof layout>;
const dict = <T extends z.ZodType>(value: T) =>
  z.record(
    z
      .string()
      .regex(/^[\p{L}\d .:-]+$/u)
      .refine((s) => !(s in Object.prototype)),
    value,
  );
export const studioSchema = z.strictObject({
  rev: z.int().nonnegative(),
  profiles: z.array(profile),
  limit: z.int().min(1).max(15),
  layouts: dict(layout),
  posts: z.array(post).max(500),
  docs: dict(documentSchema),
  graph: z.array(nodeSchema).max(150),
  versions: z.array(z.array(nodeSchema).max(150)),
  groups: dict(z.array(short)),
  unsub: z.array(short),
  lanes: dict(short),
  assignments: dict(short),
  responses: dict(z.array(z.string().max(2000))),
  trial: queueSchema.optional(),
  schedules: z.array(
    z.strictObject({
      id: short,
      title: short,
      day: z.int().min(0).max(6),
      hour: z.int().min(0).max(23),
      count: z.int().positive(),
      speed: z.int().positive(),
      slots: z
        .array(
          z.object({ slot: z.int().nonnegative(), count: z.int().positive() }),
        )
        .optional(),
      audience: z.array(short).optional(),
      lastTrial: z
        .object({ accepted: z.int(), blocked: z.int(), failed: z.int() })
        .optional(),
      brief: z
        .strictObject({
          brand: short,
          goal: short,
          kind: short,
          subject: short,
          alt: short,
          pre: short,
          group: short,
          except: short,
          content: documentSchema.optional(),
        })
        .optional(),
      cap: z.int().default(2),
      start: z.int().default(8),
      end: z.int().default(21),
      status: z.enum(["Chờ kiểm tra", "Đã dừng"]),
    }),
  ),
  audit: z.array(
    z.strictObject({ who: short, what: z.string().max(600), at: z.number() }),
  ),
});
export type StudioData = z.infer<typeof studioSchema>;
export const can = (s: StudioData, user: string, cap: Right) =>
  s.profiles.some((p) => p.members.includes(user) && p.rights.includes(cap));
export function initial(): StudioData {
  const names = [
    "Góc nhà tràn nắng",
    "Bản lề cho cửa lớn",
    "Phụ kiện chống ăn mòn",
    "Lắp cửa cho biệt thự",
    "Cửa lùa ba ray",
    "Tour xưởng sản xuất",
    "Hẹn gặp tại showroom",
    "Nhà vườn ven sông",
    "Màu khung Champagne",
    "Chọn kính cách âm",
    "Công trình ven biển",
    "Mở rộng ban công",
  ];
  return {
    rev: 0,
    profiles: [
      { name: "Điều hành thử", members: ["Giám đốc"], rights: keys.options },
      {
        name: "Sản xuất thử",
        members: ["Marketing"],
        rights: keys.options.filter(
          (x) => !["approve", "contact.phone", "export", "send"].includes(x),
        ),
      },
      {
        name: "Biên tập thư thử",
        members: ["Huy"],
        rights: ["design", "email"],
      },
    ],
    layouts: {},
    limit: 3,
    posts: names.map((title, i) => ({
      id: String(i + 1),
      title,
      brand: ["CMECH", "ROMADIO", "GERTIO", "CIVRO", "WINBOSS"][i % 5],
      channel: channels[i % 4],
      stage: Math.floor(i / 2),
      author: i % 2 ? "Marketing" : "Huy",
      due: "2026-12-" + (20 + i),
      draft: i >= 4 ? "Chia sẻ kinh nghiệm về " + title.toLowerCase() : "",
      cover: i >= 6 ? "Mẫu phối cảnh " + (i + 1) : "",
      alt: i >= 6 ? title : "",
      assignee: "",
      creator: i % 2 ? "Marketing" : "Huy",
      reviewed: i >= 6 && i !== 7 ? "Giám đốc" : "",
      approved: i >= 8 ? "Giám đốc" : "",
      note: "",
      hours: 2 + (i % 3),
      day: i >= 9 ? i - 8 : -1,
      hour: 8 + (i % 3) * 4,
    })),
    docs: {},
    graph: sampleGraph(),
    versions: [],
    groups: { "Đại lý": [], "Kiến trúc sư": [] },
    unsub: [],
    lanes: {},
    assignments: {},
    responses: {},
    schedules: [],
    audit: [],
  };
}
export function transition(
  s: StudioData,
  id: string,
  to: number,
  actor: string,
  approve: boolean,
  reason = "",
) {
  const p = s.posts.find((x) => x.id === id);
  if (!p || to < 0 || to > 4 || p.stage === 5 || Math.abs(to - p.stage) !== 1)
    throw Error("Chỉ chuyển một bước. Đã đăng cần xác nhận từ kênh.");
  if (to >= 1 && (!p.author.trim() || !p.due))
    throw Error("Cần người viết và hạn.");
  if (to >= 2 && !p.draft.trim()) throw Error("Cần bản nháp.");
  if (to >= 3 && (!p.cover.trim() || !p.alt.trim()))
    throw Error("Cần ảnh bìa và mô tả ảnh.");
  if (to === 4 && !p.reviewed)
    throw Error("Cần sơ duyệt nội dung trước khi cho đăng.");
  if (to === 4 && (!approve || actor === p.author || actor === p.creator))
    throw Error("Cần người có quyền duyệt khác người viết.");
  if (
    to >= 1 &&
    to <= 3 &&
    s.posts.filter((x) => x.stage === to).length >= s.limit &&
    !reason.trim()
  )
    throw Error("Cột đầy. Cần lý do vượt giới hạn.");
  if (to < 4) p.reviewed = "";
  p.approved = to === 4 ? actor : "";
  p.stage = to;
  p.day = -1;
  p.note = reason;
}
export function assignTime(
  s: StudioData,
  id: string,
  day: number,
  hour: number,
) {
  const p = s.posts.find((x) => x.id === id);
  if (!p || p.stage !== 4 || !p.approved)
    throw Error("Chỉ xếp lịch bài đã duyệt.");
  if (hour < 0 || hour + p.hours > 24 || day < 0 || day > 6)
    throw Error("Không đủ giờ trong ngày.");
  const others = s.posts.filter((x) => x.id !== id && x.day === day);
  if (
    others.some(
      (x) =>
        x.brand === p.brand &&
        x.channel === p.channel &&
        Math.abs(hour - x.hour) < 2,
    )
  )
    throw Error("Cùng kênh và thương hiệu cần cách nhau hai giờ.");

  p.day = day;
  p.hour = hour;
}
export function suggest(s: StudioData) {
  const copy = structuredClone(s);
  for (const p of copy.posts.filter((x) => x.stage === 4 && x.day === -1)) {
    const sorted = Array.from({ length: 7 }, (_, day) => ({
      day,
      count: copy.posts.filter((x) => x.day === day).length,
      h: copy.posts
        .filter(
          (x) =>
            x.day === day &&
            (x.assignee || x.author) === (p.assignee || p.author),
        )
        .reduce((n, x) => n + x.hours, 0),
    })).sort((a, b) => a.count - b.count || a.h - b.h);
    outer: for (const { day } of sorted)
      for (const hour of [8, 14, 18, 10, 12, 16]) {
        try {
          assignTime(copy, p.id, day, hour);
          break outer;
        } catch {
          continue;
        }
      }
  }
  return copy.posts;
}

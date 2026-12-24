import { meOf } from "./chat-people";
import { z } from "zod";
import {
  can,
  eventLabel,
  timeline,
  titles,
  type Position,
  type Project,
  type View,
  type GroupEvent,
} from "./model";
import { late, pending, scoped, type Work } from "./chat-work";
export type Thread = ReturnType<typeof timeline>;
export const tabs = [
  "Tổng quan",
  "Trợ lý AI",
  "Công việc",
  "Thiết kế",
  "Tài chính",
  "Tài liệu",
  "Thành viên",
  "Lịch sử",
] as const;
export type Tab = (typeof tabs)[number];
export const commands = [
  ["/viec", "Tạo công việc"],
  ["/duyet", "Xem xét mẫu"],
  ["/baogia", "Báo giá"],
  ["/congno", "Công nợ"],
  ["/lich", "Lịch công trình"],
  ["/hop", "Tạo lịch họp"],
  ["/banve", "Bản vẽ"],
  ["/tomtat", "Tóm tắt"],
  ["/ruiro", "Phân tích rủi ro"],
  ["/baocao", "Báo cáo toàn màn hình"],
] as const;
const id = z.uuid();
const ids = z.array(id);
const marker = z.strictObject({
  file: id,
  variant: z.enum(["A", "B"]),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  text: z.string().trim().min(1).max(200),
});
export const notebook = z.strictObject({
  pins: ids,
  stars: ids,
  likes: ids,
  records: ids,
  seen: id.optional(),
  favorite: z.boolean(),
  markers: z.array(marker),
  needs: z.array(
    z.strictObject({
      id,
      text: z.string().trim().min(1).max(180),
      done: z.boolean(),
      source: id.optional(),
    }),
  ),
});
export type Book = z.infer<typeof notebook>;
export type Flag = "pins" | "stars" | "likes" | "records";
export type Marker = z.infer<typeof marker>;
export const keyFor = (p: Project, position: Position) =>
  "vk.chat.hub.v1." + p.id + "." + position;
export function emptyBook(): Book {
  return {
    pins: [],
    stars: [],
    likes: [],
    records: [],
    markers: [],
    needs: [],
    favorite: false,
  };
}
export function readBook(raw: string | null | undefined): Book | null {
  if (raw === null) return emptyBook();
  try {
    return raw ? (notebook.safeParse(JSON.parse(raw)).data ?? null) : null;
  } catch {
    return null;
  }
}
export function flip(book: Book, flag: Flag, event: string): Book {
  const items = book[flag];
  return {
    ...book,
    [flag]: items.includes(event)
      ? items.filter((i) => i !== event)
      : [...items, event],
  };
}
export function changes(t: Thread, book: Book) {
  return t.events.slice(1 + t.events.findIndex((e) => e.id === book.seen));
}
export function health(
  v: View,
  p: Project,
  t: Thread,
  work: Work[],
  book: Book,
) {
  const days = Math.ceil((Date.parse(p.until) - Date.parse(v.now)) / 86400000);
  const open = scoped(v, work).filter((w) => w.project === p.id && !w.done);
  const delayed = open.filter((w) => late(v, w));
  const issues: { label: string; loss: number; tab: Tab }[] = [];
  if (days <= 0 && t.phase < 6)
    issues.push({ label: "Đã hết hạn bảo vệ", loss: 25, tab: "Tổng quan" });
  else if (days > 0 && days < 8 && t.phase < 6)
    issues.push({ label: "Sắp hết hạn bảo vệ", loss: 10, tab: "Tổng quan" });
  if (t.obsolete && t.phase < 6)
    issues.push({ label: "Bản vẽ đã bị thay thế", loss: 25, tab: "Thiết kế" });
  if (t.reason)
    issues.push({ label: "Cần trình lại mẫu", loss: 15, tab: "Thiết kế" });
  if (t.phase === 2 || t.phase === 3)
    issues.push({ label: t.label + " duyệt mẫu", loss: 8, tab: "Thiết kế" });
  if (delayed.length)
    issues.push({
      label: delayed.length + " việc quá hạn",
      loss: Math.min(30, 10 * delayed.length),
      tab: "Công việc",
    });
  const unresolved = book.needs.filter((n) => !n.done);
  if (
    !unresolved.length &&
    (t.phase === 2 || t.phase === 3) &&
    suggestions(t, book).some((x) => /so sánh/i.test(x.text))
  )
    issues.push({
      label: "Yêu cầu so sánh cần xác nhận",
      loss: 10,
      tab: "Trợ lý AI",
    });
  if (unresolved.length)
    issues.push({
      label: unresolved.length + " yêu cầu chưa xong",
      loss: 10,
      tab: "Trợ lý AI",
    });
  return {
    score: Math.max(0, 100 - issues.reduce((sum, i) => sum + i.loss, 0)),
    issues,
    days,
    open,
    delayed,
    unresolved,
  };
}
export function suggestions(t: Thread, book: Book) {
  return t.events.flatMap((e) => {
    if (
      e.action.op !== "message" ||
      e.position !== "dealer" ||
      book.needs.some((x) => x.source === e.id)
    )
      return [];
    return [{ source: e.id, text: e.action.text.slice(0, 180) }];
  });
}
export function checks(v: View, p: Project, t: Thread) {
  const rows = [
    { text: "Có mẫu được trình", ok: !!t.sample },
    { text: "Đúng phiên bản bản vẽ", ok: !!t.file && !t.obsolete },
    { text: "Còn hạn bảo vệ", ok: v.now < p.until },
    { text: "Đúng cấp phê duyệt", ok: pending(v, t) },
  ];
  return { rows, allowed: rows.every((r) => r.ok) };
}
export const money = (value: number) => value.toLocaleString("vi-VN") + " đ";
export function finance(v: View, t: Thread) {
  if (!t.amount || t.phase < 5) return null;
  if (!can(v, "internal")) return { quote: t.amount, payment: null };
  if (t.phase < 6) return { quote: t.amount, payment: null };
  const first = Math.floor(t.amount * 0.4),
    second = Math.floor(t.amount * 0.4);
  const received = t.phase >= 8 ? t.amount : t.phase >= 7 ? first : 0;
  return {
    quote: t.amount,
    payment: {
      received,
      remaining: t.amount - received,
      rows: [
        { title: "Đặt cọc", amount: first, paid: t.phase >= 7 },
        { title: "Sản xuất", amount: second, paid: t.phase >= 8 },
        {
          title: "Nghiệm thu",
          amount: t.amount - first - second,
          paid: t.phase >= 8,
        },
      ],
    },
  };
}
export function summary(
  v: View,
  p: Project,
  t: Thread,
  book: Book,
  work: Work[],
) {
  const results = health(v, p, t, work, book);
  const last = t.events.filter((e) => e.action.op === "message").at(-1);
  return [
    {
      text: [p.brand, t.label, t.sample?.finish, t.sample?.light]
        .filter(Boolean)
        .join(" · "),
      event: t.events.filter((e) => e.action.op !== "message").at(-1),
    },
    ...(last
      ? [
          {
            text: titles[last.position] + " · " + eventLabel(last.action),
            event: last,
          },
        ]
      : []),
    {
      text:
        results.open.length +
        " việc đang mở · " +
        results.delayed.length +
        " quá hạn",
      event: undefined,
    },
  ];
}
export function messageExcerpt(e: GroupEvent) {
  return titles[e.position] + " · " + eventLabel(e.action).slice(0, 180);
}
export const decisions = [
  "Duyệt mẫu",
  "Trả mẫu",
  "Yêu cầu bổ sung",
  "Duyệt có điều kiện",
  "Chuyển xử lý",
  "Hẹn xem lại",
] as const;
export type Decision = (typeof decisions)[number];
export const demoNames: Record<Position, string> = {
  director: meOf("director").name,
  manager: meOf("manager").name,
  sale: meOf("sale").name,
  dealer: meOf("dealer").name,
};
export function versionRows(t: Thread) {
  const other = t.sample?.finish === "Graphite" ? "Champagne" : "Graphite";
  const light = t.sample?.light === "4000K" ? "3000K" : "4000K";
  return [
    { title: "Màu khung", a: t.sample?.finish, b: other },
    { title: "Ánh sáng", a: t.sample?.light, b: light },
    { title: "Bản vẽ", a: "v" + t.file?.version, b: "Cùng bản vẽ" },
  ];
}

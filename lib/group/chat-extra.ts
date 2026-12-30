import { memberOf, type Room, type Side } from "./chat-rooms";
import { localTime, type Work } from "./chat-work";
import { timeline, type Position, type Project, type View } from "./model";

// A sticker is sent as plain text in brackets, so every place that shows
// messages, older copies of the page included, can still read it.
export const stickers = [
  { id: "da-nhan", label: "Đã nhận", tone: "viec" },
  { id: "dong-y", label: "Đồng ý", tone: "viec" },
  { id: "dang-do", label: "Đang đo", tone: "gui" },
  { id: "dang-lam", label: "Đang làm", tone: "gui" },
  { id: "da-giao", label: "Đã giao", tone: "viec" },
  { id: "can-gap", label: "Cần gấp", tone: "do" },
  { id: "cho-chut", label: "Chờ chút", tone: "nguoi" },
  { id: "cam-on", label: "Cảm ơn", tone: "nhanh" },
] as const;
export type StickerId = (typeof stickers)[number]["id"];
// Keep the same readable message format. A message can never supply a URL.
export const gifs = [
  { id: "heart", label: "GIF Trái tim" },
  { id: "star", label: "GIF Ngôi sao" },
  { id: "good", label: "GIF Tuyệt vời" },
  { id: "smile", label: "GIF Vui vẻ" },
] as const;
const pictures = [...stickers, ...gifs];
export const stickerText = (id: (typeof pictures)[number]["id"]) =>
  "[" + pictures.find((s) => s.id === id)!.label + "]";
export const stickerOf = (text: string) =>
  pictures.find((s) => text === "[" + s.label + "]");

// Ready answers to the last message, by the words in it. No AI, nothing is
// sent: a tap only fills the message box. The first rule that fits wins.
const rules: { words: RegExp; out: string[]; in: string[] }[] = [
  {
    words: /cảm ơn|cám ơn/,
    out: ["Dạ không có gì ạ.", "Cần thêm gì anh/chị cứ nhắn em nhé."],
    in: ["Không có gì."],
  },
  {
    words: /báo giá|bao gia|bảng giá|đơn giá|giá bao nhiêu|chiết khấu/,
    out: [
      "Dạ em nhận, em kiểm tra giá rồi báo lại ạ.",
      "Anh/chị cho em xin kích thước và số lượng ạ.",
    ],
    in: ["Đã nhận, tôi kiểm tra giá.", "Cho tôi xin kích thước và số lượng."],
  },
  {
    words: /bảo hành|bị lỗi|bị hỏng|bị kẹt|trầy|rò nước|thấm nước/,
    out: [
      "Em xin lỗi vì bất tiện này. Anh/chị gửi em ảnh chỗ lỗi nhé.",
      "Em báo kỹ thuật và hẹn lịch xem lại ạ.",
    ],
    in: ["Đã nhận, tôi báo kỹ thuật.", "Gửi tôi ảnh chỗ lỗi."],
  },
  {
    words: /kích thước|khảo sát|đo ô|đo lại|đi đo|lịch đo/,
    out: [
      "Em xếp lịch đo rồi báo giờ ạ.",
      "Anh/chị gửi em địa chỉ và giờ tiện đo nhé.",
    ],
    in: ["Tôi xếp lịch đo.", "Tôi gửi lại kích thước."],
  },
  {
    words: /tiến độ|khi nào|bao giờ|giao hàng|lịch giao|sản xuất/,
    out: [
      "Em kiểm tra tiến độ rồi báo lại ạ.",
      "Em xác nhận lịch giao với kho rồi báo mình ạ.",
    ],
    in: ["Tôi kiểm tra tiến độ.", "Tôi hỏi lại kho."],
  },
  {
    words: /mẫu|màu|champagne|graphite|bạc xước|đồng nâu/,
    out: ["Em gửi mẫu để mình so màu ạ.", "Anh/chị đang nghiêng về màu nào ạ?"],
    in: ["Tôi chuẩn bị mẫu để so.", "Tôi xem lại màu rồi báo."],
  },
];
export function suggest(text: string, side: Side) {
  const said = text.normalize("NFC").toLowerCase();
  if (!said.trim() || stickerOf(text)) return [];
  const rule = rules.find((r) => r.words.test(said));
  if (rule) return rule[side];
  if (!said.includes("?")) return [];
  return side === "out"
    ? ["Dạ em kiểm tra và báo lại ạ."]
    : ["Để tôi kiểm tra rồi báo lại."];
}

// Where a project stands and who has to act next. Read only: it repeats the
// rules of check(), it never moves the project.
const turns: { who: Position; todo: string }[] = [
  { who: "dealer", todo: "gửi yêu cầu báo giá" },
  { who: "sale", todo: "trình mẫu" },
  { who: "manager", todo: "duyệt mẫu" },
  { who: "director", todo: "duyệt mẫu" },
  { who: "director", todo: "phát hành báo giá" },
  { who: "dealer", todo: "đặt hàng" },
  { who: "sale", todo: "chuyển sang sản xuất" },
  { who: "sale", todo: "xác nhận đã giao" },
];
export function stage(
  v: Pick<View, "now">,
  p: Pick<Project, "until">,
  t: Pick<ReturnType<typeof timeline>, "phase" | "label" | "obsolete">,
) {
  const ended = t.phase >= turns.length,
    over = t.phase < 6 && v.now >= p.until,
    redo = t.obsolete && t.phase < 6 && t.phase > 0;
  return {
    step: Math.min(t.phase, turns.length) + 1,
    of: turns.length + 1,
    label: t.label,
    state: ended ? "done" : over ? "over" : "open",
    ...(ended || over
      ? {}
      : redo
        ? { who: "sale" as const, todo: "trình lại mẫu theo bản vẽ mới" }
        : turns[t.phase]),
  } as {
    step: number;
    of: number;
    label: string;
    state: "done" | "over" | "open";
    who?: Position;
    todo?: string;
  };
}

// What waits for one person today, from every room they are in.
export type Due = {
  key: string;
  kind: "review" | "ask" | "guest" | "remind" | "todo" | "task";
  room: string;
  text: string;
  where: string;
  time?: string;
  late: boolean;
};
export function dueToday(
  list: { room: Room; title: string; review: boolean }[],
  tasks: Work[],
  me: string,
  v: Pick<View, "now" | "position">,
  now: string,
): Due[] {
  const today = localTime(now).slice(0, 10),
    out: Due[] = [];
  for (const { room, title, review } of list) {
    const mine = memberOf(room, me);
    if (!mine || mine.outside || room.closed) continue;
    const add = (d: Omit<Due, "room" | "where">) =>
      out.push({ ...d, room: room.id, where: title });
    if (review)
      add({
        key: "r-" + room.id,
        kind: "review",
        text: "Mẫu đang chờ bạn duyệt",
        late: false,
      });
    for (const m of room.messages)
      if (m.part?.kind === "ask" && m.part.to === me && m.part.state === "wait")
        add({
          key: m.id,
          kind: "ask",
          text: "Chờ bạn duyệt: " + m.part.text,
          late: false,
        });
    if (mine.rank === "lead" && room.waiting.length)
      add({
        key: "g-" + room.id,
        kind: "guest",
        text:
          room.waiting.length > 1
            ? room.waiting.length + " người xin vào phòng"
            : room.waiting[0].name + " xin vào phòng",
        late: false,
      });
    for (const r of room.reminders)
      if (!r.done && localTime(r.at).slice(0, 10) <= today)
        add({
          key: r.id,
          kind: "remind",
          text: r.text,
          time: localTime(r.at),
          late: r.at <= now,
        });
    for (const t of room.todos)
      if (!t.done && t.owner === me && (!t.due || t.due <= today))
        add({
          key: t.id,
          kind: "todo",
          text: t.text,
          ...(t.due ? { time: t.due } : {}),
          late: !!t.due && t.due < today,
        });
  }
  // Tasks of projects run on the fixed day of the sample data.
  const day = localTime(v.now);
  for (const w of tasks) {
    const home = list.find((x) => x.room.id === w.project);
    if (w.done || !home || w.owner !== v.position) continue;
    if (w.due.slice(0, 10) > day.slice(0, 10)) continue;
    out.push({
      key: w.id,
      kind: "task",
      room: w.project,
      where: home.title,
      text: w.text,
      time: w.due,
      late: w.due < day,
    });
  }
  const first = (d: Due) =>
    d.kind === "review" || d.kind === "guest" || d.kind === "ask"
      ? 0
      : d.late
        ? 1
        : d.time
          ? 2
          : 3;
  return out.sort(
    (a, b) => first(a) - first(b) || (a.time ?? "").localeCompare(b.time ?? ""),
  );
}

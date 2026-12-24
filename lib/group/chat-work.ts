import { z } from "zod";
import {
  can,
  eventLabel,
  mediaHead,
  positions,
  timeline,
  titles,
  type Project,
  type View,
  type Position,
} from "./model";
import { demoNow, initialDemo } from "./demo";

export const fold = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d");
export const workKey = "vk.chat.agenda.v1";
export const handles = {
  director: "@GiamDoc",
  manager: "@QLKD",
  sale: "@Sale",
  dealer: "@DaiLy",
};
const item = z.strictObject({
  id: z.uuid(),
  project: z.uuid(),
  kind: z.enum(["task", "meeting"]),
  text: z.string().trim().min(1).max(180),
  author: z.enum(positions),
  owner: z.enum(positions),
  due: z.iso
    .datetime({ local: true, precision: -1 })
    .refine((s) => s.length === 16),
  done: z.boolean(),
});
export const agenda = z
  .array(item)
  .refine((items) => new Set(items.map((i) => i.id)).size === items.length);
export type Work = z.infer<typeof item>;
export const localTime = (iso: string) =>
  new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 16);
export const dateLabel = (local: string) =>
  local.slice(8, 10) + "/" + local.slice(5, 7) + "/" + local.slice(0, 4);
export const dueLabel = (w: Work) => dateLabel(w.due) + " · " + w.due.slice(11);
export const late = (v: View, w: Work) => !w.done && w.due < localTime(v.now);
export function seedAgenda(): Work[] {
  const p = initialDemo().projects;
  function row(
    n: number,
    index: number,
    text: string,
    owner: Position,
    due: string,
    kind: Work["kind"] = "task",
  ): Work {
    return {
      id: "00000000-0000-4000-8000-" + String(n).padStart(12, "0"),
      project: p[index].id,
      text,
      owner,
      author: owner === "dealer" ? "dealer" : "director",
      due: demoNow.slice(0, 8) + due,
      done: false,
      kind,
    };
  }
  return [
    row(1, 3, "Xác nhận kích thước ô cửa", "sale", "18T14:30"),
    row(2, 0, "Đối chiếu màu khung với bản vẽ", "director", "18T16:30"),
    row(3, 1, "Chốt lịch khảo sát với chủ nhà", "manager", "19T09:00"),
    row(4, 2, "Rà soát tiến độ sản xuất", "director", "18T17:00", "meeting"),
    row(5, 0, "Gửi ảnh hiện trường cho đội thiết kế", "dealer", "18T16:00"),
  ];
}
export function canAssign(v: View, role: Position) {
  return (
    role === v.position ||
    (can(v, "internal") &&
      ((v.position === "director" && (role === "manager" || role === "sale")) ||
        (v.position === "manager" && role === "sale")))
  );
}
export function scoped(v: View, all: Work[]) {
  return all
    .filter(
      (w) =>
        v.projects.some((p) => p.id === w.project) &&
        (v.position === "dealer"
          ? w.owner === "dealer" && w.author === "dealer"
          : w.owner !== "dealer" &&
            w.author !== "dealer" &&
            (w.author === v.position || canAssign(v, w.owner))),
    )
    .sort(
      (a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due),
    );
}
export function changeWork(v: View, all: Work[], next: Work) {
  const original = all.find((x) => x.id === next.id);
  if (
    !v.projects.some((p) => p.id === next.project) ||
    !canAssign(v, next.owner)
  )
    return null;
  if (original) {
    if (
      !scoped(v, all).includes(original) ||
      original.author !== next.author ||
      original.kind !== next.kind
    )
      return null;
    if (
      original.author !== v.position &&
      v.position !== "director" &&
      (original.text !== next.text ||
        original.due !== next.due ||
        original.project !== next.project ||
        original.owner !== next.owner)
    )
      return null;
  } else if (next.author !== v.position || next.done) return null;
  return (
    agenda.safeParse([...all.filter((x) => x.id !== next.id), next]).data ??
    null
  );
}
export function pending(v: View, t: ReturnType<typeof timeline>) {
  return (
    can(v, "review") &&
    !t.obsolete &&
    ((t.phase === 2 && v.position === "manager") ||
      (t.phase === 3 && v.position === "director"))
  );
}
// Called by role in old messages, by name since people have one.
const calls = (v: View, text: string, name?: string) =>
  text.includes(handles[v.position]) || (!!name && text.includes("@" + name));
export const roomsFor = (v: View, name?: string) =>
  v.projects.map((p) => {
    const t = timeline(v, p);
    return {
      p,
      t,
      review: v.now < p.until && pending(v, t),
      mention: t.events.some(
        (e) => e.action.op === "message" && calls(v, e.action.text, name),
      ),
    };
  });
export type Room = ReturnType<typeof roomsFor>[number];
export const roomText = ({ p, t }: Room) =>
  [p.name, p.brand, p.address, t.label, t.sample?.finish, t.sample?.light].join(
    " ",
  );
export const latestFiles = (v: View) =>
  v.media.filter((m) => mediaHead(v.media, m)?.id === m.id);
export const workTitle = (v: View, w: Work) =>
  v.projects.find((p) => p.id === w.project)?.name ?? "";
export const status = (v: View, w: Work) =>
  w.done
    ? "Đã xong"
    : late(v, w)
      ? "Quá hạn"
      : w.kind === "meeting"
        ? "Lịch họp"
        : "Đang mở";
export const roomSummary = (r: Room) =>
  [
    r.t.label,
    r.t.sample?.finish,
    r.t.sample?.light,
    r.t.obsolete
      ? "Bản vẽ đã khóa"
      : r.t.file
        ? "Bản vẽ v" + r.t.file.version
        : "",
  ]
    .filter(Boolean)
    .join(" · ");
export function tasksFor(v: View, all: Work[]) {
  return scoped(v, all).filter((w) => !w.done);
}
export function matchingRooms(v: View, term: string) {
  const needle = fold(term);
  return roomsFor(v).filter(
    (r) =>
      fold(roomText(r)).includes(needle) ||
      r.t.events.some((e) => fold(eventLabel(e.action)).includes(needle)),
  );
}
export const sections = [
  "home",
  "ai",
  "messages",
  "projects",
  "tasks",
  "reviews",
  "calendar",
  "meetings",
  "inbox",
  "knowledge",
  "files",
  "map",
  "people",
  "insights",
  "settings",
] as const;
export type Section = (typeof sections)[number];
export function visibleSections(v: View) {
  return sections.filter(
    (k) =>
      k !== "insights" || v.position === "director" || v.position === "manager",
  );
}

export type Jump = {
  label: string;
  page: Section;
  project?: string;
  details?: boolean;
  query?: string;
};
type Answer = { text: string; source: string; links: Jump[] };
export const jumpRoom = (p: Project, details = false): Jump => ({
  page: "messages",
  label: p.name,
  project: p.id,
  details,
});
export function answer(
  v: View,
  all: Work[],
  input: string,
  name?: string,
): Answer {
  const q = fold(input),
    available = roomsFor(v, name);
  const matches = available.filter((r) =>
    [r.p.name, r.p.brand, r.p.address].some((s) => q.includes(fold(s))),
  );
  const rooms = matches.length ? matches : available;
  const work = tasksFor(v, all).filter((w) =>
    rooms.some((r) => r.p.id === w.project),
  );
  if (/dang lo|rui ro|can xu ly|uu tien/.test(q)) {
    const alerts = rooms.flatMap((r) => {
      const issues = [
        ...(r.review ? ["cần bạn duyệt mẫu"] : []),
        ...(r.t.obsolete && r.t.phase < 6 ? ["bản vẽ đã bị thay thế"] : []),
        ...(v.now >= r.p.until && r.t.phase < 6 ? ["hết hạn bảo vệ"] : []),
        ...work
          .filter((w) => w.project === r.p.id && late(v, w))
          .map((w) => "quá hạn · " + w.text + " (" + titles[w.owner] + ")"),
      ];
      return issues.length
        ? [{ room: r, message: r.p.name + " · " + issues.join(", ") }]
        : [];
    });
    return {
      text:
        alerts.map((a) => a.message).join("\n") ||
        "Chưa có việc quá hạn, mẫu cần bạn duyệt hoặc cảnh báo hồ sơ.",
      source: "Hạn bảo vệ, bản vẽ, duyệt mẫu và lịch",
      links: alerts.map((a) => jumpRoom(a.room.p, a.room.review)),
    };
  }
  const found = matches.length ? matches : matchingRooms(v, q);
  if (
    (matches.length &&
      !/bao gia|don hang|duyet|nhac toi|tin nhan|qua han|lich hop|cong viec/.test(
        q,
      )) ||
    (found.length &&
      !/duyet|cong viec|hop|hom nay|bao gia|qua han|cong trinh|du an|tin nhan|nhac toi|don hang/.test(
        q,
      ))
  ) {
    return {
      text: found
        .map(
          (r) =>
            r.p.name +
            " · " +
            roomSummary(r) +
            ". Bảo vệ đến " +
            dateLabel(localTime(r.p.until)) +
            ".",
        )
        .join("\n"),
      source: "Hồ sơ công trình",
      links: found.map((r) => jumpRoom(r.p)),
    };
  }
  if (/duyet|phe chuan/.test(q)) {
    const list = rooms.filter((r) => r.review);
    return {
      text: list.length
        ? "Có " +
          list.length +
          " mẫu cần bạn duyệt.\n" +
          list.map((r) => r.p.name + " · " + roomSummary(r)).join("\n")
        : "Hiện không có mẫu nào cần bạn duyệt.",
      source: "Luồng duyệt mẫu",
      links: list.map((r) => jumpRoom(r.p, true)),
    };
  }
  if (/nhac toi|tin nhan/.test(q)) {
    const list = rooms.filter((r) => r.mention);
    return {
      text: [
        "Có " + list.length + " phòng nhắc " + handles[v.position] + ".",
        ...list.map((r) => {
          const mentions = r.t.events.filter(
            (e) => e.action.op === "message" && calls(v, e.action.text, name),
          );
          return (
            r.p.name +
            " · " +
            Array.from(new Set(mentions.map((e) => titles[e.position]))).join(
              ", ",
            )
          );
        }),
      ].join("\n"),
      source: "Tin nhắn được phép xem",
      links: list.map((r) => jumpRoom(r.p)),
    };
  }
  if (/bao gia|don hang/.test(q)) {
    const quotes = q.includes("bao gia"),
      list = rooms.filter((r) => (quotes ? r.t.amount > 0 : r.t.phase >= 6));
    return {
      text:
        list
          .map(
            (r) =>
              r.p.name +
              " · " +
              (quotes ? r.t.amount.toLocaleString("vi-VN") + " đ" : r.t.label),
          )
          .join("\n") || "Chưa có hồ sơ phù hợp.",
      source: quotes ? "Báo giá đã phát hành" : "Tiến độ đơn hàng",
      links: list.map((r) => jumpRoom(r.p)),
    };
  }
  if (
    /cong trinh|du an|tien do/.test(q) &&
    !/qua han|cong viec|lich hop/.test(q)
  ) {
    return {
      text:
        rooms.map((r) => r.p.name + " · " + r.t.label).join("\n") ||
        "Chưa có phòng công trình.",
      source: "Phòng công trình",
      links: rooms.map((r) => jumpRoom(r.p)),
    };
  }
  if (/cong viec|can lam|hom nay|qua han|uu tien|lich|hop|nhiem vu/.test(q)) {
    const list = work.filter(
      (w) =>
        (!q.includes("qua han") || late(v, w)) &&
        (!q.includes("hop") || w.kind === "meeting") &&
        (!q.includes("hom nay") ||
          w.due.slice(0, 10) === localTime(v.now).slice(0, 10)),
    );
    return {
      text:
        list
          .map(
            (w) =>
              status(v, w) +
              " · " +
              dueLabel(w) +
              " · " +
              w.text +
              " (" +
              titles[w.owner] +
              ")",
          )
          .join("\n") || "Không có việc đang mở phù hợp.",
      source: "Lịch và công việc",
      links: [
        { label: "Xem lịch", page: "calendar" },
        { label: "Công việc", page: "tasks" },
      ],
    };
  }
  return {
    text: "Mình có thể tra cứu tiến độ công trình, mẫu chờ duyệt, công việc, tin nhắn nhắc bạn và báo giá. Hãy thử nhập tên công trình hoặc chọn một chủ đề bên dưới.",
    source: "Trợ lý mô phỏng",
    links: [
      { label: "Phòng công trình", page: "projects" },
      { label: "Kho tri thức", page: "knowledge" },
    ],
  };
}

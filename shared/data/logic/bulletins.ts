import { z } from "zod";
export const topics = [
  "Toàn công ty",
  "Chính sách bán hàng",
  "Nhân sự",
  "Bảng lương",
  "Chấm công",
  "Công việc",
  "Đề xuất",
  "Hệ thống",
] as const;
const post = z.object({
  id: z.int().positive(),
  title: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(1600),
  kind: z.enum(topics),
  state: z.enum(["pending", "returned", "published"]),
  day: z.iso.date(),
  reason: z.string().trim().max(260),
  version: z.int().positive(),
});
export const boardSchema = z.object({
  rev: z.int().nonnegative(),
  posts: z.array(post),
});
export type Board = z.infer<typeof boardSchema>;
export const emptyBoard: Board = { rev: 0, posts: [] };
export type Action =
  | ({ action: "submit"; id?: number } & Pick<
      Board["posts"][number],
      "title" | "body" | "kind"
    >)
  | { action: "approve"; id: number }
  | { action: "return"; id: number; reason: string };
export function visibleNews(b: Board, actor: string) {
  return b.posts.filter(
    (p) => p.state === "published" || actor === "hr" || actor === "director",
  );
}
export function changeBoard(
  prev: Board,
  actor: string,
  a: Action,
  day: string,
  rev: number,
) {
  if (rev !== prev.rev)
    throw Error("Bảng tin đã thay đổi. Mở lại để kiểm tra.");
  const b = structuredClone(prev);
  const old = b.posts.find((p) => p.id === a.id);
  if (
    a.action === "submit" &&
    actor === "hr" &&
    (a.id === undefined || old?.state === "returned")
  ) {
    const next = post.parse({
      id: a.id ?? b.rev + 1,
      title: a.title,
      kind: a.kind,
      body: a.body,
      state: "pending",
      reason: "",
      day,
      version: b.rev + 1,
    });
    if (old) Object.assign(old, next);
    else b.posts.unshift(next);
  } else if (
    actor === "director" &&
    old?.state === "pending" &&
    (a.action === "approve" || a.action === "return")
  ) {
    if (a.action === "return" && !a.reason.trim())
      throw Error("Nhập lý do trả lại.");
    old.state = a.action === "approve" ? "published" : "returned";
    old.day = day;
    old.version = b.rev + 1;
    old.reason = a.action === "return" ? a.reason.trim() : "";
  } else throw Error("Bạn không được xử lý tin ở bước này.");
  b.rev++;
  return boardSchema.parse(b);
}
export type Notice = {
  key: string;
  kind: string;
  title: string;
  body?: string;
  day: string;
  code?: string;
  target?:
    | "proposals"
    | "workflow"
    | "payroll"
    | "hr"
    | "business"
    | "messages"
    | "news";
};
const staff = z.object({
  id: z.string(),
  phase: z.number(),
  joined: z.string().optional(),
});
const profile = z.object({
  standard: z
    .object({
      attendance: z.string().optional(),
      payroll: z.string().optional(),
    })
    .optional(),
  orders: z.array(z.object({ kind: z.string(), on: z.string() })).optional(),
  requests: z
    .array(z.object({ state: z.string(), due: z.string().optional() }))
    .optional(),
});
const teamSchema = z.object({
  staff: z.array(staff),
  directory: z.object({ profiles: z.record(z.string(), profile) }).optional(),
});
const hrSchema = z.object({
  staffLinks: z
    .array(z.object({ employee: z.string(), code: z.string() }))
    .optional(),
  punches: z.array(
    z.object({
      employee: z.string(),
      id: z.string(),
      kind: z.string(),
      day: z.iso.date(),
    }),
  ),
  forms: z.array(
    z.object({
      employee: z.string(),
      id: z.string(),
      status: z.string(),
      from: z.iso.date().optional(),
    }),
  ),
});
const payrollSchema = z.object({
  periods: z.array(
    z.object({
      status: z.number(),
      deleted: z.boolean().optional(),
      slips: z.array(
        z.object({
          id: z.string(),
          state: z.string(),
          person: z.string(),
          sent: z.string().optional(),
          obsolete: z.boolean().optional(),
        }),
      ),
    }),
  ),
});
const salesSchema = z.object({
  rows: z.record(
    z.string(),
    z.object({
      kind: z.string(),
      deleted: z.unknown().optional(),
      gone: z.boolean().optional(),
      active: z.boolean().optional(),
    }),
  ),
  log: z.array(z.object({ id: z.string(), at: z.string() })),
});
export function collect(
  data: { hr?: unknown; team?: unknown; payroll?: unknown; sales?: unknown },
  actor: string,
  today: string,
): Notice[] {
  const items: Notice[] = [];
  const sales = salesSchema.safeParse(data.sales).data;
  if (sales) {
    const event = sales.log
      .filter((l) => {
        const row = sales.rows[l.id];
        return (
          row?.kind === "policy" &&
          !row.deleted &&
          !row.gone &&
          row.active !== false
        );
      })
      .sort((a, b) => b.at.localeCompare(a.at))[0];
    if (event)
      items.push({
        key: "policy-" + event.at,
        kind: "Chính sách bán hàng",
        title: "Chính sách bán hàng đã cập nhật",
        day: event.at.slice(0, 10),
        target: "business",
      });
  }
  const team = teamSchema.safeParse(data.team).data;
  if (!team || !actor) return items;
  const person = team.staff.find(
    (p) => p.id === actor && p.phase === 2 && (!p.joined || p.joined <= today),
  );
  const detail = team.directory?.profiles[actor];
  if (
    !person ||
    detail?.orders?.some((x) => x.kind === "Nghỉ việc" && x.on <= today)
  )
    return items;
  const match = (channel: "payroll" | "attendance") => {
    const id = detail?.standard?.[channel] || actor;
    return team.staff.filter(
      (p) =>
        (team.directory?.profiles[p.id]?.standard?.[channel] || p.id) === id ||
        p.id === id,
    ).length === 1
      ? id
      : "";
  };
  const pay = match("payroll"),
    clock = match("attendance");
  if (pay)
    for (const period of payrollSchema.safeParse(data.payroll).data?.periods ??
      []) {
      if (period.deleted || period.status !== 5) continue;
      for (const s of period.slips)
        if (
          s.sent &&
          !s.obsolete &&
          s.person === pay &&
          ["Chờ xác nhận", "Đã xác nhận", "Đã phản hồi", "Khiếu nại"].includes(
            s.state,
          )
        )
          items.push({
            key: "pay-" + s.id + "-" + s.sent + "-" + s.state,
            kind: "Bảng lương",
            title:
              s.state === "Đã phản hồi"
                ? "Có phản hồi về phiếu lương"
                : "Phiếu lương đã phát hành",
            day: s.sent.slice(0, 10),
            // Bảng lương xem thử chỉ có phiên nhân viên NV01.
            target: pay === "NV01" ? "payroll" : "news",
          });
    }
  const hr = hrSchema.safeParse(data.hr).data;
  if (clock && hr) {
    const map = new Map(hr.staffLinks?.map((x) => [x.employee, x.code]));
    const matches = [...map].filter(([, v]) => v === clock);
    const id =
      matches.length === 1
        ? matches[0][0]
        : matches.length === 0 && !map.has(clock)
          ? clock
          : "";
    if (id && !team.staff.some((p) => p.id === id && p.id !== actor)) {
      for (const p of hr.punches.filter(
        (p) => p.employee === id && p.day === today,
      ))
        items.push({
          key: "punch-" + p.id + "-" + p.day,
          kind: "Chấm công",
          day: p.day,
          title: p.kind === "in" ? "Đã ghi nhận giờ vào" : "Đã ghi nhận giờ ra",
          target: "hr",
        });
      for (const f of hr.forms)
        if (
          f.employee === id &&
          ["Đã duyệt", "Từ chối", "Chờ duyệt"].includes(f.status)
        )
          items.push({
            key: "leave-" + f.id + f.status,
            day: f.from || "",
            title: "Đơn từ · " + f.status,
            kind: "Chấm công",
            target: "hr",
          });
    }
  }
  detail?.requests?.forEach((r, i) => {
    if (r.state === "Chờ bổ sung")
      items.push({
        key: "paper-" + i + "-" + r.due,
        kind: "Nhân sự",
        title: "Hồ sơ cần bổ sung",
        day: r.due ?? "",
        target: "messages",
      });
  });
  return items;
}

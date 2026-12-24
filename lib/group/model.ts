import { z } from "zod";

export const positions = ["director", "manager", "sale", "dealer"] as const;
export type Position = (typeof positions)[number];
export const titles = {
  director: "Giám đốc",
  manager: "QLKD",
  sale: "Sale",
  dealer: "Đại lý",
};
export const brands = ["Romadio", "Cmech", "Ponzio", "VinaKIN DOOR"] as const;
export const kinds = [
  "Catalogue",
  "Mặt cắt",
  "Ảnh công trình",
  "Video",
  "Bản vẽ",
] as const;
export const finishes = [
  "Champagne",
  "Graphite",
  "Bạc xước",
  "Đồng nâu",
] as const;
export const states = [
  "Đã đăng ký",
  "Chờ khảo sát",
  "Chờ QLKD",
  "Chờ Giám đốc",
  "Đã duyệt mẫu",
  "Đã báo giá",
  "Đã đặt hàng",
  "Đang sản xuất",
  "Đã giao",
] as const;
const id = z.uuid();
const name = z.string().trim().min(1).max(140);
const position = z.enum(positions);
const brand = z.enum(brands);
export const medium = z.strictObject({
  id,
  brand,
  kind: z.enum(kinds),
  version: z.number().int().positive(),
  at: z.iso.datetime(),
});
export type Medium = z.infer<typeof medium>;
export const project = z.strictObject({
  id,
  name,
  address: name,
  brand,
  partner: z.enum([
    "Đại lý",
    "Thầu nhôm kính",
    "Kiến trúc sư",
    "Chủ đầu tư",
    "Chủ nhà",
  ]),
  at: z.iso.datetime(),
  until: z.iso.datetime(),
});
export type Project = z.infer<typeof project>;
const revision = z.number().int().nonnegative();
export const action = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("request"), drawing: id }),
  z.strictObject({
    op: z.literal("sample"),
    drawing: id,
    finish: z.enum(finishes),
    light: z.enum(["3000K", "4000K", "6500K"]),
  }),
  z.strictObject({
    op: z.literal("review"),
    accept: z.boolean(),
    reason: z.string().trim().max(320),
  }),
  z.strictObject({
    op: z.literal("quote"),
    amount: z.number().int().min(1).max(999999999999),
  }),
  z.strictObject({ op: z.literal("order") }),
  z.strictObject({ op: z.literal("advance") }),
  z.strictObject({
    op: z.literal("message"),
    text: z.string().trim().min(1).max(1200),
    internal: z.boolean(),
    asset: id.optional(),
  }),
]);
export type Action = z.infer<typeof action>;
export const command = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("register"),
    ...project.pick({ name: true, address: true, brand: true, partner: true })
      .shape,
  }),
  z.strictObject({
    op: z.literal("publish"),
    brand,
    kind: z.enum(kinds),
    previous: revision,
    objectId: id,
  }),
  z.strictObject({ op: z.literal("append"), project: id, revision, action }),
]);
export type Command = z.infer<typeof command>;
export const event = z.strictObject({
  id,
  project: id,
  position,
  at: z.iso.datetime(),
  action,
});
export type GroupEvent = z.infer<typeof event>;
export const rights = [
  "register",
  "publish",
  "request",
  "sample",
  "review",
  "quote",
  "order",
  "advance",
  "message",
  "share",
  "internal",
] as const;
export type Right = (typeof rights)[number];
export const snapshot = z.strictObject({
  projects: z.array(project),
  media: z.array(medium),
  events: z.array(event),
});
export type Snapshot = z.infer<typeof snapshot>;
export const view = snapshot.extend({
  position,
  rights: z.array(z.enum(rights)),
  now: z.iso.datetime(),
});
export type View = z.infer<typeof view>;
export const scope: Record<Right, readonly Position[]> = {
  register: ["dealer"],
  publish: ["director"],
  request: ["dealer"],
  sample: ["sale"],
  review: ["manager", "director"],
  quote: ["director"],
  order: ["dealer"],
  advance: ["sale"],
  message: positions,
  internal: ["director", "manager", "sale"],
  share: ["director", "manager"],
};
export function can(view: View, right: Right) {
  return scope[right].includes(view.position) && view.rights.includes(right);
}
export function mediaHead(
  media: Medium[],
  item: Pick<Medium, "kind" | "brand">,
) {
  return media
    .filter((m) => m.brand === item.brand && m.kind === item.kind)
    .sort((a, b) => b.version - a.version)[0];
}
export function projectKey(input: string) {
  return input.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
}
export function timeline(snapshot: Snapshot, item: Project) {
  const events = snapshot.events.filter((e) => e.project === item.id);
  let phase = 0;
  let drawing = "";
  let sample: Extract<Action, { op: "sample" }> | undefined;
  let amount = 0;
  let reason = "";
  let revision = 0;
  for (const { action: a } of events) {
    if (a.op === "message") continue;
    revision++;
    switch (a.op) {
      case "request":
        drawing = a.drawing;
        phase = 1;
        sample = undefined;
        reason = "";
        break;
      case "sample":
        drawing = a.drawing;
        sample = a;
        amount = 0;
        phase = 2;
        reason = "";
        break;
      case "review":
        phase = a.accept ? phase + 1 : 1;
        reason = a.accept ? "" : a.reason;
        break;
      case "quote":
        amount = a.amount;
        phase = 5;
        break;
      case "order":
        phase = 6;
        break;
      case "advance":
        phase++;
        break;
    }
  }
  const file = snapshot.media.find((m) => m.id === drawing);
  const head = mediaHead(snapshot.media, { brand: item.brand, kind: "Bản vẽ" });
  const obsolete = !!drawing && head?.id !== drawing;
  return {
    events,
    revision,
    phase,
    label: states[phase],
    sample,
    file,
    head,
    obsolete,
    amount,
    reason,
  };
}

export function check(v: View, c: Command): string {
  if (c.op === "register") {
    if (!can(v, "register")) return "Bạn chưa được cấp quyền đăng ký.";
    return v.projects.some(
      (p) => projectKey(c.address) === projectKey(p.address),
    )
      ? "Địa chỉ đã đăng ký. Kiểm tra công trình trước khi tiếp tục."
      : "";
  }
  if (c.op === "publish") {
    if (!can(v, "publish")) return "Chưa có quyền phát hành.";
    if (v.media.some((m) => m.id === c.objectId))
      return "Mã tài sản đã tồn tại.";
    return (mediaHead(v.media, c)?.version ?? 0) === c.previous
      ? ""
      : "Tài sản đã đổi phiên bản.";
  }
  const p = v.projects.find((x) => x.id === c.project);
  if (!p) return "Không thể truy cập công trình.";
  const a = c.action;
  if (!can(v, a.op)) return "Bạn chưa được cấp quyền thực hiện thao tác này.";
  const s = timeline(v, p);
  if (a.op === "message") {
    if (!can(v, "internal") && a.internal)
      return "Chưa có quyền trao đổi nội bộ.";
    if (a.asset) {
      const file = v.media.find((m) => m.id === a.asset);
      if (
        !can(v, "share") ||
        !file ||
        file.brand !== p.brand ||
        mediaHead(v.media, file)?.id !== file.id
      )
        return "Không thể chia sẻ tài sản này.";
    }
    return "";
  }
  if (c.revision !== s.revision)
    return "Hồ sơ vừa thay đổi. Tải lại trước khi tiếp tục.";
  if (s.phase < 6 && v.now >= p.until)
    return "Đã hết hạn bảo vệ. Cần kiểm tra lại quyền xử lý.";
  if (a.op === "request" || a.op === "sample") {
    if (!s.head || a.drawing !== s.head.id) return "Cần bản vẽ mới nhất.";
    if (
      a.op === "request"
        ? s.phase !== 0
        : s.phase !== 1 && !(s.obsolete && s.phase >= 2 && s.phase < 6)
    )
      return "Chưa thể gửi ở bước này.";
    return "";
  }
  if (s.obsolete && s.phase < 6)
    return "Bản vẽ đã khóa. Sale cần trình lại mẫu mới.";
  if (a.op === "review") {
    if (!a.accept && !a.reason) return "Nhập lý do yêu cầu chỉnh sửa.";
    if (a.accept && a.reason) return "Chỉ ghi lý do khi yêu cầu chỉnh sửa.";
    if (
      (v.position === "manager" && s.phase === 2) ||
      (v.position === "director" && s.phase === 3)
    )
      return "";
  } else if (
    (a.op === "quote" && s.phase === 4) ||
    (a.op === "order" && s.phase === 5) ||
    (a.op === "advance" && [6, 7].includes(s.phase))
  )
    return "";
  return "Bước xử lý chưa phù hợp.";
}
export const auditLabels: Record<Action["op"], string> = {
  request: "Yêu cầu báo giá",
  sample: "Trình mẫu",
  review: "Duyệt mẫu",
  quote: "Phát hành báo giá",
  order: "Đặt hàng",
  advance: "Chuyển trạng thái đơn",
  message: "Tin nhắn",
};
export function eventLabel(a: Action) {
  if (a.op === "review")
    return a.accept ? "Đồng ý mẫu" : "Yêu cầu chỉnh sửa · " + a.reason;
  if (a.op === "sample") return "Trình mẫu · " + a.finish + " · " + a.light;
  if (a.op === "quote")
    return "Báo giá · " + a.amount.toLocaleString("vi-VN") + " đ";
  if (a.op === "message") return a.text;
  return auditLabels[a.op];
}

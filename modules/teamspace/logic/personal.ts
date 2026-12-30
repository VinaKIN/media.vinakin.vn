import { z } from "zod";
import type { Row } from "./directory";
import type { Book } from "./model";
import {
  aboutSchema,
  photoSlot,
  fileSchema,
  changeContacts,
  type Directory,
  type Profile,
} from "./people-data";
import { blank, checkPeople } from "./intake";
import { enqueue } from "./operations";
export const aboutAction = z.strictObject({
  kind: z.literal("about"),
  value: aboutSchema,
});
export const suggestAction = z.strictObject({
  kind: z.literal("suggestContact"),
  values: changeContacts,
});
export const reviewAction = z.strictObject({
  kind: z.literal("reviewContact"),
  index: z.number().int().nonnegative(),
  approve: z.boolean(),
  reason: z.string().trim().min(1).max(100),
});
export const selectAction = z.strictObject({
  kind: z.literal("choosePhoto"),
  slot: photoSlot,
  key: z.uuid().or(z.literal("")),
});
export const personalActions = [
  aboutAction,
  suggestAction,
  reviewAction,
  selectAction,
] as const;
const photo = z.strictObject({
  id: z.string(),
  slot: photoSlot,
  file: fileSchema,
  caption: z.string().trim().max(100).optional(),
});
const personalAction = z.discriminatedUnion("kind", [
  ...personalActions,
  z.strictObject({
    kind: z.literal("photos"),
    items: z.array(photo).min(1).max(500),
  }),
]);
export type PersonalAction = z.infer<typeof personalAction>;
export type Slot = z.infer<typeof photoSlot>;
export type Personal = NonNullable<Profile["personal"]>;
export const emptyPersonal = (): Personal => ({
  images: [],
  selected: {},
  changes: [],
});
export const photoOf = (p: Row, slot: Slot) =>
  p.info.personal?.images.find(
    (i) => i.slot === slot && i.file.key === p.info.personal?.selected[slot],
  );
export function changePersonal(
  b: Book,
  d: Directory,
  id: string,
  role: string,
  cmd: PersonalAction,
  now: string,
  day: string,
) {
  const c = personalAction.parse(cmd),
    hr = role === "hr";
  function target(code: string) {
    const person = b.staff.find((p) => p.id === code);
    if (!person || (!hr && role !== code))
      throw Error("Chỉ được thay đổi hồ sơ của mình.");
    const f = (d.profiles[code] ??= blank(person));
    if (f.orders.some((o) => o.kind === "Nghỉ việc" && o.on <= day))
      throw Error("Hồ sơ đã nghỉ việc.");
    const pers = (f.personal ??= emptyPersonal());
    return { f, pers };
  }
  if (c.kind === "photos") {
    if (
      (!hr && (c.items.length !== 1 || c.items[0].id !== id)) ||
      (id && c.items.some((i) => i.id !== id))
    )
      throw Error("Kiểm tra lại chủ ảnh.");
    const seen = new Set<string>();
    for (const { id: code, slot, file, caption } of c.items) {
      const { pers } = target(code);
      if (
        (!hr && slot === "official") ||
        (hr &&
          slot !== "official" &&
          (slot !== "avatar" || pers.selected.avatar))
      )
        throw Error(
          "Ảnh hồ sơ thuộc Nhân sự. Chỉ chủ hồ sơ được đổi ảnh đại diện đã có, ảnh bìa và dự án.",
        );
      if (
        !["jpg", "jpeg", "png"].includes(file.ext) ||
        (slot === "project" && !caption)
      )
        throw Error("Kiểm tra định dạng hoặc tên dự án.");
      const row = code + "/" + slot;
      if (
        seen.has(row) ||
        pers.images.some(
          (i) =>
            i.file.key === file.key ||
            (i.slot === slot && i.file.digest === file.digest),
        )
      )
        throw Error("Ảnh đã có trong lịch sử hoặc mã nhân viên bị lặp.");
      seen.add(row);
      pers.images.push({ slot, file, caption: caption ?? "", at: now });
      pers.selected[slot] = file.key;
      if (slot === "official")
        enqueue(d, code, "Workflow", "Đã cập nhật ảnh hồ sơ", now);
    }
    return "Cập nhật hình ảnh · " + c.items.length;
  }
  const { f, pers } = target(id);
  if (c.kind === "choosePhoto") {
    if (
      (c.slot === "official") !== hr ||
      c.slot === "project" ||
      (c.key &&
        !pers.images.some((p) => p.slot === c.slot && p.file.key === c.key))
    )
      throw Error("Không thể chọn phiên bản ảnh.");
    pers.selected[c.slot] = c.key;
    return c.key ? "Chọn phiên bản ảnh" : "Trở về ảnh mặc định";
  }
  if (c.kind === "about") {
    if (hr) throw Error("Chỉ nhân viên tự cập nhật giới thiệu.");
    pers.about = c.value;
    return "Cập nhật giới thiệu và quyền hiển thị";
  }
  function validate(values: z.infer<typeof changeContacts>) {
    const check = checkPeople(b, [{ id, ...values }], day, true);
    if (!check.ok)
      throw Error(
        Object.values(check.issues[0])[0] || "Thông tin chưa hợp lệ.",
      );
    return check.next.directory!.profiles[id].details;
  }
  if (c.kind === "suggestContact") {
    if (hr || pers.changes.some((x) => x.status === "Chờ duyệt"))
      throw Error("Chỉ chính chủ gửi một yêu cầu tại một thời điểm.");
    const values = Object.fromEntries(
      Object.entries(c.values).filter(([k, v]) => v && v !== f.details?.[k]),
    );
    if (!Object.keys(values).length) throw Error("Chưa có thay đổi.");
    validate(values);
    const before = Object.fromEntries(
      Object.keys(values).map((k) => [k, f.details?.[k] ?? ""]),
    );
    pers.changes.unshift({
      values,
      before,
      at: now,
      status: "Chờ duyệt",
      reason: "",
    });
    enqueue(d, id, "Workflow", "Đối chiếu liên hệ", now);
    return "Đề nghị cập nhật liên hệ";
  }
  const request = pers.changes[c.index];
  if (!hr || request?.status !== "Chờ duyệt")
    throw Error("Không có quyền hoặc yêu cầu đã xử lý.");
  if (c.approve) {
    if (
      Object.entries(request.before).some(
        ([k, v]) => (f.details?.[k] ?? "") !== v,
      )
    )
      throw Error("Hồ sơ đã đổi. Trả lại để nhân viên kiểm tra.");
    f.details = validate(request.values);
  }
  request.status = c.approve ? "Đã xác minh" : "Trả lại";
  request.reason = c.reason;
  request.reviewed = now;
  enqueue(d, id, "VinaKIN CHAT", request.status + " liên hệ", now);
  return request.status + " thông tin liên hệ";
}
export function publicCards(rows: Row[]) {
  return rows
    .filter((r) => r.active && r.info.personal?.about?.listed)
    .map((r) => {
      const opt = r.info.personal!.about!;
      return {
        id: r.id,
        name: r.name,
        title: r.title,
        department: r.department,
        branch: r.branch,
        skills: opt.skills,
        languages: opt.languages,
        avatar: photoOf(r, "avatar")?.file.key,
        birthday: opt.birthday ? r.info.birthday.slice(5) : "",
        anniversary: opt.anniversary ? r.joined.slice(5) : "",
        email:
          r.info.details?.emailStatus === "Đã cấp"
            ? (r.info.details.workEmail ?? "")
            : "",
        extension: r.info.details?.extension ?? "",
      };
    });
}
export type Card = ReturnType<typeof publicCards>[number];
export function cardText(
  card: Pick<Card, "name" | "title" | "email">,
  email: boolean,
  title: boolean,
) {
  const esc = (s: string) =>
    s.replace(/[\r\n]/g, " ").replace(/[\\;,]/g, "\\$&");
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "N:;" + esc(card.name) + ";;;",
    "FN:" + esc(card.name),
    "ORG:VinaKIN",
    title ? "TITLE:" + esc(card.title) : "",
    email && card.email && z.email().safeParse(card.email).success
      ? "EMAIL;TYPE=WORK:" + esc(card.email)
      : "",
    "END:VCARD",
  ]
    .filter(Boolean)
    .join("\r\n");
}

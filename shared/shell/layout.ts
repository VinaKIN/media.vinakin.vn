import { z } from "zod";
import type { Choice } from "../../modules/settings/logic/preview-identity";

// Tên trên menu không cấp quyền hoặc thay đổi đường dẫn nghiệp vụ.
export const layoutKey = "vk.settings.appearance.preview.1";
export const appNames = {
  marketing: "CRM Marketing",
  business: "CRM Kinh doanh",
  chat: "VINAKIN CHAT",
  hr: "Chấm công & Đơn từ",
  people: "Thông tin nhân sự",
  workflow: "Workflow",
  payroll: "Bảng lương",
  settings: "Thiết lập",
} as const;
export type AppKey = keyof typeof appNames;
export const palettes = {
  blue: ["Xanh VinaKIN", "#155dcc", "#91bcff"],
  ocean: ["Xanh biển", "#006783", "#74dcfa"],
  pine: ["Ngọc bích", "#05705c", "#66e6bd"],
  indigo: ["Chàm", "#5942b6", "#b6acff"],
} as const;
const ids = Object.keys(appNames) as [AppKey, ...AppKey[]];
const label = z
  .string()
  .trim()
  .min(1)
  .max(42)
  .regex(/^[^<>\u0000-\u001f]+$/u);
const application = z.strictObject({
  id: z.enum(ids),
  name: label,
  hidden: z.boolean(),
});
export const layout = z
  .strictObject({
    apps: z.array(application).length(ids.length),
    palette: z.enum(["blue", "ocean", "pine", "indigo"]),
    brand: label.max(18),
    density: z.enum(["personal", "compact", "normal"]),
    logo: z
      .string()
      .max(90000)
      .regex(/^(?:data:image\/(?:png|jpeg);base64,[a-zA-Z0-9+/]+=*)?$/),
  })
  .refine(
    ({ apps }) =>
      new Set(apps.map((a) => a.id)).size === ids.length &&
      new Set(apps.map((a) => a.name.normalize("NFC").toLocaleLowerCase("vi")))
        .size === ids.length &&
      apps.some((a) => a.id === "settings" && !a.hidden),
  );
export type Layout = z.infer<typeof layout>;
export const defaults: Layout = {
  apps: ids.map((id) => ({ id, name: appNames[id], hidden: false })),
  palette: "blue",
  brand: "VinaKIN",
  logo: "",
  density: "personal",
};
export const menu = (state: Layout, id: string) =>
  state.apps.find((a) => a.id === id);
const version = z.number().int().nonnegative();
const revision = z.strictObject({
  version,
  before: layout,
  by: z.string().min(1).max(60),
  at: z.iso.datetime(),
  summary: z.string().max(300),
});
const schema = z.strictObject({
  version,
  current: layout,
  history: z.array(revision).max(8),
});
export type StudioState = z.infer<typeof schema>;
export function readStudio(data: string | null): StudioState {
  return data === null
    ? { version: 0, current: defaults, history: [] }
    : schema.parse(JSON.parse(data));
}
export function changed(a: Layout, b: Layout) {
  const diff: string[] = [];
  if (a.palette !== b.palette) diff.push("Màu nhấn");
  if (a.brand !== b.brand) diff.push("Tên trên thanh đầu");
  if (a.density !== b.density) diff.push("Bố cục");
  if (a.logo !== b.logo) diff.push("Logo thanh đầu");
  if (a.apps.some((v, i) => v.id !== b.apps[i].id)) diff.push("Thứ tự");
  for (const v of b.apps) {
    const before = menu(a, v.id);
    if (before?.name !== v.name || before?.hidden !== v.hidden)
      diff.push(appNames[v.id]);
  }
  return diff;
}
export function publish(
  state: StudioState,
  draft: Layout,
  who: Choice,
  expected: number,
  at: string,
): StudioState {
  if (who.actor !== "admin")
    throw Error("Chỉ Quản trị hệ thống được cập nhật giao diện.");
  if (expected !== state.version)
    throw Error("Một cửa sổ khác đã lưu. Hãy đóng và mở lại để xem bản mới.");
  const valid = layout.safeParse(draft);
  if (!valid.success)
    throw Error(
      "Kiểm tra tên ứng dụng, tên trùng và logo. Luôn giữ lối vào Thiết lập.",
    );
  const summary = changed(state.current, valid.data).join(" · ");
  if (!summary) throw Error("Chưa có thay đổi.");
  const item = {
    version: state.version,
    by: who.id,
    at,
    before: state.current,
    summary,
  };
  return schema.parse({
    current: valid.data,
    version: expected + 1,
    history: [item, ...state.history].slice(0, 8),
  });
}
export function restore(
  state: StudioState,
  version: number,
  who: Choice,
  expected: number,
  at: string,
) {
  const item = state.history.find((x) => x.version === version);
  if (!item) throw Error("Phiên bản không còn trong lịch sử.");
  return publish(state, item.before, who, expected, at);
}

import { z } from "zod";

export const templateKinds = {
  submit: "Gửi người duyệt",
  approved: "Đã duyệt",
  rejected: "Bị từ chối",
  confirm: "Xác nhận công",
  missing: "Nhắc chưa chấm công",
  late: "Nhắc trễ hoặc sớm",
  document: "Văn bản đơn",
};
export type TemplateKind = keyof typeof templateKinds;
export const sheetLabels = [
  "Mã NV",
  "Tên nhân viên",
  "Đơn vị",
  "Theo lịch",
  "Công",
  "Nghỉ",
  "Muộn/sớm",
  "Thiếu",
  "Phút làm",
  "OT thường (phút)",
  "OT nghỉ (phút)",
  "OT lễ (phút)",
];
export const formLabels = ["Mã đơn", "Mã NV", "Loại đơn", "Từ ngày", "Đến ngày", "Số ngày", "Trạng thái"];
const indexes = z.array(z.int().nonnegative()).min(1);
export const TemplatesSchema = z.strictObject({
  version: z.literal(1),
  messages: z.record(
    z.string().regex(/^(submit|approved|rejected|document)\.[A-Z_0-9]+$|^(confirm|missing|late)$/),
    z.string().trim().min(1).max(2000),
  ),
  logo: z.boolean(),
  intro: z.string().max(300),
  outro: z.string().max(300),
  sign: z.string().max(90),
  slip: indexes,
  sheet: indexes,
  forms: indexes,
});
export type Templates = z.infer<typeof TemplatesSchema>;
export function defaultTemplates(): Templates {
  return {
    version: 1,
    messages: {},
    logo: true,
    intro: "Bảng đối chiếu công cá nhân",
    outro: "Vui lòng kiểm tra số công trước khi xác nhận.",
    sign: "Người xác nhận",
    slip: [0, 1, 3, 4, 5, 6, 8],
    sheet: sheetLabels.map((_, i) => i),
    forms: formLabels.map((_, i) => i),
  };
}
export const example = {
  ho_ten: "Nhân viên mẫu",
  ma_nv: "NV01",
  loai_don: "Nghỉ phép năm",
  tu_ngay: "21/12/2026",
  den_ngay: "22/12/2026",
  ma_don: "DT-01",
  trang_thai: "Chờ duyệt",
  ky_cong: "12/2026",
};
export const templateKey = (type: TemplateKind, kind: string) =>
  ["confirm", "missing", "late"].includes(type) ? type : type + "." + kind;
export const defaultMessages: Record<TemplateKind, string> = {
  submit: "Có {loai_don} cần duyệt · {ma_don}.",
  approved: "{loai_don} · {ma_don} đã được duyệt.",
  rejected: "{loai_don} · {ma_don} đã bị từ chối.",
  confirm: "Vui lòng xác nhận bảng công tháng {ky_cong}.",
  missing: "Bạn còn thiếu mốc chấm công.",
  late: "Bạn có lượt đi trễ hoặc về sớm.",
  document:
    "{loai_don} · {ma_don}\n\nNhân viên {ho_ten} ({ma_nv})\nTừ {tu_ngay} đến {den_ngay}\nTrạng thái · {trang_thai}",
};
export function templateVariables(key: string) {
  return key === "confirm"
    ? ["ky_cong"]
    : key === "missing" || key === "late"
      ? []
      : Object.keys(example).filter(
          (k) => k !== "ky_cong" && (key.startsWith("document.") || !["ho_ten", "ma_nv"].includes(k)),
        );
}
export function templateError(key: string, body: string) {
  const allowed = templateVariables(key);
  if (!body.trim()) return "Không để trống nội dung.";
  if (body.replace(/\{([a-z_]+)\}/g, (token, k) => (allowed.includes(k) ? "" : token)).match(/[{}]/))
    return "Có biến sai hoặc thiếu dấu ngoặc. Chỉ dùng các biến hiển thị.";
  return "";
}
export function fillTemplate(body: string, data: Partial<typeof example>) {
  return body.replace(/\{([a-z_]+)\}/g, (_, k: keyof typeof example) => data[k] ?? "");
}
export function checkTemplates(input: Templates, kinds: string[]) {
  const t = TemplatesSchema.parse(input);
  for (const [key, body] of Object.entries(t.messages)) {
    const kind = key.split(".")[1];
    if (kind && !kinds.includes(kind)) throw Error("Loại đơn không hợp lệ.");
    const error = templateError(key, body);
    if (error) throw Error(error);
  }
  for (const k of ["slip", "sheet", "forms"] as const) {
    const cols = t[k];
    if (
      new Set(cols).size !== cols.length ||
      cols.some((i) => i >= (k === "forms" ? formLabels : sheetLabels).length)
    )
      throw Error("Kiểm tra thứ tự và tên cột.");
  }
  return t;
}

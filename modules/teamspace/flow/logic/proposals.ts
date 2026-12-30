import { z } from "zod";
import { fileSchema } from "../../logic/people-data";
import type { RequestItem } from "./plan";

export const groupNames = [
  "Tạm ứng với khách hàng",
  "Thanh toán khách hàng",
  "Web & Marketing",
  "Mua thiết bị văn phòng",
  "Thay thế, sửa chữa văn phòng",
  "Tạm ứng nội bộ",
  "Tiếp khách",
  "Đề xuất trực tiếp",
  "Công tác",
] as const;
export const groups = [
  "Thanh toán",
  "Thanh toán",
  "Chi phí",
  "Mua sắm",
  "Chi phí",
  "Chi phí",
  "Chi phí",
  "Tự do",
  "Công tác",
] as const;
export const detailSchema = z.strictObject({
  group: z.enum(groupNames),
  recipient: z.string().trim().max(100),
  due: z.union([z.literal(""), z.iso.date()]),
  direct: z.enum(["manager", "accounting", "director"]).optional(),
  watchers: z.array(z.string().min(1).max(24)),
  files: z.array(fileSchema).max(10),
});
export type Details = z.infer<typeof detailSchema>;
export const requestPath = (sum: number) =>
  sum < 5000000 ? ["manager"] : ["manager", "accounting", "director"];
export const route = (
  r: Pick<RequestItem, "category" | "amount" | "detail">,
) =>
  r.category === "Tự do" && !r.amount && r.detail?.direct
    ? [r.detail.direct]
    : requestPath(r.amount);
export const reviewer = (r: RequestItem) =>
  r.status === "sent" ? route(r)[r.stage] : undefined;
export const canSee = (r: RequestItem, role: string) =>
  r.createdBy === role ||
  (r.status !== "draft" &&
    (reviewer(r) === role ||
      !!r.detail?.watchers.includes(role) ||
      r.trail.some(
        (e) => e.by === role && !e.text.startsWith("Thảo luận · "),
      )));
export const statusNames = {
  draft: "Đã lưu nháp",
  sent: "Chờ xử lý",
  returned: "Đã trả lại",
  done: "Đã chấp thuận",
  refused: "Đã từ chối",
};
export function proposalUpdates(items: RequestItem[], role: string) {
  return items
    .filter(
      (r) => canSee(r, role) && r.status !== "draft" && r.trail[0]?.by !== role,
    )
    .map((r) => ({
      id: r.id,
      key: r.id + "-" + r.trail.length,
      label:
        reviewer(r) === role
          ? "Đến lượt duyệt"
          : r.trail[0]?.text.startsWith("Thảo luận · ")
            ? "Thảo luận mới"
            : statusNames[r.status],
      day: r.trail[0]?.on,
    }));
}
export function amountText(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) return "Số tiền không hợp lệ";
  if (!n) return "Không đồng";
  const digits = [
      "không",
      "một",
      "hai",
      "ba",
      "bốn",
      "năm",
      "sáu",
      "bảy",
      "tám",
      "chín",
    ],
    scales = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ", "triệu tỷ"];
  const words: string[] = [];
  for (let i = 0; n; i++, n = Math.floor(n / 1000)) {
    const a = n % 1000;
    if (!a) continue;
    const h = Math.floor(a / 100),
      t = Math.floor(a / 10) % 10,
      u = a % 10,
      group = [];
    if (h || n >= 1000) group.push(digits[h], "trăm");
    if (t > 1) group.push(digits[t], "mươi");
    else if (t === 1) group.push("mười");
    else if (group.length && u) group.push("lẻ");
    if (u)
      group.push(
        t > 1 && u === 1 ? "mốt" : t > 0 && u === 5 ? "lăm" : digits[u],
      );
    if (i) group.push(scales[i]);
    words.unshift(group.join(" "));
  }
  const text = words.join(" ");
  return text[0].toUpperCase() + text.slice(1) + " đồng";
}

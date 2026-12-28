import { accountant, askingRelease } from "../../../lib/crm/sales-links";
import { execute } from "../../../lib/crm/sales-store";
import { localDay } from "../../../lib/crm/sales-calc";
import { live, type DB, type Changes } from "../../../lib/crm/sales-model";
import { z } from "zod";
import { releaseCheck, type Role } from "./control";

export const decision = z.strictObject({
  action: z.enum(["clearReceipt", "returnReceipt", "release", "holdRelease"]),
  index: z.int().nonnegative().optional(),
  id: z.string().min(1),
  reason: z.string().trim().max(240),
});
export type Decision = z.infer<typeof decision>;
// Chỉ dùng cho bản trình duyệt. Định dạng sổ cũ lưu vai trò kế toán qua hằng accountant.
export function settle(
  base: DB,
  changes: Changes,
  role: Role,
  input: unknown,
  now: string,
) {
  const cmd = decision.parse(input);
  const db = live({ ...base, ...changes.rows });
  const order = db[cmd.id];
  if (role !== "finance" || order?.kind !== "order")
    throw Error("Chỉ Kế toán được xử lý.");
  if (cmd.action === "release" || cmd.action === "holdRelease") {
    if (
      !askingRelease(order) ||
      cmd.index !== undefined ||
      order.release?.by === accountant
    )
      throw Error("Đơn không hợp lệ hoặc trùng người đề nghị.");
    if (
      cmd.action === "release" &&
      releaseCheck(db, order, localDay(now)).blocked
    )
      throw Error("Kiểm tra hạn mức, phê duyệt và hàng giữ trước khi xuất.");
  } else {
    const claim = order.claims?.[cmd.index ?? -1];
    if (!claim || claim.by === accountant || claim.state !== "Chờ Kế toán")
      throw Error("Khoản thu đã xử lý hoặc trùng người báo.");
  }
  return execute(base, changes, accountant, cmd, now);
}

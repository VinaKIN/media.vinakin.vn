import { accountant, askingRelease } from "../../../lib/crm/sales-links";
import { execute } from "../../../lib/crm/sales-store";
import { localDay } from "../../../lib/crm/sales-calc";
import { live, type DB, type Changes } from "../../../lib/crm/sales-model";
import { z } from "zod";
import { releaseCheck, type Role } from "./control";

export const decision = z.strictObject({
  action: z.enum([
    "clearReceipt",
    "returnReceipt",
    "release",
    "holdRelease",
    "prepare",
    "issue",
    "ship",
    "dispatch",
    "void",
  ]),
  qty: z.number().positive().optional(),
  index: z.int().nonnegative().optional(),
  id: z.string().min(1),
  reason: z.string().trim().max(240),
});
export type Decision = z.infer<typeof decision>;
// Hai bàn nghiệp vụ ghi chung sổ trên trình duyệt.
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
  if (["ship", "dispatch", "prepare", "issue"].includes(cmd.action)) {
    if (role !== "warehouse") throw Error("Chỉ Kho được xử lý.");
    return execute(base, changes, role, cmd, now);
  }
  if (role !== "finance" || order?.kind !== "order")
    throw Error("Chỉ Kế toán được xử lý.");
  if (cmd.action === "void") return execute(base, changes, role, cmd, now);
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
    if (!claim || claim.by === "director" || claim.state !== "Chờ Kế toán")
      throw Error("Khoản thu đã xử lý hoặc trùng người báo.");
  }
  return execute(base, changes, accountant, cmd, now);
}

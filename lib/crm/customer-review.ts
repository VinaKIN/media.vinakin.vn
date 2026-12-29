import { recordsOf } from "./customer-360";
import { creditStatus } from "./sales-links";
import type { DB, Row } from "./sales-model";

// Use only the visible customer and documents. The sales command still checks
// eligibility, the approval chain and the persisted revision when submitting.
export function reviewForCustomer(db: DB, customer: Row, today: string) {
  if (db[customer.id]?.kind !== "customer") return [];
  return [
    ...recordsOf(db, customer, "quote"),
    ...recordsOf(db, customer, "order"),
  ]
    .filter((doc) =>
      ["Nháp", "Trả lại", "Chờ duyệt", "Đã duyệt"].includes(doc.status),
    )
    .map((doc) => {
      const credit =
        doc.kind === "order" &&
        ["Nháp", "Đã duyệt"].includes(doc.status) &&
        creditStatus(db, doc, today).pending;
      const reason = !customer.active
        ? "Khách đã ngừng theo dõi"
        : doc.until && doc.until < today
          ? "Đã hết hạn"
          : doc.kind === "quote" &&
              doc.deal &&
              db[doc.deal]?.status !== "Đang mở"
            ? "Cơ hội không còn mở"
            : doc.status === "Trả lại"
              ? "Cần sửa trước khi trình lại"
              : "";
      return {
        doc,
        credit,
        reason,
        canSubmit: !reason && !doc.quote && doc.status === "Nháp",
      };
    })
    .filter(
      ({ doc, credit }) => credit || (!doc.quote && doc.status !== "Đã duyệt"),
    );
}

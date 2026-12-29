import { firstOrders } from "./lead-report";
import { saleEntries, localDay, confirmed } from "./sales-calc";
import type { DB, Row } from "./sales-model";

export function outcomes(
  db: DB,
  role: string,
  own: (r: Row) => boolean,
  from: string,
  to: string,
  exported: number,
) {
  if (role !== "director") throw Error("FORBIDDEN");
  const { given, leads } = firstOrders(db, true);
  const rows = leads.flatMap((l) => {
    const day = l.web ? localDay(l.web.received) : l.date;
    if (!own(l) || day < from || day > to) return [];
    return (given.get(l.id) ?? [])
      .filter((o) => own(o) && (!confirmed(o) || o.recorded))
      .map((o) => ({
        order: o.id,
        lead: l.id,
        deal: l.deal || undefined,
        source: l.source || "Chưa rõ",
        campaign: l.web?.campaign || undefined,
        state: !confirmed(o)
          ? "Đã hủy"
          : o.status === "Đã giao"
            ? "Đã giao"
            : "Đã ghi",
        entries: confirmed(o) ? saleEntries(o) : [],
      }));
  });
  return { schema: "vinakin.sales.v1", exported, rows };
}

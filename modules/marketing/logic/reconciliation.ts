import { z } from "zod";
const id = z.string().trim().min(1).max(150);
// Minimal projection. No customer details, order lines, costs or dealer files.
export const receipt = z
  .strictObject({
    order: id,
    lead: id,
    deal: id.optional(),
    source: id,
    campaign: id.optional(),
    state: z.enum(["Đã ghi", "Đã giao", "Đã hủy"]),
    entries: z
      .array(z.strictObject({ date: z.iso.date(), amount: z.int() }))
      .max(1000),
  })
  .refine((r) =>
    r.state === "Đã hủy"
      ? r.entries.length === 0
      : r.entries.length > 0 &&
        r.entries.every((e, i) => (i === 0 ? e.amount >= 0 : e.amount <= 0)),
  );
export const packet = z
  .strictObject({
    schema: z.literal("vinakin.sales.v1"),
    exported: z.int().positive(),
    rows: z.array(receipt).min(1).max(10000),
  })
  .refine((p) => new Set(p.rows.map((r) => r.order)).size === p.rows.length);
export type Packet = z.infer<typeof packet>;
export type Receipt = z.infer<typeof receipt>;
export type Ledger = Array<
  Receipt & { exported: number; ticket?: string; changes: string[] }
>;
export function reconcile(previous: Ledger, input: unknown): Ledger {
  const batch = packet.parse(input);
  const index = new Map(previous.map((r) => [r.order, r]));
  for (const r of batch.rows) {
    const found = index.get(r.order);
    if (found) {
      const { exported, changes, ticket, ...before } = found;
      if (batch.exported < exported) throw Error("STALE");
      const same = JSON.stringify(before) === JSON.stringify(r);
      if (
        before.lead !== r.lead ||
        before.source !== r.source ||
        before.campaign !== r.campaign ||
        (batch.exported === exported && !same)
      )
        throw Error("CONFLICT");
      index.set(r.order, {
        ...r,
        ticket,
        exported: batch.exported,
        changes: same
          ? changes
          : [
              ...changes,
              before.state +
                " · " +
                total(before) +
                " đ · " +
                new Date(exported).toISOString(),
            ],
      });
    } else index.set(r.order, { ...r, exported: batch.exported, changes: [] });
  }
  return [...index.values()];
}
export function total(r: Receipt, from = "", to = "9999") {
  return r.entries.reduce(
    (sum, e) => (e.date >= from && e.date <= to ? sum + e.amount : sum),
    0,
  );
}

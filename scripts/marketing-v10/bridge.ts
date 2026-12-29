import { z } from "zod";
import { entry } from "./operations";
import { categories, phoneKey } from "./ui/imports/logic";
import { norm } from "./ui/logic";

const archive = z.object({ data: z.object({ leads: z.array(z.unknown()) }) });
const imported = z.object({
  id: z.string().regex(/^NK-\d+$/),
  intake: z.unknown(),
});
const oldEntry = z
  .object({
    name: z.string(),
    last: z.string().optional(),
    company: z.string().optional(),
    office: z.string().optional(),
    prefix: z.string().optional(),
    job: z.string().optional(),
    product: z.string().optional(),
    brand: z.string(),
    interest: z.string(),
    phone: z.string(),
    email: z.string(),
    source: z.string(),
  })
  .pipe(entry);
export type Candidate = {
  id: string;
  label: string;
  status: "Mới" | "Trùng liên hệ" | "Thiếu dữ liệu";
  entry?: z.infer<typeof entry>;
};
export function previewImport(
  raw: unknown,
  current: { intake?: { phone: string; email: string } }[],
): Candidate[] {
  if (raw === null) return [];
  const { leads } = archive.parse(raw).data;
  const used = new Set<string>();
  const keys = (e: { phone: string; email: string }) =>
    [phoneKey(e.phone), e.email.trim().toLowerCase()].filter(Boolean);
  for (const t of current)
    if (t.intake) for (const k of keys(t.intake)) used.add(k);
  const rows: Candidate[] = [];
  for (const item of leads) {
    const lead = imported.safeParse(item);
    if (!lead.success) continue;
    const { id, intake } = lead.data;
    const parsed = oldEntry.safeParse(intake);
    if (
      !parsed.success ||
      !categories.some((c) => norm(c) === norm(parsed.data.interest))
    ) {
      rows.push({
        id,
        label: "Kiểm tra thông tin và loại hàng tại V10B",
        status: "Thiếu dữ liệu",
      });
      continue;
    }
    const e = parsed.data;
    const ids = keys(e);
    const label = [
      [e.last, e.name].filter(Boolean).join(" ") || e.company,
      e.brand,
      e.interest,
    ]
      .filter(Boolean)
      .join(" · ");
    if (ids.some((k) => used.has(k)))
      rows.push({ id, label, status: "Trùng liên hệ" });
    else {
      for (const key of ids) used.add(key);
      rows.push({ id, label, status: "Mới", entry: e });
    }
  }
  return rows;
}

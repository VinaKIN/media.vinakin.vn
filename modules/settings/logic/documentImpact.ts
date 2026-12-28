import type { Row } from "../../../lib/crm/sales-model";
import { confirmed } from "../../../lib/crm/sales-calc";

export type Footprint = "review" | "fixed" | "closed";
export type DocumentUsage = {
  id: string;
  date: string;
  kind: "order" | "quote";
  status: string;
  version: number;
  state: Footprint;
};
export function documentVersion(row: Row, settings: Row | undefined) {
  const issued =
    row.kind === "quote"
      ? !!row.sent
      : row.kind === "order" &&
        (row.reservation !== undefined || confirmed(row));
  const fixed =
    issued ||
    (row.kind === "order" && row.status === "Đã hủy" && !!row.companyVersion);
  if (!fixed)
    return {
      company: settings?.company,
      version: settings?.companyVersion ?? 1,
      fixed,
    };
  // Hồ sơ trước khi có phiên bản dùng mẫu tại lần đổi đầu tiên, kể cả khi mẫu cũ trống.
  const company = row.companyVersion
    ? row.company
    : settings?.originalCompany === undefined
      ? settings?.company
      : (settings.originalCompany ?? undefined);
  return { company, version: row.companyVersion ?? 1, fixed };
}

// Chỉ nhận tập hồ sơ đã lọc theo vai trò, không đọc dữ liệu từ sổ gốc.
export function documentImpact(
  scoped: readonly Row[],
  settings: Row | undefined,
  area: "company" | "bank" = "company",
) {
  const tracked = new Map<string, DocumentUsage>();
  for (const row of scoped) {
    if (
      row.deleted ||
      (row.kind !== "quote" && row.kind !== "order") ||
      (area === "bank" && row.kind !== "order")
    )
      continue;
    const { fixed, version } = documentVersion(row, settings);
    const closed = row.status === "Đã hủy" || (!fixed && !row.active);
    const state: Footprint = closed ? "closed" : fixed ? "fixed" : "review";
    tracked.set(row.id, {
      id: row.id,
      date: row.date,
      kind: row.kind,
      version,
      status: row.status,
      state,
    });
  }
  const rows = [...tracked.values()].sort((a, b) =>
    a.id.localeCompare(b.id, "vi", { numeric: true }),
  );
  const count = { review: 0, fixed: 0, closed: 0 };
  const byKind = { quote: 0, order: 0 };
  for (const r of rows) {
    count[r.state]++;
    if (r.state === "review") byKind[r.kind]++;
  }
  return { rows, count, byKind };
}

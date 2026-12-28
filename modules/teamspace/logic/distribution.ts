import { units } from "./model";

// Chỉ nhận những dòng đã phân quyền, tìm kiếm và lọc trạng thái.
export function byUnit(rows: readonly { org: string }[]) {
  const counts = new Map<string, number>();
  for (const { org } of rows) counts.set(org, (counts.get(org) ?? 0) + 1);
  return Object.entries(units)
    .map(([id, name]) => ({
      id,
      name,
      count: counts.get(id) ?? 0,
    }))
    .sort((a, b) => b.count - a.count);
}

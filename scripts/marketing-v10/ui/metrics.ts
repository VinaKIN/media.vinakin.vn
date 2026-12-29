import { filterRows, type Criteria, type Lead } from "./logic";

type Summary = { label: string; filter: Criteria; total: number };

// Đầu vào đã được giới hạn theo vai trò ở cùng nơi với bảng.
export function leadMetrics(rows: Lead[], sales: boolean): Summary[] {
  const total = (label: string, filter: Criteria): Summary => ({
    label,
    filter,
    total: filterRows(rows, filter).length,
  });
  return [
    total(sales ? "Đã bàn giao" : "Tổng Lead", {}),
    sales
      ? total("Theo dõi", { stage: "5" })
      : total("Đã bàn giao", { focus: "sales" }),
    total("Quá hạn", { late: true }),
    total("Chờ Sale nhận", { stage: "4" }),
  ];
}

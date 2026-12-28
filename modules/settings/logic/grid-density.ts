import { z } from "zod";

// Bản thử chỉ có ba nhóm người xem CRM. Không dùng lựa chọn hiển thị để cấp quyền.
export const settingsStorage = "vk.settings.simulation.1";
export const densityNames = {
  compact: "Gọn",
  normal: "Tiêu chuẩn",
  roomy: "Chi tiết",
};
export const density = z.enum(["compact", "normal", "roomy"]);
export const displayGroups = {
  business: "Phòng Kinh doanh · QLKD và Sale",
  board: "Ban Giám đốc",
  dealer: "Đại lý",
};
export const gridDensities = z.object({
  business: density.optional(),
  board: density.optional(),
  dealer: density.optional(),
});
export function gridDensity(raw: string | null, role: string) {
  const group =
    role === "director"
      ? "board"
      : role === "manager" || role === "sale"
        ? "business"
        : role === "dealer"
          ? "dealer"
          : null;
  if (!group || !raw) return "normal";
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object" || !("gridDensities" in data))
      return "normal";
    const parsed = gridDensities.safeParse(data.gridDensities);
    return parsed.success ? (parsed.data[group] ?? "normal") : "normal";
  } catch {
    return "normal";
  }
}

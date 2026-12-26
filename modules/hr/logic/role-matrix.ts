import { type Role } from "../types";

export const actions = [
  "Xem",
  "Thêm",
  "Sửa",
  "Xóa",
  "Duyệt",
  "Khóa",
  "Mở khóa",
  "Nhập",
  "Xuất",
  "Thiết lập",
] as const;
type Right = (typeof actions)[number];
export const scopes = {
  employee: "Bản thân",
  manager: "Đội phụ trách",
  hr: "Toàn công ty",
  accountant: "Bản thân và công đã khóa",
  director: "Toàn công ty",
};
export function matrix(role: Role): Record<string, Right[]> {
  const hr = role === "hr",
    manager = role === "manager",
    director = role === "director",
    leader = director || manager;
  const rights = (base: Right[], enabled: boolean, more: Right[]) => (enabled ? [...base, ...more] : base);
  return {
    "Người dùng": hr ? ["Xem", "Thiết lập"] : director ? ["Xem"] : [],
    "Hồ sơ": rights(["Xem"], hr, ["Thêm", "Sửa", "Nhập"]),
    "Danh mục ca": rights(["Xem"], hr, ["Thêm", "Nhập"]),
    "Phân ca": rights(rights(["Xem"], hr || manager, ["Thêm", "Sửa", "Nhập"]), hr, ["Khóa", "Mở khóa"]),
    "Mốc công": rights(["Xem", "Thêm", "Nhập"], leader, ["Duyệt"]),
    "Đơn từ": rights(
      rights(["Xem", "Thêm", "Sửa", "Xóa", "Nhập"], role !== "employee", ["Duyệt"]),
      hr || director,
      ["Xuất"],
    ),
    "Bảng công": rights(rights(["Xem"], hr, ["Khóa"]), hr || director, ["Xuất"]),
    "Thiết bị": manager
      ? ["Xem", "Thêm", "Duyệt"]
      : rights(["Xem", "Thêm"], hr || director, ["Duyệt", "Nhập"]),
    "Nhật ký": hr || director ? ["Xem", "Xuất"] : [],
    "Lịch báo cáo": hr || director ? ["Xem", "Thêm", "Sửa", "Nhập"] : [],
    "Quy định": hr ? ["Xem", "Sửa", "Nhập", "Thiết lập"] : director ? ["Xem"] : [],
    "Biểu mẫu": hr ? ["Xem", "Sửa", "Thiết lập"] : director ? ["Xem"] : [],
  };
}

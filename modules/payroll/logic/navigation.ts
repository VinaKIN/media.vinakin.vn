import { fold } from "./catalog";

export const navigation = [
  ["Tổng quan", "dashboard"],
  ["Thành phần lương", "salarycomposition"],
  ["Mẫu bảng lương", "policy/salary"],
  [
    "Dữ liệu tính lương",
    "data",
    [
      ["Chấm công", "attendance"],
      ["Doanh số", "sales"],
      ["KPI", "kpi"],
      ["Sản phẩm", "products"],
      ["Thu nhập khác", "income"],
      ["Khấu trừ khác", "deductions"],
    ],
  ],
  [
    "Tính lương",
    "salary",
    [
      ["Bảng lương", "payroll"],
      ["Tạm ứng", "advance"],
      ["Tổng hợp lương", "summary"],
      ["Phân bổ lương", "allocation"],
      ["Ngân sách lương", "budget"],
    ],
  ],
  [
    "Thuế TNCN",
    "tax",
    [
      ["Bảng thuế", "table"],
      ["Quyết toán thuế", "settlement"],
    ],
  ],
  [
    "Chi trả",
    "payment",
    [
      ["Bảng chi trả", "table"],
      ["Tổng hợp chi trả", "summary"],
    ],
  ],
  ["Báo cáo", "report"],
  ["Nhân viên", "setting/employee"],
  ["Phiếu lương của tôi", "me"],
] as const;
export const options = [
  ["Thông số mặc định", "setting/default-param"],
  ["Biểu mẫu", "setting/form"],
  ["Tùy chỉnh", "setting/option-setting"],
  ["Vai trò", "setting/roles"],
  ["Người dùng", "setting/users"],
  ["Kết nối", "setting/connect"],
  ["Hệ thống", "setting/system"],
  ["Thùng rác", "setting/trash"],
] as const;
export const destinations: [string, string][] = [
  ...navigation.flatMap(([title, id, children]): [string, string][] =>
    children
      ? children.map(([name, path]) => [name, id + "/" + path])
      : [[title, id]],
  ),
  ...options.map(([name, path]): [string, string] => [name, path]),
  ["Danh mục của hệ thống", "salarycomposition/system-category"],
];
export function searchMenu(term: string) {
  return destinations.filter(([name]) => fold(name).includes(fold(term)));
}
export function sectionLink(id: string, portable: boolean, role: string) {
  const home = portable ? "payroll.html" : "/payroll";
  const params = new URLSearchParams();
  if (id === "me")
    return portable ? home + "?tab=run&as=employee" : "/me/payslips";
  if (id.startsWith("salarycomposition") || id === "setting/trash") {
    params.set("tab", "components");
    if (id.endsWith("system-category")) params.set("catalog", "system");
    if (id === "setting/trash") params.set("catalog", "trash");
  } else params.set("section", id);
  params.set("role", role);
  return home + "?" + params.toString();
}
export function panelIndex(raw: string | null, role: string) {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 7) return 0;
  if (
    role === "finance" ||
    (role === "director" && [3, 5, 7].includes(n)) ||
    (role === "hr" && n === 7)
  )
    return n;
  return 0;
}

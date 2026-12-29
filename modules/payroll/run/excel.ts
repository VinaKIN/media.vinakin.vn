import { writeXlsx } from "../../../shared/data/logic/sheet";
import { fold } from "../logic/catalog";
import {
  type Book,
  type Cycle,
  type Input,
  type Role,
  input,
  sources,
} from "./model";
import { check } from "./calculator";
import { columns } from "./ledger";
import { estimateInput } from "./book";
import { payrollStyle } from "./excelStyle";

export const preview = estimateInput;
export function standardDays(b: Book, c: Cycle) {
  const t = b.templates.find((x) => x.id === c.template);
  return t && t.format % 2 === 0 ? t.days : c.standard;
}
const info = [
  "Mã nhân viên",
  "Họ tên",
  "Đơn vị",
  "Vị trí",
  "Kỳ lương",
  "Công chuẩn",
  "Công đã ghi",
];
export const editable = (role: Role) =>
  columns.filter((k) =>
    role === "hr" ? k === "days" : role === "finance" && k !== "days",
  );
const help: Record<keyof typeof sources, string> = {
  days: "Ngày làm việc thực tế, từ 0 đến công chuẩn, theo bước 0,25 ngày.",
  sales:
    "Doanh số trong kỳ, dùng làm căn cứ tính theo mẫu. Không cộng trực tiếp vào thực lĩnh.",
  kpi: "Tiền hiệu suất đã xác định, nhập số đồng thay vì tỷ lệ phần trăm.",
  product: "Tiền lương sản phẩm đã quy đổi sang đồng. Không nhập số lượng.",
  overtime: "Tiền làm thêm đã quy đổi sang đồng. Không nhập số giờ.",
  commission: "Tiền hoa hồng đủ điều kiện trong kỳ. Không nhập tỷ lệ.",
  other: "Khoản thu nhập bổ sung chưa tính trong các cột khác.",
  deduction:
    "Khoản trừ khác đã xác nhận, nhập số dương. Không nhập lại thuế, BH hay tạm ứng.",
  advance: "Số tiền đã ứng trong kỳ. Nhập số dương để trừ khi tính thực lĩnh.",
};
function prefix(c: Cycle, x: Input, days: number, role: Role) {
  const emp = c.staff.find((e) => e.id === x.id);
  check(emp, "Mã không thuộc kỳ lương.");
  return [
    emp.id,
    emp.name,
    emp.unit,
    emp.job,
    c.month + " · K" + c.seq + " · " + c.unit,
    String(days),
    ...(role === "hr" ? [] : [String(x.days)]),
  ];
}
export function templateFile(c: Cycle, role: Role, days: number) {
  const fields = editable(role);
  check(fields.length, "Vai trò không được nhập dữ liệu.");
  const hr = role === "hr",
    fixed = hr ? 6 : 7;
  const main = {
    name: hr ? "Ngày công" : "Dữ liệu lương",
    rows: [
      [...info.slice(0, fixed), ...fields.map((k) => sources[k])],
      ...c.inputs.map((x) => [
        ...prefix(c, x, days, role),
        ...fields.map((k) => String(x[k])),
      ]),
    ],
  };
  const guide = {
    name: "Hướng dẫn",
    rows: [
      ["Trường thông tin", "Cách điền hoặc nguồn dữ liệu"],
      [
        "Kỳ áp dụng",
        c.name +
          " · " +
          (hr ? "Nhân sự" : "Kế toán") +
          " · Chỉ dùng dữ liệu mẫu.",
      ],
      [
        "Ô xanh nhạt",
        "Sửa trên trang đầu. Để trống để giữ số hiện tại, nhập 0 để đưa về 0.",
      ],
      [
        "Cột đối chiếu",
        "Giữ đúng mã, họ tên, đơn vị, vị trí, kỳ và công chuẩn. Mỗi nhân viên một dòng.",
      ],
      [
        "Cách nhập",
        "Sửa ô xanh nhạt. Để trống những ô không cần cập nhật. Dán giá trị, không dùng công thức.",
      ],
      ...fields.map((k) => [sources[k] + (hr ? " (ngày)" : " (đ)"), help[k]]),
      ...(hr
        ? [
            [
              "Sau khi nhập",
              "Kiểm tra lại rồi chốt công. Kế toán chỉ tính chính thức sau khi chốt.",
            ],
          ]
        : [
            [
              "Lương theo công",
              "Phần mềm lấy lương hồ sơ hoặc thang lương theo mẫu, công đã chốt và công chuẩn.",
            ],
            [
              "Phụ cấp, BH, thuế",
              "Lấy từ hồ sơ, mẫu và thiết lập hiệu lực của kỳ. Không tự nhập lại vào cột khác.",
            ],
            [
              "Thực lĩnh",
              "Tổng thu nhập trừ tổng khấu trừ và tạm ứng. Xem trước rồi xác nhận để tính lương.",
            ],
          ]),
    ],
  };
  return writeXlsx([main, guide], payrollStyle(fixed, days, hr));
}
export function downloadTemplate(c: Cycle, role: Role, days: number) {
  const bytes = templateFile(c, role, days);
  const url = URL.createObjectURL(
    new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download =
    "VinaKIN-" +
    (role === "hr" ? "Cong" : "Luong") +
    "-" +
    c.month +
    "-K" +
    c.seq +
    ".xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
const normalize = (s: string) => fold(s.trim()).replace(/\s+/g, "");
export function inputRows(
  table: string[][],
  c: Cycle,
  role: Role,
  days: number,
): Input[] {
  const [headers, ...rows] = table;
  check(
    headers?.length &&
      headers.length <= 21 &&
      rows.length &&
      rows.length <= 200,
    "Cần dòng tiêu đề và từ 1 đến 200 dòng nhân viên.",
  );
  const allowed = editable(role);
  check(allowed.length, "Vai trò không được nhập dữ liệu.");
  const keys = headers.map((s, i) => {
    const name = normalize(s);
    if (["manhanvien", "manv", "id", "ma"].includes(name)) return 0;
    const j = info.findIndex((f) => normalize(f) === name);
    if (j > 0 && (j !== 6 || role === "finance")) return j;
    const k = allowed.find((f) => [normalize(sources[f]), f].includes(name));
    check(
      k,
      "Cột " +
        (i + 1) +
        " không đúng mẫu của vai trò này. Tải mẫu Excel để kiểm tra.",
    );
    return k;
  });
  check(
    new Set(keys).size === keys.length,
    "Trùng cột. Mỗi trường chỉ được xuất hiện một lần.",
  );
  const codeIndex = keys.indexOf(0);
  check(
    codeIndex !== -1 && keys.some((k) => typeof k === "string"),
    "Cần Mã nhân viên và ít nhất một cột được nhập.",
  );
  const seen = new Set<string>();
  const lines: Input[] = [];
  rows.forEach((cells, i) => {
    const message = "Dòng " + (i + 2) + " · ";
    check(cells.length <= headers.length, message + "dư cột so với tiêu đề.");
    const id = cells[codeIndex]?.trim().toUpperCase();
    const old = c.inputs.find((x) => x.id === id);
    check(old && id, message + "thiếu mã hoặc mã không thuộc kỳ này.");
    check(!seen.has(id), message + "mã nhân viên đã có ở dòng trên.");
    seen.add(id);
    const fixed = prefix(c, old, days, role);
    const row = { ...old };
    let filled = false;
    keys.forEach((key, j) => {
      const value = (cells[j] ?? "").trim();
      if (typeof key === "number") {
        if (key === 0) return;
        const valid =
          key >= 5
            ? /^\d+([.,]\d{1,2})?$/.test(value) &&
              Number(value.replace(",", ".")) === Number(fixed[key])
            : fold(value) === fold(fixed[key]);
        check(valid, message + info[key] + " không khớp. Tải lại mẫu đúng kỳ.");
        return;
      }
      if (!value) return;
      const label = message + sources[key] + " · ";
      if (key === "days") {
        const n = Number(value.replace(",", "."));
        check(
          /^\d+([.,]\d{1,2})?$/.test(value) &&
            Number.isInteger(n * 4) &&
            n <= days,
          label + "nhập 0–" + days + " theo bước 0,25 ngày.",
        );
        row.days = n;
      } else {
        const grouped = /^\d{1,3}([., ])\d{3}(?:\1\d{3})*$/.test(value);
        const digits = grouped ? value.replace(/[., ]/g, "") : value;
        check(
          /^\d+$/.test(digits) &&
            input.shape[key].safeParse(Number(digits)).success,
          label + "cần số nguyên đồng từ 0 đến 99.999.999.999.",
        );
        row[key] = Number(digits);
      }
      filled = true;
    });
    if (filled) lines.push(row);
  });
  check(lines.length, "Chưa có ô dữ liệu được điền.");
  return lines;
}

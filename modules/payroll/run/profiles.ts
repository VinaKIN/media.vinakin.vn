import { type Employee, employee } from "./model";
import { check } from "./calculator";
import { fold } from "../logic/catalog";
const columns = {
  id: "Mã",
  name: "Họ tên",
  job: "Vị trí",
  unit: "Đơn vị",
  contract: "Hợp đồng",
  email: "Email mẫu",
  salary: "Lương cơ bản",
  base: "Lương đóng BH",
  target: "Chỉ tiêu",
  grade: "Bậc",
  dependents: "Người phụ thuộc",
  insured: "Đóng BH",
  active: "Đang làm",
  tax: "Thuế",
};
const keys = Object.keys(columns) as (keyof Employee)[];
export function profilesSheet(list: Employee[]) {
  return [
    Object.values(columns),
    ...list.map((person) =>
      keys.map((k) =>
        typeof person[k] === "boolean"
          ? person[k]
            ? "Có"
            : "Không"
          : String(person[k] ?? (k === "grade" ? 1 : "")),
      ),
    ),
  ];
}
export function profiles(table: string[][]) {
  const [headers, ...rows] = table;
  check(
    headers && rows.length && rows.length <= 200,
    "Cần tiêu đề và 1–200 nhân viên.",
  );
  const names = headers.map(fold);
  check(
    names.length === keys.length && new Set(names).size === keys.length,
    "Tiêu đề thiếu, dư hoặc trùng cột.",
  );
  const indices = keys.map((k) => names.indexOf(fold(columns[k])));
  check(
    indices.every((i) => i >= 0),
    "Dùng đúng tên cột trong mẫu hồ sơ.",
  );
  const seen = new Set<string>();
  return rows.map((row, i) => {
    const message = "Dòng " + (i + 2) + " · ";
    check(row.length === keys.length, message + "lệch cột.");
    const fields: Record<string, unknown> = {};
    keys.forEach((k, index) => {
      const v = row[indices[index]].trim();
      if (["salary", "base", "target", "grade", "dependents"].includes(k)) {
        check(
          /^\d+$/.test(v),
          message + columns[k] + " cần số nguyên không âm.",
        );
        fields[k] = Number(v);
      } else if (k === "insured" || k === "active") {
        check(
          ["co", "khong"].includes(fold(v)),
          message + columns[k] + " nhập Có hoặc Không.",
        );
        fields[k] = fold(v) === "co";
      } else fields[k] = k === "id" ? v.toUpperCase() : v;
    });
    const parsed = employee.safeParse(fields);
    check(
      parsed.success,
      message +
        "kiểm tra mã, họ tên, hợp đồng, bậc, thuế và email @example.test.",
    );
    check(!seen.has(parsed.data.id), message + "trùng " + parsed.data.id);
    seen.add(parsed.data.id);
    return parsed.data;
  });
}

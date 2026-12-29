import {
  type Cycle,
  type Book,
  type Result,
  type Role,
  type Action,
  type Input,
  input,
  sources,
} from "./model";
import { parseText } from "../../../shared/data/logic/sheet";
import { check, total } from "./calculator";
import { fold, type Catalog } from "../logic/catalog";
export type Desk = {
  book: Book;
  role: Role;
  catalog: Catalog;
  send: (a: Action, code?: string) => Promise<Book | undefined>;
  notice: (s: string) => void;
  home: string;
  busy: boolean;
};
export const money = (n: number) => n.toLocaleString("vi-VN");
export const columns = Object.keys(sources) as (keyof typeof sources)[];
export const units = [
  "VinaKIN",
  "Văn phòng",
  "Công trình",
  "Kho / Xưởng",
] as const;
export function closed(b: Book) {
  const locked = b.periods.filter((c) => !c.deleted && c.status === 5);
  const replaced = new Set(locked.map((c) => c.adjusts));
  return locked.filter((c) => !replaced.has(c.id) && c.report);
}
export function summary(rows: Result[]) {
  const sum = (f: (r: Result) => number) => total(rows.map(f));
  return {
    gross: sum((r) => r.gross),
    net: sum((r) => r.net),
    tax: sum((r) => r.tax),
    company: sum((r) => r.company),
    cost: sum((r) => r.company + r.gross),
    deduct: sum((r) => r.deduct),
    advance: sum((r) => r.input.advance),
    wage: sum((r) => r.wage),
    insurance: sum((r) => r.insurance),
  };
}
export function parseSheet(text: string, c: Cycle, role: Role) {
  const [headers, ...rows] = parseText(text);
  check(
    headers?.length &&
      headers.length <= 21 &&
      rows.length &&
      rows.length <= 200,
    "Cần tiêu đề và 1–200 dòng dữ liệu.",
  );
  check(
    rows.every((r) => r.length === headers.length),
    "Kiểm tra dòng lệch cột.",
  );
  const grid = { headers, rows };
  const names = grid.headers as string[];
  const normalize = (x: string) => fold(x).replaceAll(" ", "");
  const keys = names.map((n) =>
    ["ma", "manhanvien", "id", "manv"].includes(normalize(n))
      ? "id"
      : columns.find((k) => [k, normalize(sources[k])].includes(normalize(n))),
  );
  check(
    keys.length > 1 &&
      keys.includes("id") &&
      keys.every(
        (k) =>
          k &&
          (k === "id" ||
            (role === "hr"
              ? k === "days"
              : role === "finance" && k !== "days")),
      ),
    "Dùng mã nhân viên và các cột thuộc quyền nhập. Tải mẫu để xem tiêu đề.",
  );
  check(new Set(keys).size === keys.length, "Trùng cột.");
  const seen = new Set<string>();
  const lines: Input[] = (grid.rows as string[][]).map((cells, i) => {
    const id = cells[keys.indexOf("id")].trim().toUpperCase();
    const old = c.inputs.find((x) => x.id === id);
    check(
      old && !seen.has(id),
      "Dòng " + (i + 2) + " sai hoặc trùng mã nhân viên.",
    );
    seen.add(id);
    const row = { ...old };
    keys.forEach((k, j) => {
      if (!k || k === "id") return;
      const s = cells[j].trim();
      check(
        /^\d+([.,]\d{1,2})?$/.test(s),
        "Dòng " +
          (i + 2) +
          " · " +
          sources[k] +
          " phải là số, không có dấu phân cách hàng nghìn.",
      );
      row[k] = Number(s.replace(",", "."));
    });
    check(
      input.safeParse(row).success,
      "Dòng " + (i + 2) + " có công hoặc tiền sai định dạng.",
    );
    return row;
  });
  check(lines.length > 0, "Chưa có dòng dữ liệu.");
  return lines;
}
export function sheet(c: Cycle) {
  return [
    [
      "Mã",
      "Họ tên",
      "Đơn vị",
      "Công",
      "Thu nhập",
      "BH nhân viên",
      "Thuế",
      "Tổng trừ",
      "Tạm ứng",
      "Thực lĩnh",
      "BH công ty",
    ],
    ...c.rows.map((r) =>
      [
        r.employee.id,
        r.employee.name,
        r.employee.unit,
        r.input.days,
        r.gross,
        r.insurance,
        r.tax,
        r.deduct,
        r.input.advance,
        r.net,
        r.company,
      ].map(String),
    ),
  ];
}

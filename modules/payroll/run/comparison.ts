import type { Compared, Cycle, Result } from "./model";
import { check } from "./calculator";
import { fold } from "../logic/catalog";
export const metrics = {
  gross: "Thu nhập",
  insurance: "BH nhân viên",
  tax: "Thuế",
  deduct: "Tổng trừ",
  advance: "Tạm ứng",
  net: "Thực lĩnh",
};
const keys = Object.keys(metrics) as (keyof typeof metrics)[];
const headings = ["Tháng", "Kỳ", "Mã", "Họ tên", ...Object.values(metrics)];
export function original(r: Result): Compared {
  return {
    id: r.employee.id,
    gross: r.gross,
    insurance: r.insurance,
    tax: r.tax,
    deduct: r.deduct,
    advance: r.input.advance,
    net: r.net,
  };
}
export function comparisonSheet(c: Cycle, blank = false) {
  return [
    headings,
    ...c.rows.map((r) => {
      const values = original(r);
      return [
        c.month,
        String(c.seq),
        r.employee.id,
        r.employee.name,
        ...keys.map((k) => (blank ? "" : String(values[k]))),
      ];
    }),
  ];
}
export function compare(c: Cycle, lines: Compared[]) {
  check(
    c.rows.length > 0 && !c.rows.some((r) => r.issue),
    "Chưa có bảng lương hợp lệ.",
  );
  const map = new Map(lines.map((r) => [r.id, r]));
  check(lines.length === map.size, "Trùng mã nhân viên trong bảng đối chiếu.");
  check(
    c.rows.length === lines.length,
    "Danh sách phải đủ " + c.rows.length + " nhân viên trong kỳ.",
  );
  return c.rows.flatMap((r) => {
    const values = original(r),
      ref = map.get(values.id);
    check(ref, "Thiếu mã " + values.id + " trong bảng đối chiếu.");
    return keys
      .filter((k) => ref[k] !== values[k])
      .map((k) => ({
        key: values.id + "/" + k,
        id: values.id,
        name: r.employee.name,
        field: metrics[k],
        actual: values[k],
        expected: ref[k],
        delta: values[k] - ref[k],
      }));
  });
}
export function parseComparison(table: string[][], c: Cycle): Compared[] {
  const [header, ...rows] = table;
  check(
    header?.length && rows.length && rows.length <= 200,
    "Cần tiêu đề và 1–200 dòng dữ liệu.",
  );
  const normalized = header.map((h) => fold(h.trim()));
  check(new Set(normalized).size === header.length, "Trùng tên cột.");
  const indices = headings.map((name) => normalized.indexOf(fold(name)));
  check(
    indices.every((i) => i >= 0),
    "Dùng đủ cột theo mẫu đối chiếu.",
  );
  const lines = rows.map((row, i) => {
    check(row.length === header.length, "Dòng " + (i + 2) + " lệch cột.");
    const cells = indices.map((n) => row[n].trim());
    check(
      cells[0] === c.month && cells[1] === String(c.seq),
      "Sai tháng hoặc kỳ tại dòng " + (i + 2) + ".",
    );
    const id = cells[2].toUpperCase();
    check(
      c.staff.some((e) => e.id === id && fold(e.name) === fold(cells[3])),
      "Mã hoặc họ tên không khớp tại dòng " + (i + 2) + ".",
    );
    const obj: Compared = {
      id,
      gross: 0,
      insurance: 0,
      tax: 0,
      deduct: 0,
      advance: 0,
      net: 0,
    };
    keys.forEach((k, j) => {
      const v = cells[j + 4];
      check(
        /^\d{1,13}$/.test(v),
        "Dòng " +
          (i + 2) +
          " · " +
          metrics[k] +
          " cần số nguyên đồng, không dùng công thức hoặc dấu tách hàng nghìn.",
      );
      obj[k] = Number(v);
    });
    return obj;
  });
  compare(c, lines);
  return lines;
}

import { maxFile, readSheets, type Sheet as Plain } from "./sheet";

// Giữ số dòng gốc của tệp để báo lỗi đúng chỗ, kể cả khi tệp có dòng trống.
export type Sheet = Plain & { lines?: number[] };

export const importLimit = 5000;
export const importAccept = ".xlsx,.csv";
export const importHint = ".xlsx hoặc .csv UTF-8 · 10 MB · tối đa 5.000 dòng";
export function checkSize(sheets: Sheet[]) {
  const count = sheets.reduce((n, sheet) => n + Math.max(0, sheet.rows.length - 1), 0);
  if (!count) throw Error("Cần tiêu đề và ít nhất một dòng dữ liệu.");
  if (count > importLimit) throw Error("Tối đa 5.000 dòng mỗi lần. Hãy chia nhỏ tệp.");
  return count;
}
export async function readImport(file: Pick<File, "name" | "size" | "arrayBuffer">) {
  if (file.size > maxFile) throw Error("Tệp vượt 10 MB. Hãy chia nhỏ tệp.");
  if (/\.xls$/i.test(file.name)) throw Error("Tệp .xls cũ. Mở trong Excel và chọn Lưu dưới dạng .xlsx.");
  if (!/\.(xlsx|csv)$/i.test(file.name)) throw Error("Chỉ nhận .xlsx và .csv UTF-8.");
  const lines: number[][] = [];
  const sheets = (await readSheets(file.name, await file.arrayBuffer(), true, undefined, lines))
    .map((s, i): Sheet => ({ ...s, lines: lines[i] }))
    .filter((s) => s.rows.length && !/^(huong_dan|hướng dẫn)$/i.test(s.name));
  checkSize(sheets);
  return sheets;
}
export function shortSheet(sheet: Sheet, indexes: number[]): Sheet {
  return { ...sheet, rows: sheet.rows.map((row) => indexes.map((i) => row[i] ?? "")) };
}
export type ChoiceField = { key: string; label: string; required?: boolean };
export function mappingProblem(fields: ChoiceField[], mapping: string[]) {
  const keys = mapping.filter(Boolean);
  if (new Set(keys).size !== keys.length)
    return "Có hai cột ghép cùng một trường. Hãy chọn lại hoặc bỏ qua một cột.";
  const missing = fields.filter((f) => f.required && !keys.includes(f.key));
  if (missing.length) return "Cần ghép " + missing.map((f) => f.label).join(", ") + ".";
  if (!keys.length || keys.some((k) => !fields.some((f) => f.key === k)))
    return "Kiểm tra lại các cột đã ghép.";
  return "";
}
export function mappedSheet(sheet: Sheet, fields: ChoiceField[], mapping: string[]): Sheet {
  const problem = mappingProblem(fields, mapping);
  if (problem) throw Error(problem);
  const indexes = mapping.flatMap((f, i) => (f ? [i] : []));
  const result = shortSheet(sheet, indexes);
  result.rows[0] = indexes.map((i) => fields.find((f) => f.key === mapping[i])!.label);
  return result;
}
export function mappedKeys(header: string[], byField: Record<string, number>) {
  return header.map((_, i) => Object.keys(byField).find((k) => byField[k] === i) ?? "");
}
export function byKey(map: string[]) {
  return Object.fromEntries(map.flatMap((f, i) => (f ? [[f, i]] : []))) as Record<string, number>;
}
// Remember only column labels and field keys. Never retain the file name, cell examples or uploaded rows.
const prefix = "vk.import.columns.v2.";
export function rememberColumns(kind: string, header: string[], map: string[]) {
  try {
    localStorage.setItem(prefix + kind, JSON.stringify({ header, map }));
  } catch {
    /* storage is optional */
  }
}
export function recallColumns<T extends string>(
  kind: string,
  header: string[],
  fallback: T[],
  valid: readonly string[],
) {
  try {
    const d = JSON.parse(localStorage.getItem(prefix + kind) ?? "null");
    if (
      d &&
      JSON.stringify(d.header) === JSON.stringify(header) &&
      Array.isArray(d.map) &&
      d.map.length === header.length &&
      d.map.every((v: unknown) => typeof v === "string" && (!v || valid.includes(v)))
    )
      return d.map as T[];
  } catch {
    /* unknown or unavailable settings */
  }
  return fallback;
}
export type ReportLine = {
  line: string;
  code: string;
  status: string;
  reason: string;
  group: "ok" | "duplicate" | "error" | "skip";
};
export function importReport(id: string, source: string, items: ReportLine[], confirmed = true): Sheet[] {
  const table = ["Dòng gốc", "Mã trong tệp", "Phân loại", "Đối chiếu"];
  const render = (r: ReportLine) => [r.line, r.code, r.status, r.reason];
  const selected = (group: ReportLine["group"]) => items.filter((x) => x.group === group);
  return [
    {
      name: "Tổng hợp",
      rows: [
        ["Mã lượt nhập", id],
        ["Nguồn", source],
        ["Đã kiểm tra", String(items.length)],
        [confirmed ? "Đã ghi" : "Hợp lệ, chưa ghi", String(selected("ok").length)],
        ["Trùng và nghi trùng", String(selected("duplicate").length)],
        ["Lỗi cần sửa", String(selected("error").length)],
        ["Giữ nguyên", String(selected("skip").length)],
        table,
        ...items.map(render),
      ],
    },
    { name: "Trùng và nghi trùng", rows: [table, ...selected("duplicate").map(render)] },
    { name: "Lỗi cần sửa", rows: [table, ...selected("error").map(render)] },
  ];
}

import { type Sheet } from "../../../shared/data/logic/sheet";
import {
  type Source,
  type Pack,
  sources,
  sourceLabels,
  matchKey,
  checkPack,
} from "./scenario";
import { check } from "../run/calculator";
const fields: Record<Source, Record<string, string>> = {
  staff: {
    id: "Mã NV",
    name: "Họ tên",
    unit: "Đơn vị",
    job: "Vị trí",
    salary: "Lương cơ bản",
    base: "Lương đóng BH",
  },
  time: {
    id: "Mã NV",
    lot: "Mã lô",
    month: "Mã kỳ",
    standard: "Theo lịch",
    days: "Công",
    locked: "Đã khóa",
  },
  sales: {
    id: "Mã NV",
    order: "Mã đơn",
    brand: "Thương hiệu",
    group: "Nhóm khách",
    net: "Trước VAT",
    gross: "Phải thu",
    delivered: "Giao đủ",
    approved: "Đã duyệt",
    cancel: "Hủy đơn",
    paidOut: "Đã trả hoa hồng",
    share: "Tỷ lệ chia (%)",
    sharedApproved: "Duyệt chia",
  },
  receipts: {
    ref: "Mã phiếu thu",
    order: "Mã đơn",
    value: "Số tiền",
    confirmed: "Kế toán xác nhận",
  },
  tasks: {
    id: "Mã NV",
    work: "Mã việc",
    origin: "Việc gốc",
    points: "Điểm",
    approved: "Đã duyệt",
    extra: "Phát sinh",
  },
};
const aliases: Record<string, string[]> = {
  id: ["Mã nhân viên", "Mã", "Employee ID", "Ma NS"],
  name: ["Tên nhân viên"],
  job: ["Chức danh"],
  days: ["Ngày công", "Số ngày công"],
  standard: ["Công chuẩn"],
  order: ["Số đơn", "Mã đơn hàng"],
  ref: ["Chứng từ"],
  value: ["Đã thu"],
  month: ["Tháng", "Kỳ lương"],
  points: ["Điểm KPI"],
};
const numberKeys = [
  "salary",
  "base",
  "days",
  "standard",
  "points",
  "net",
  "gross",
  "paidOut",
  "share",
  "value",
];
const flags = [
  "locked",
  "delivered",
  "approved",
  "sharedApproved",
  "confirmed",
  "extra",
];
export const sourceIds = Object.keys(fields) as Source[];
export function sourceBook(pack: Pack): Sheet[] {
  return sourceIds.map((key) => ({
    name: sourceLabels[key],
    rows: [
      Object.values(fields[key]),
      ...pack[key].map((item) =>
        Object.keys(fields[key]).map((k) => {
          const v = (item as Record<string, unknown>)[k];
          return typeof v === "boolean" ? (v ? "Có" : "Không") : String(v);
        }),
      ),
    ],
  }));
}
export function detect(header: string[], key: Source) {
  const names = header.map(matchKey);
  return Object.entries(fields[key]).map(([k, v]) => {
    const matches = [k, v, ...(aliases[k] ?? [])].map(matchKey);
    return names.findIndex((n) => matches.includes(n));
  });
}
export function guess(header: string[]) {
  const score = (key: Source) =>
    detect(header, key).filter((i) => i >= 0).length /
    Object.keys(fields[key]).length;
  return [...sourceIds].sort((a, b) => score(b) - score(a))[0];
}
export const fieldLabels = (key: Source) => Object.values(fields[key]);
export function prepare(
  table: string[][],
  key: Source,
  mapping: number[],
  confirmedLot = false,
) {
  check(
    table.length > 1 &&
      table.length <= 501 &&
      table[0].length > 0 &&
      table[0].length <= 45,
    "Cần tiêu đề và tối đa 500 dòng, 45 cột.",
  );
  const columns = Object.keys(fields[key]);
  const mapped = mapping.filter((x) => x >= 0);
  check(
    columns.length === mapping.length && new Set(mapped).size === mapped.length,
    "Một cột chỉ được ghép một lần.",
  );
  const values: unknown[] = [];
  const issues = new Map<number, string>();
  const seen = new Map<string, number>();
  table.slice(1).forEach((row, i) => {
    const data: Record<string, unknown> = {};
    columns.forEach((k, j) => {
      const s = (row[mapping[j]] ?? "").trim();
      if (k === "locked" && mapping[j] === -1 && key === "time") {
        data[k] = confirmedLot;
        return;
      }
      if (flags.includes(k)) {
        const word = matchKey(s);
        data[k] = ["co", "1", "true", "yes"].includes(word)
          ? true
          : ["khong", "0", "false", "no"].includes(word)
            ? false
            : null;
      } else if (numberKeys.includes(k))
        data[k] =
          /^\d+$/.test(s) || (k === "days" && /^\d+[,.]\d{1,2}$/.test(s))
            ? Number(s.replace(",", "."))
            : null;
      else data[k] = s;
    });
    const checked = sources[key].safeParse(data);
    if (!checked.success) {
      issues.set(
        i + 1,
        "Kiểm tra " +
          [
            ...new Set(
              checked.error.issues.map(
                (m) => fields[key][String(m.path[0])] ?? "các cột",
              ),
            ),
          ].join(", "),
      );
      return;
    }
    const v = checked.data;
    if ("days" in v && v.days > v.standard)
      issues.set(i + 1, "Số công vượt công chuẩn");
    if ("gross" in v && v.net > v.gross)
      issues.set(i + 1, "Tiền trước VAT vượt phải thu");
    const id =
      "work" in v
        ? v.work
        : "ref" in v
          ? v.ref
          : "order" in v
            ? v.order + "|" + v.id
            : v.id;
    const first = seen.get(id);
    if (first) {
      issues.set(first, "Trùng với dòng " + (i + 2));
      issues.set(i + 1, "Trùng với dòng " + (first + 1));
    }
    seen.set(id, i + 1);
    values.push(v);
  });
  return { values, issues };
}
export function combine(
  current: Pack,
  key: Source,
  rows: string[][],
  mapping: number[],
  confirmedLot = false,
) {
  const { values, issues } = prepare(rows, key, mapping, confirmedLot);
  check(!issues.size, "Sửa hết dòng lỗi trước khi dùng.");
  const next = { ...current, [key]: values };
  checkPack(next);
  return next;
}
export function importPack(sheets: Sheet[]) {
  const pack: Record<string, unknown> = {};
  for (const key of sourceIds) {
    const sheet = sheets.find(
      (s) => matchKey(s.name) === matchKey(sourceLabels[key]),
    );
    check(sheet?.rows.length, "Thiếu trang " + sourceLabels[key]);
    const { values, issues } = prepare(
      sheet.rows,
      key,
      detect(sheet.rows[0], key),
    );
    check(
      !issues.size,
      sourceLabels[key] + " có dòng lỗi. Chọn trang để sửa trước.",
    );
    pack[key] = values;
  }
  const parsed = Object.fromEntries(
    sourceIds.map((k) => [k, sources[k].array().parse(pack[k])]),
  ) as Pack;
  checkPack(parsed);
  return parsed;
}

// Lập kế hoạch nhập khách hiện có. Hàm thuần: không ghi, không in. Bước ghi ở importer.ts.
import { createHash } from "node:crypto";
import { z } from "zod";
import { normalizePhone, purposes, type Purpose } from "./contract";
import { parseTable } from "./csv";

export const importColumns = ["ma_khach", "ten", "dien_thoai", "email", "tinh", "nguon"] as const;
// Đúng bằng giới hạn cột của crm.customer_profiles, để dòng quá dài bị nêu tên ngay ở bước chạy thử.
const limits = { ma_khach: 80, ten: 160, dien_thoai: 60, email: 254, tinh: 80, nguon: 120 } as const;

export type Holder = { actor: string; team: string };
export type ImportRow = {
  code: string;
  name: string;
  phone: string;
  /** Số đã chuẩn hóa, dùng để tìm trùng. */
  phoneKey: string;
  email: string;
  province: string;
  source: string;
  holder?: Holder;
  /** Vắng mặt nghĩa là "chưa có". */
  consent?: { purpose: Purpose; at: string; source: string };
};
/** Những gì chỉ biết khi đã nối cơ sở dữ liệu. */
export type Known = {
  tenant: string;
  phones: ReadonlySet<string>;
  /** Tên hiển thị của nhân viên. Tên trùng nhau thì không có ở đây. */
  holders: ReadonlyMap<string, Holder>;
};
type Reason = "no_code" | "no_name" | "duplicate_code" | "too_long" | "bad_text" | "bad_phone";

// Một ô có thể ghi nhiều số. Ô gốc được giữ nguyên, số đầu tiên dùng để tìm trùng.
const phonesIn = (cell: string) =>
  cell
    .split(/[;,/|\n]+/)
    .map(normalizePhone)
    .filter(Boolean);
// Số điện thoại quốc tế dài nhất có 15 chữ số.
const maxPhone = 16;

// Chỉ nhận ngày ISO. "02/01/2026" có hai cách hiểu nên không đoán.
const moment = z.union([
  z.iso.date().transform((d) => new Date(d + "T00:00:00+07:00")),
  z.iso.datetime({ offset: true }).transform((d) => new Date(d)),
]);

export function planImport(
  bytes: Uint8Array,
  existingCodes: ReadonlySet<string>,
  expect?: number,
  known?: Known,
  now = new Date(),
) {
  const rows = parseTable(bytes, importColumns);
  if (expect !== undefined && rows.length !== expect)
    throw Error(`row_count: đọc ${rows.length}, chờ ${expect}`);

  const seen = new Map<string, number>();
  for (const r of rows) seen.set(r.ma_khach, (seen.get(r.ma_khach) ?? 0) + 1);

  const create: ImportRow[] = [];
  const match: string[] = [];
  // Báo cáo chỉ nêu số dòng và mã khách, không nêu tên hay số điện thoại.
  const reject: { row: number; code: string; reason: Reason }[] = [];
  const phones = new Map<string, number[]>();
  const paddedCodes: number[] = [];
  const manyPhoneRows: number[] = [];
  const phoneInCrmRows: number[] = [];
  const unknownHolderRows: number[] = [];
  const consentIncompleteRows: number[] = [];

  rows.forEach((r, i) => {
    const row = i + 2;
    const code = r.ma_khach;
    const reason: Reason | null = !code.trim()
      ? "no_code"
      : seen.get(code)! > 1
        ? "duplicate_code"
        : !r.ten.trim()
          ? "no_name"
          : importColumns.some((c) => r[c].length > limits[c])
            ? "too_long"
            : Object.values(r).some((v) => v.includes("\0"))
              ? "bad_text"
              : phonesIn(r.dien_thoai).some((p) => p.length > maxPhone)
                ? "bad_phone"
                : null;
    if (reason) return void reject.push({ row, code: code.slice(0, 80), reason });
    if (code !== code.trim()) paddedCodes.push(row);
    const [phone = "", ...more] = phonesIn(r.dien_thoai);
    if (more.length) manyPhoneRows.push(row);
    if (phone) phones.set(phone, [...(phones.get(phone) ?? []), row]);
    if (existingCodes.has(code)) return void match.push(code);

    if (phone && known?.phones.has(phone)) phoneInCrmRows.push(row);
    const label = r.phu_trach?.trim(),
      holder = label ? known?.holders.get(label) : undefined;
    if (label && known && !holder) unknownHolderRows.push(row);
    const purpose = purposes.find((p) => p === r.dong_y_muc_dich),
      at = moment.safeParse(r.dong_y_luc).data,
      from = r.dong_y_nguon?.trim();
    const agreed = purpose && at && at <= now && from && from.length <= 500;
    if (!agreed && (r.dong_y_muc_dich || r.dong_y_luc || r.dong_y_nguon)) consentIncompleteRows.push(row);
    create.push({
      code,
      name: r.ten,
      phone: r.dien_thoai,
      phoneKey: phone,
      email: r.email,
      province: r.tinh,
      source: r.nguon,
      ...(holder && { holder }),
      ...(agreed && { consent: { purpose, at: at.toISOString(), source: from } }),
    });
  });

  const fileHash = createHash("sha256").update(bytes).digest("hex");
  // Mã xác nhận gắn với nội dung file, kết quả chạy thử và nơi sẽ ghi.
  const confirm = createHash("sha256")
    .update(
      JSON.stringify([
        fileHash,
        create.map((r) => [r.code, r.holder?.actor ?? null]),
        match,
        reject,
        known?.tenant ?? null,
      ]),
    )
    .digest("hex")
    .slice(0, 12);

  return {
    read: rows.length,
    create,
    match,
    reject,
    samePhoneRows: [...phones.values()].filter((list) => list.length > 1),
    manyPhoneRows,
    phoneInCrmRows,
    unknownHolderRows,
    consentIncompleteRows,
    paddedCodeRows: paddedCodes,
    fileHash,
    confirm,
  };
}
export type ImportPlan = ReturnType<typeof planImport>;

/** Báo cáo in ra màn hình: chỉ có số đếm, số dòng và mã khách. */
export const importReport = (plan: ImportPlan) => ({
  read: plan.read,
  create: plan.create.length,
  match: plan.match.length,
  reject: plan.reject,
  samePhoneRows: plan.samePhoneRows,
  manyPhoneRows: plan.manyPhoneRows,
  phoneInCrmRows: plan.phoneInCrmRows,
  unknownHolderRows: plan.unknownHolderRows,
  consentIncompleteRows: plan.consentIncompleteRows,
  withConsent: plan.create.filter((r) => r.consent).length,
  paddedCodeRows: plan.paddedCodeRows,
  confirm: plan.confirm,
});

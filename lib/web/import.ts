// Lập kế hoạch nhập khách hiện có. Chỉ đọc; bước ghi vào PostgreSQL chờ migration 010.
import { createHash } from "node:crypto";
import { normalizePhone, purposes, type Purpose } from "./contract";
import { parseTable } from "./csv";

export const importColumns = ["ma_khach", "ten", "dien_thoai", "email", "tinh", "nguon"] as const;

export type ImportRow = {
  code: string;
  name: string;
  phone: string;
  email: string;
  province: string;
  source: string;
  /** Vắng mặt nghĩa là "chưa có". */
  consent?: { purpose: Purpose; at: string; source: string };
};

export function planImport(bytes: Uint8Array, existingCodes: ReadonlySet<string>, expect?: number) {
  const rows = parseTable(bytes, importColumns);
  if (expect !== undefined && rows.length !== expect)
    throw Error(`row_count: đọc ${rows.length}, chờ ${expect}`);

  const seen = new Map<string, number>();
  for (const r of rows) seen.set(r.ma_khach, (seen.get(r.ma_khach) ?? 0) + 1);

  const create: ImportRow[] = [];
  const match: string[] = [];
  // Báo cáo chỉ nêu số dòng và mã khách, không nêu tên hay số điện thoại.
  const reject: { row: number; code: string; reason: "no_code" | "no_name" | "duplicate_code" }[] = [];
  const phones = new Map<string, number[]>();
  const paddedCodes: number[] = [];

  rows.forEach((r, i) => {
    const row = i + 2;
    const code = r.ma_khach;
    const reason = !code.trim()
      ? ("no_code" as const)
      : seen.get(code)! > 1
        ? ("duplicate_code" as const)
        : !r.ten.trim()
          ? ("no_name" as const)
          : null;
    if (reason) return void reject.push({ row, code, reason });
    if (code !== code.trim()) paddedCodes.push(row);
    const phone = normalizePhone(r.dien_thoai);
    if (phone) phones.set(phone, [...(phones.get(phone) ?? []), row]);
    if (existingCodes.has(code)) return void match.push(code);

    const purpose = purposes.find((p) => p === r.dong_y_muc_dich);
    create.push({
      code,
      name: r.ten,
      phone: r.dien_thoai,
      email: r.email,
      province: r.tinh,
      source: r.nguon,
      ...(purpose && !Number.isNaN(Date.parse(r.dong_y_luc ?? "")) && r.dong_y_nguon?.trim()
        ? { consent: { purpose, at: r.dong_y_luc, source: r.dong_y_nguon } }
        : {}),
    });
  });

  const fileHash = createHash("sha256").update(bytes).digest("hex");
  // Mã xác nhận gắn với nội dung file và kết quả chạy thử.
  const confirm = createHash("sha256")
    .update(JSON.stringify([fileHash, create.map((r) => r.code), match, reject]))
    .digest("hex")
    .slice(0, 12);

  return {
    read: rows.length,
    create,
    match,
    reject,
    samePhoneRows: [...phones.values()].filter((list) => list.length > 1),
    paddedCodeRows: paddedCodes,
    fileHash,
    confirm,
  };
}

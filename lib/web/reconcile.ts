// Đối chiếu hồ sơ CRM với CSV tải từ Drive. Chỉ báo lệch, không sửa dữ liệu.
import { parseTable } from "./csv";

export const reconcileColumns = ["ma_ho_so", "phien_ban", "trang_thai", "gia_tri", "thoi_diem"] as const;

function byCode(bytes: Uint8Array) {
  const out = new Map<string, Record<string, string>>();
  for (const row of parseTable(bytes, reconcileColumns)) {
    // Một file chỉ thuộc một nguồn; mã lặp là lỗi của file.
    if (out.has(row.ma_ho_so)) throw Error("duplicate_dossier_code");
    out.set(row.ma_ho_so, row);
  }
  return out;
}

export function reconcile(crmCsv: Uint8Array, driveCsv: Uint8Array) {
  const crm = byCode(crmCsv);
  const drive = byCode(driveCsv);
  const both = [...crm.keys()].filter((code) => drive.has(code));
  return {
    missingInCrm: [...drive.keys()].filter((code) => !crm.has(code)),
    missingInDrive: [...crm.keys()].filter((code) => !drive.has(code)),
    stageDiff: both.filter((c) => crm.get(c)!.trang_thai !== drive.get(c)!.trang_thai),
    valueDiff: both.filter((c) => crm.get(c)!.gia_tri !== drive.get(c)!.gia_tri),
  };
}

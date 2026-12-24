// Đối chiếu hồ sơ CRM với CSV tải từ Drive. Chỉ báo lệch, không sửa dữ liệu.
import type { PoolClient } from "pg";
import type { Source } from "./contract";
import { parseTable } from "./csv";
import { mapStage } from "./rules";

export const reconcileColumns = ["ma_ho_so", "phien_ban", "trang_thai", "gia_tri", "thoi_diem"] as const;

/** stages: các cách viết được coi là cùng một giai đoạn. */
type Dossier = { stages: string[]; value: string };
const spell = (stage: string) => mapStage(stage) ?? stage;

function byCode(bytes: Uint8Array) {
  const out = new Map<string, Dossier>();
  for (const row of parseTable(bytes, reconcileColumns)) {
    // Một file chỉ thuộc một nguồn; mã lặp là lỗi của file.
    if (out.has(row.ma_ho_so)) throw Error("duplicate_dossier_code");
    out.set(row.ma_ho_so, { stages: [spell(row.trang_thai)], value: row.gia_tri });
  }
  return out;
}

function compare(crm: ReadonlyMap<string, Dossier>, drive: ReadonlyMap<string, Dossier>) {
  const both = [...crm.keys()].filter((code) => drive.has(code));
  return {
    missingInCrm: [...drive.keys()].filter((code) => !crm.has(code)),
    missingInDrive: [...crm.keys()].filter((code) => !drive.has(code)),
    stageDiff: both.filter((c) => !crm.get(c)!.stages.includes(drive.get(c)!.stages[0])),
    valueDiff: both.filter((c) => crm.get(c)!.value !== drive.get(c)!.value),
  };
}
export const reconcile = (crmCsv: Uint8Array, driveCsv: Uint8Array) => compare(byCode(crmCsv), byCode(driveCsv));

/** So với hồ sơ đang có trong CRM. Chỉ Giám đốc thấy đủ mọi hồ sơ nên chỉ Giám đốc đối chiếu được. */
export async function reconcileStored(
  db: Pick<PoolClient, "query">,
  m: { tenant: string; position: string },
  source: Source,
  driveCsv: Uint8Array,
) {
  const drive = byCode(driveCsv);
  // Thiếu quyền xem đại lý hoặc khách thì hồ sơ đã gắn bị ẩn, và sẽ bị báo nhầm là thiếu.
  const right = await db.query(
    "select crm.web_right('dossier','read') and crm.web_right('dealer','read') and crm.has_op('customer','read') ok",
  );
  if (m.position !== "director" || right.rows[0].ok !== true) throw Error("Denied");
  const { rows } = await db.query<{ code: string; raw: string; stage: string | null; value: string | null }>(
    "select dossier_code code,stage_raw raw,stage,est_value_vnd::text \"value\" from crm.web_dossiers where tenant=$1 and source=$2 order by ordinal",
    [m.tenant, source],
  );
  return compare(
    new Map(
      rows.map((r) => [
        r.code,
        { stages: [spell(r.raw), ...(r.stage ? [r.stage] : [])], value: r.value ?? "" },
      ]),
    ),
    drive,
  );
}

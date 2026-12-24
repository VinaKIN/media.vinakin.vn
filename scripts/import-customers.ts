// Nhập khách hiện có. Không in tên, điện thoại, email. Hướng dẫn: docs/NHAP_KHACH_VA_LUU_GIU.md
//   Chạy thử: npx --no-install tsx scripts/import-customers.ts <file.csv> [--expect 3183]
//   Ghi:      thêm --confirm <mã của lần chạy thử>, cần CRM_IMPORT=enabled và phiên của người có quyền.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { importReport, planImport } from "../lib/web/import";
import { commitImport, previewImport } from "../lib/web/importer";
import { asOperator, explainFailure, operatorConfig } from "../lib/web/operator";

const stop = (text: string, status = 1): never => {
  console.error(text);
  process.exit(status);
};
const usage = "Cách dùng: import-customers <file.csv> [--expect SỐ_DÒNG] [--confirm MÃ_XÁC_NHẬN]";

function options() {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { expect: { type: "string" }, confirm: { type: "string" } },
    });
    if (
      positionals.length !== 1 ||
      !/^\d+$/.test(values.expect ?? "0") ||
      !/^[0-9a-f]{12}$/.test(values.confirm ?? "0".repeat(12))
    )
      return stop(usage, 2);
    return { file: positionals[0], confirm: values.confirm, expect: values.expect ? Number(values.expect) : undefined };
  } catch {
    return stop(usage, 2);
  }
}
const print = (data: object) => console.log(JSON.stringify(data, null, 2));

async function run() {
  const { file, confirm, expect } = options();
  let bytes: Buffer;
  try {
    bytes = readFileSync(file);
  } catch {
    return stop("Không đọc được file.");
  }
  const config = operatorConfig(process.env);
  if (confirm && (!config || process.env.CRM_IMPORT !== "enabled"))
    return stop("Bước ghi đang tắt: cần CRM_IMPORT=enabled và đủ cấu hình phiên. Chưa ghi gì.");
  try {
    if (!config)
      return print({
        ...importReport(planImport(bytes, new Set(), expect)),
        confirm: null,
        note: "Chạy thử, không ghi. Chưa nối cơ sở dữ liệu nên chưa đối chiếu và chưa có mã xác nhận.",
      });
    if (!confirm)
      return print({
        ...importReport(await asOperator(config, (db, m) => previewImport(db, m.tenant, bytes, expect))),
        note: "Chạy thử, không ghi. Kiểm tra các dòng nêu trên rồi chạy lại với --confirm.",
      });
    const { plan, batch } = await asOperator(config, (db, m) =>
      commitImport(db, m.tenant, bytes, confirm, expect),
    );
    print({
      ...importReport(plan),
      batch,
      note: batch ? "Đã ghi xong." : "Mọi dòng đã có trong CRM. Không ghi gì.",
    });
  } catch (error) {
    const encoding = (error as { code?: unknown }).code === "ERR_ENCODING_INVALID_ENCODED_DATA";
    stop(encoding ? "File không phải CSV UTF-8. Chưa ghi gì." : explainFailure(error));
  }
}
void run();

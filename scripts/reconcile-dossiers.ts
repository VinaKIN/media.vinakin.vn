// Đối chiếu hồ sơ đại lý với CSV do người có quyền tải từ Drive. Chỉ đọc, mỗi lần một nguồn.
//   Với CRM đang chạy: npx --no-install tsx scripts/reconcile-dossiers.ts <gertio|romadio> <drive.csv>
//   Với hai file:      npx --no-install tsx scripts/reconcile-dossiers.ts <crm.csv> <drive.csv>
import { readFileSync } from "node:fs";
import { sources } from "../lib/web/contract";
import { asOperator, explainFailure, operatorConfig } from "../lib/web/operator";
import { reconcile, reconcileStored } from "../lib/web/reconcile";

async function run() {
  const [crm, drive, ...rest] = process.argv.slice(2);
  if (!crm || !drive || rest.length) {
    console.error("Cách dùng: reconcile-dossiers <gertio|romadio|crm.csv> <drive.csv>");
    process.exit(2);
  }
  const source = sources.find((s) => s === crm);
  const config = operatorConfig(process.env);
  if (source && !config) {
    console.error("Chưa cấu hình phiên nên không đọc được CRM.");
    process.exit(1);
  }
  try {
    const file = readFileSync(drive);
    const result =
      source && config
        ? await asOperator(config, (db, m) => reconcileStored(db, m, source, file))
        : reconcile(readFileSync(crm), file);
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    const known = (error as { code?: unknown } | null)?.code || (error instanceof Error && error.message === "Denied");
    console.error(
      source && known && !String((error as { code?: unknown }).code ?? "").startsWith("ENO")
        ? explainFailure(error)
        : "Không đọc được file. Cần CSV UTF-8 đủ 5 cột, mã hồ sơ không lặp.",
    );
    process.exit(1);
  }
}
void run();

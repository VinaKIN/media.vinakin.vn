// npx --no-install tsx scripts/reconcile-dossiers.ts <crm.csv> <drive.csv>   (mỗi lần một nguồn)
import { readFileSync } from "node:fs";
import { reconcile } from "../lib/web/reconcile";

const [crm, drive] = process.argv.slice(2);
if (!crm || !drive) {
  console.error("Cách dùng: reconcile-dossiers <crm.csv> <drive.csv>");
  process.exit(2);
}
try {
  console.log(JSON.stringify(reconcile(readFileSync(crm), readFileSync(drive)), null, 2));
} catch {
  console.error("Không đọc được file. Cần CSV UTF-8 đủ 5 cột, mã hồ sơ không lặp.");
  process.exit(1);
}

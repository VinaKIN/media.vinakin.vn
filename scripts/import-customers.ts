// Chạy thử nhập khách: npx --no-install tsx scripts/import-customers.ts <file.csv> [--expect 3183]
// Chưa có bước ghi. Không in tên, điện thoại, email.
import { readFileSync } from "node:fs";
import { planImport } from "../lib/web/import";

const [file, flag, value, ...rest] = process.argv.slice(2);
if (!file || (flag && (flag !== "--expect" || !/^\d+$/.test(value ?? ""))) || rest.length) {
  console.error("Cách dùng: import-customers <file.csv> [--expect SỐ_DÒNG]");
  process.exit(2);
}
try {
  // Chưa nối cơ sở dữ liệu nên chưa biết mã nào đã có.
  const plan = planImport(readFileSync(file), new Set(), flag ? Number(value) : undefined);
  console.log(
    JSON.stringify(
      {
        read: plan.read,
        create: plan.create.length,
        match: plan.match.length,
        reject: plan.reject,
        samePhoneRows: plan.samePhoneRows,
        paddedCodeRows: plan.paddedCodeRows,
        confirm: plan.confirm,
        note: "Chạy thử, không ghi. Chưa đối chiếu với cơ sở dữ liệu.",
      },
      null,
      2,
    ),
  );
} catch (error) {
  const message = error instanceof Error ? error.message : "";
  console.error(/^(csv_|row_count)/.test(message) ? message : "Không đọc được file.");
  process.exit(1);
}

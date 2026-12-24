// Lệnh chạy trên máy chủ vẫn dùng phiên thật của một người, đi qua đúng lớp quyền và nhật ký như màn hình.
import { createRemoteJWKSet, type JWTVerifyGetKey } from "jose";
import { Pool, type PoolClient } from "pg";
import { z } from "zod";
import { authenticate, transaction, type Membership } from "../crm/security";

const shape = z.object({
  CRM_OPERATOR_TOKEN: z.string().min(1),
  CRM_OPERATOR_CERT_HASH: z.string().min(40),
  CRM_ISSUER: z.url().startsWith("https://"),
  CRM_AUDIENCE: z.string().min(1),
  CRM_JWKS: z.url().startsWith("https://"),
  CRM_DATABASE_URL: z.string().min(1),
});
export type OperatorConfig = z.infer<typeof shape>;
/** Thiếu bất kỳ biến nào thì coi như chưa cấu hình. */
export const operatorConfig = (env: Record<string, string | undefined>) => shape.safeParse(env).data ?? null;

export async function asOperator<T>(
  config: OperatorConfig,
  work: (db: PoolClient, m: Membership) => Promise<T>,
  keys: JWTVerifyGetKey = createRemoteJWKSet(new URL(config.CRM_JWKS)),
) {
  const identity = await authenticate(
    config.CRM_OPERATOR_TOKEN,
    config.CRM_OPERATOR_CERT_HASH,
    config.CRM_ISSUER,
    config.CRM_AUDIENCE,
    keys,
  );
  const pool = new Pool({
    connectionString: config.CRM_DATABASE_URL,
    max: 1,
    connectionTimeoutMillis: 5000,
  }).on("error", () => undefined);
  try {
    return await transaction(pool, identity, async (db, m) => {
      const role = await db.query(
        "select current_user='crm_runtime' and not rolsuper and not rolbypassrls ok from pg_roles where rolname=session_user",
      );
      if (!role.rows[0]?.ok) throw Error("Unsafe database role");
      return work(db, m);
    });
  } finally {
    await pool.end();
  }
}

/** Câu báo lỗi cho người chạy lệnh. Không lặp lại nội dung lỗi của cơ sở dữ liệu vì có thể chứa dữ liệu khách. */
export function explainFailure(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const code = String((error as { code?: unknown } | null)?.code ?? "");
  if (/^(csv_|row_count)/.test(message)) return message;
  if (message === "import_confirm")
    return "Mã xác nhận không khớp: file hoặc dữ liệu trong CRM đã đổi. Chạy thử lại để lấy mã mới. Chưa ghi gì.";
  if (code === "42501" || message === "Denied" || message === "Unsafe database role")
    return "Phiên này không có quyền làm việc này. Chưa ghi gì.";
  if (message === "Unauthorized" || message === "Reauthentication required" || code.startsWith("ERR_J"))
    return "Phiên không hợp lệ hoặc đã hết hạn. Đăng nhập lại để lấy phiên mới. Chưa ghi gì.";
  // Lỗi do câu lệnh: cả giao dịch đã hủy. Mất kết nối thì chưa chắc.
  if (/^[0-9A-Z]{5}$/.test(code) && !/^(08|57)/.test(code))
    return "Cơ sở dữ liệu từ chối. Cả lần chạy đã hủy, chưa ghi dòng nào.";
  return "Chưa xác nhận được kết quả. Chạy thử lại: nếu đã ghi xong, các dòng sẽ báo khớp.";
}

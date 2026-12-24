// Nối đầu nhận với PostgreSQL và Redis. Mặc định tắt: thiếu bất kỳ biến nào thì trả 503.
import { Pool } from "pg";
import { createClient } from "redis";
import { rate } from "../crm/guard";
import { receive, type IntakeDeps } from "./intake";
import { intakeKeys } from "./signature";
import { postgresStore } from "./store";

const off: IntakeDeps = {
  keys: null,
  store: { accept: () => Promise.reject(Error("off")) },
  allow: async () => false,
};
const openPool = (connectionString: string) =>
  new Pool({
    connectionString,
    max: 4,
    connectionTimeoutMillis: 3000,
    statement_timeout: 8000,
    options: "-c role=crm_intake",
  }).on("error", () => console.warn("crm.intake_db_unavailable"));
const openCache = (url: string) =>
  createClient({ url, socket: { reconnectStrategy: false, connectTimeout: 2000 } }).on("error", () =>
    console.warn("crm.redis_unavailable"),
  );
let pool: ReturnType<typeof openPool> | undefined;
let cache: ReturnType<typeof openCache> | undefined;

export async function handleIntake(req: Request) {
  const { CRM_INTAKE_DATABASE_URL: db, CRM_REDIS_URL: url } = process.env;
  const keys = db && url ? intakeKeys(process.env) : null;
  if (!keys || !db || !url) return receive(req, off);
  try {
    pool ??= openPool(db);
    cache ??= openCache(url);
  } catch {
    // Lỗi địa chỉ có thể kèm nguyên chuỗi kết nối, nên không ghi nội dung lỗi.
    console.warn("crm.intake_misconfigured");
    return receive(req, off);
  }
  const redis = cache;
  return receive(req, {
    keys,
    store: postgresStore(pool),
    // Redis hỏng thì ném lỗi, đầu nhận trả 503 chứ không bỏ qua giới hạn.
    async allow(id) {
      if (!redis.isOpen) await redis.connect();
      return rate(redis, "webhook", keys.find((k) => k.id === id)!.tenant, id);
    },
  });
}

/** Đóng kết nối khi tiến trình dừng hoặc khi bộ kiểm tra chạy xong. */
export async function closeIntake() {
  const [p, c] = [pool, cache];
  pool = cache = undefined;
  c?.destroy();
  await p?.end();
}

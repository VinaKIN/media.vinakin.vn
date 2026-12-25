// Phiên web: cookie giữ mã ngẫu nhiên, cơ sở dữ liệu chỉ giữ bản băm.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { Membership } from "../../../lib/crm/security";
import { positions } from "../types";

export const cookieNames = { session: "__Host-vk-session", login: "__Host-vk-login" } as const;
export const digest = (value: string) => createHash("sha256").update(value).digest();
export const newToken = () => randomBytes(32).toString("base64url");
const shape = /^[A-Za-z0-9_-]{43}$/;

// Không có cookie thì undefined. Có mà sai dạng hoặc gửi hai lần thì chuỗi rỗng, để bị từ chối chứ không bị bỏ qua.
export function readCookie(header: string | null, name: string) {
  const found = (header ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(name + "="))
    .map((part) => part.slice(name.length + 1));
  if (!found.length) return undefined;
  return found.length === 1 && shape.test(found[0]) ? found[0] : "";
}
export const setCookie = (name: string, value: string, seconds: number) =>
  `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;

export const csrf = (token: string) => createHmac("sha256", token).update("vk-csrf").digest("base64url");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const isWrite = (req: Request) => req.method !== "GET" && req.method !== "HEAD";
// Mọi lệnh ghi: đúng địa chỉ gửi và đúng mã của phiên này.
export function forged(req: Request, token: string, origin: string) {
  if (!isWrite(req)) return false;
  return req.headers.get("origin") !== origin || !same(req.headers.get("x-vk-csrf") ?? "", csrf(token));
}

export async function bound<T>(pool: Pool, token: string, work: (db: PoolClient) => Promise<T>) {
  const c = await pool.connect();
  const ignore = () => undefined;
  c.on("error", ignore);
  try {
    await c.query("begin");
    const r = await c.query("select crm.bind_web_session($1) ok", [digest(token)]);
    if (!r.rows[0]?.ok) throw Error("Unauthorized");
    const result = await work(c);
    await c.query("commit");
    return result;
  } catch (error) {
    await c.query("rollback").catch(ignore);
    throw error;
  } finally {
    c.release();
    c.off("error", ignore);
  }
}
// Chỉ vai trò nghiệp vụ, không có Quản trị và Đại lý. Kế toán và Kho được làm gì do quyền ở cơ sở dữ liệu quyết.
const business: readonly string[] = positions.filter((x) => x !== "admin");
export const webTransaction = <T>(pool: Pool, token: string, work: (db: PoolClient, m: Membership) => Promise<T>) =>
  bound(pool, token, async (c) => {
    const m = await c.query<Membership>("select * from crm.identity()");
    if (!m.rowCount || !business.includes(m.rows[0].position)) throw Error("Denied");
    return work(c, m.rows[0]);
  });

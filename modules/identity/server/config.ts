import { readFileSync } from "node:fs";

export type Settings = {
  origin: string;
  clientId: string;
  secret: string;
  domain: string;
  database: string;
  redis: string;
  key?: Buffer;
  ipHeader?: string;
};
// Công tắc. Tắt thì mọi thứ chạy như trước khi có đăng nhập web.
export const webLogin = (env: Record<string, string | undefined> = process.env) =>
  env.CRM_WEB_LOGIN === "enabled" && env.CRM_GROUP_MODE === "authenticated";

const file = (path: string | undefined) => {
  try {
    return path ? readFileSync(path, "utf8").trim() : "";
  } catch {
    return "";
  }
};
export function settings(env: Record<string, string | undefined> = process.env): Settings | undefined {
  const origin = env.CRM_ORIGIN ?? "",
    clientId = env.CRM_GOOGLE_CLIENT_ID ?? "",
    domain = env.CRM_GOOGLE_DOMAIN ?? "",
    database = env.CRM_AUTH_DATABASE_URL ?? "",
    redis = env.CRM_REDIS_URL ?? "";
  const secret = file(env.CRM_GOOGLE_SECRET_FILE);
  const url = URL.parse(origin);
  const local = url?.protocol === "http:" && url.hostname === "localhost";
  if (!webLogin(env) || !url || url.origin !== origin || (url.protocol !== "https:" && !local)) return;
  if (!clientId || !secret || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) || !database || !redis) return;
  // Thiếu khóa thì vẫn đăng nhập được, nhưng mọi việc cần mã 6 số đều bị từ chối.
  const key = Buffer.from(file(env.CRM_AUTH_KEY_FILE), "base64");
  const ipHeader = env.CRM_CLIENT_IP_HEADER?.toLowerCase();
  return { origin, clientId, secret, domain, database, redis, ...(key.length === 32 && { key }), ...(ipHeader && { ipHeader }) };
}

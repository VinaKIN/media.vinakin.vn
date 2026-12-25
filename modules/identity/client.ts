// Gọi /api/auth từ trình duyệt.
import { csrfHeader, renewCsrf } from "../../lib/crm/csrf";
import { explain } from "./logic";

export class AuthError extends Error {
  constructor(readonly code: string) {
    super(explain(code));
  }
}
export async function auth<T = { ok: true }>(action: string, data?: unknown): Promise<T> {
  let answer: { error?: string; csrf?: string } | null = null;
  let ok = false;
  try {
    const r = await fetch("/api/auth/" + action, {
      cache: "no-store",
      ...(data !== undefined && {
        method: "POST",
        headers: { "Content-Type": "application/json", ...csrfHeader() },
        body: JSON.stringify(data),
      }),
    });
    ok = r.ok;
    answer = await r.json();
  } catch {
    throw new AuthError("UNAVAILABLE");
  }
  if (!ok || !answer) throw new AuthError(answer?.error ?? "UNAVAILABLE");
  if (answer.csrf) renewCsrf(answer.csrf);
  return answer as T;
}
export const message = (e: unknown) => (e instanceof AuthError ? e : new AuthError("UNAVAILABLE")).message;
export const is = (e: unknown, code: string) => e instanceof AuthError && e.code === code;
// Tải lại cả trang: phiên hoặc vai trò đã khác.
export const openPage = (path: string) => location.assign(path);
export async function leave() {
  try {
    await auth("logout", {});
  } finally {
    openPage("/dang-nhap");
  }
}
// Ô ngày giờ của trình duyệt theo giờ Việt Nam, bất kể máy đặt múi giờ nào.
export const toInput = (iso: string | null) => (iso ? new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 16) : "");
export const fromInput = (value: string) => (value ? new Date(value + ":00+07:00").toISOString() : null);
export const moment = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });

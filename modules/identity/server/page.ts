// Chặn trang ở chế độ thật khi chưa có phiên. Quyền trên dữ liệu vẫn do API và cơ sở dữ liệu quyết.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Me, Waiting } from "../types";
import { loginPool, readMe, readWaiting } from "./auth";
import { settings, webLogin } from "./config";
import { bound, cookieNames, csrf, readCookie } from "./session";

export type Visitor = { name: string; role: Me["role"]; roles: Me["roles"]; csrf: string; waiting: Waiting };
export async function currentVisitor(): Promise<Visitor | undefined | "down"> {
  const s = settings();
  if (!s) return "down";
  const token = readCookie((await headers()).get("cookie"), cookieNames.session);
  if (!token) return;
  try {
    const [m, waiting] = await bound(loginPool(s), token, async (db) => [await readMe(db), await readWaiting(db)] as const);
    return { name: m.name, role: m.role, roles: m.roles, csrf: csrf(token), waiting };
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") return;
    console.warn("crm.auth_unavailable");
    return "down";
  }
}
export async function visitor(path: string, query: Record<string, string | string[] | undefined> = {}) {
  if (!webLogin()) return;
  const user = await currentVisitor();
  if (user === "down") redirect("/dang-nhap?loi=loi");
  if (!user) {
    const search = new URLSearchParams(Object.entries(query).filter((x): x is [string, string] => typeof x[1] === "string"));
    redirect("/dang-nhap?ve=" + encodeURIComponent(path + (search.size ? "?" + search : "")));
  }
  // Tài khoản quản trị không xem dữ liệu kinh doanh.
  if (user.role === "admin" && path.startsWith("/crm")) redirect("/tai-khoan/nguoi-dung");
  return user;
}

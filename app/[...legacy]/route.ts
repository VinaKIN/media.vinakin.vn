import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { webLogin } from "../../modules/identity/server/config";
const mime: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ttf": "font/ttf",
  ".json": "application/json",
};
export async function GET(
  request: Request,
  { params }: { params: Promise<{ legacy: string[] }> },
) {
  const path = (await params).legacy.join("/");
  if (path === "chat.html")
    return new Response(null, {
      status: 307,
      headers: { Location: "/crm/chat" },
    });
  if (path === "business.html")
    return new Response(null, {
      status: 307,
      headers: { Location: "/crm/workspace" },
    });
  if (path === "assets/crm/navigation.css")
    return new Response(await readFile("assets/crm/navigation.css", "utf8"), {
      headers: { "Content-Type": "text/css; charset=utf-8" },
    });
  const html = path === "index.html";
  // Trang Marketing mô phỏng tải mã từ ngoài: không để chung địa chỉ với phiên đăng nhập thật.
  if (html && webLogin()) return new Response(null, { status: 404 });
  const type = html ? "text/html; charset=utf-8" : mime[extname(path)];
  if (
    !html &&
    (!type ||
      !/^(assets\/(logo|mascot2?|welcome)|fonts\/arimo)\/[a-zA-Z0-9_./ -]+$/.test(
        path,
      ) ||
      path.includes(".."))
  )
    return new Response(null, { status: 404 });
  try {
    const body = html
      ? (await readFile(path, "utf8")).replaceAll(
          'href="chat.html"',
          'href="/crm/chat"',
        )
      : new Uint8Array(await readFile(path));
    return new Response(body, {
      headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

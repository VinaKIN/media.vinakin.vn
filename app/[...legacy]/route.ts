import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { webLogin } from "../../modules/identity/server/config";
import { goalHref } from "../../modules/coordination/logic/workspace";
import { mailLink, originOf } from "../../modules/mail/links";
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
  const { search, searchParams } = new URL(request.url);
  if (
    path === "goal.html" ||
    (path === "workflow.html" &&
      (searchParams.get("studio") === "goals" ||
       (searchParams.get("tab") === "goals" && !searchParams.has("classic"))))
  ) {
    return new Response(null, {
      status: 307,
      headers: { Location: goalHref(false, search) },
    });
  }
  // Menu tĩnh cũng được dùng khi mở Marketing qua Next. Chỉ ánh xạ
  // các ứng dụng đã có trang riêng, để chính trang đích kiểm tra quyền.
  if (["home.html", "people.html", "hr.html", "workflow.html", "payroll.html", "settings.html"].includes(path)) {
    const tab = path === "workflow.html" ? new URL(request.url).searchParams.get("tab") : null;
    const target = "/" + path.slice(0, -5);
    return new Response(null, {
      status: 307,
      headers: { Location: tab === "desk" || tab === "projects" ? target + "?tab=" + tab : target },
    });
  }
  // Cùng đường dẫn tương đối trên bản tĩnh và Next.js. Chỉ hai bản duyệt được phép mở.
  if (path === "mail.html") {
    return new Response(null, {
      status: 307,
      headers: { Location: mailLink(false, originOf(new URL(request.url).search)) },
    });
  }
  if (path === "marketing.html" || path === "marketing-v10.html") {
    if (webLogin() || process.env.CRM_GROUP_MODE === "authenticated")
      return new Response(null, { status: 404 });
    const html = path === "marketing.html"
      ? await readFile("marketing.html", "utf8")
      : await readFile("marketing-v10.html", "utf8");
    return new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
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
  if (path === "assets/crm/navigation.css" || path === "assets/crm/journey.css")
    return new Response(await readFile(path, "utf8"), {
      headers: { "Content-Type": "text/css; charset=utf-8" },
    });
  const html = path === "index.html";
  // Trang Marketing mô phỏng tải mã từ ngoài: không để chung địa chỉ với phiên đăng nhập thật.
  if (html && webLogin()) return new Response(null, { status: 404 });
  const type = html ? "text/html; charset=utf-8" : mime[extname(path)];
  if (
    !html &&
    (!type ||
      !/^(assets\/(logo|mascot2?|welcome|crm\/atelier)|fonts\/arimo)\/[a-zA-Z0-9_./ -]+$/.test(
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

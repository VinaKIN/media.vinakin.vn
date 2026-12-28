import { readFile } from "node:fs/promises";

export const dynamic = "force-dynamic";
const types: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "application/javascript; charset=utf-8",
  webmanifest: "application/manifest+json",
};
const names = new Set([
  "permissions.html",
  "home.html",
  "index.html",
  "chat.html",
  "business.html",
  "settings.html",
  "people.html",
  "workflow.html",
  "payroll.html",
  "hr.html",
  "vinakin-id.html",
  "hr-sw.js",
  "hr.webmanifest",
  "v5.js",
]);
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (process.env.CRM_GROUP_MODE === "authenticated" || !names.has(file))
    return new Response(null, { status: 404 });
  try {
    return new Response(new Uint8Array(await readFile("v5/" + file)), {
      headers: {
        "Content-Type": types[file.split(".").pop()!],
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

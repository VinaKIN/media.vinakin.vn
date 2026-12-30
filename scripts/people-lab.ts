// Chỉ phục vụ dữ liệu giả định trên chính máy Windows. Không dùng làm tuyến API thật.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { windowsReader } from "../modules/teamspace/server/commands/recognize";
const reader = windowsReader();
const allowed = new Set([
  "people.html",
  "home.html",
  "payroll.html",
  "workflow.html",
  "hr.html",
  "business.html",
  "settings.html",
  "chat.html",
  "vinakin-id.html",
  "marketing-v10.html",
  "index.html",
]);
const assets = new Map([
  ["assets/crm/navigation.css", "text/css; charset=utf-8"],
  ["fonts/arimo/Arimo-wght.ttf", "font/ttf"],
  ["assets/logo/vinakin-logo.svg", "image/svg+xml"],
  ["assets/welcome/vinakin-city.svg", "image/svg+xml"],
  ["assets/mascot2/gif/brand/vk-brand-16.gif", "image/gif"],
  ["assets/mascot2/brand/vk-brand-16-m.webp", "image/webp"],
  ["assets/mascot2/bubble/vk-bub-dung.webp", "image/webp"],
  ["assets/mascot2/bubble/vk-bub-vay.webp", "image/webp"],
]);
const nonce = randomBytes(32).toString("hex");
let busy = false,
  origin = "";
const server = createServer(
  { requestTimeout: 35000, headersTimeout: 8000 },
  async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("X-Frame-Options", "DENY");
    const send = (status: number, data: unknown) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(data));
    };
    if (!origin || "http://" + req.headers.host !== origin)
      return send(403, { error: "FORBIDDEN" });
    const path = req.url?.split("?")[0].slice(1) || "people.html";
    const asset = assets.get(path);
    if (req.method === "GET" && asset && existsSync(path)) {
      res.writeHead(200, { "Content-Type": asset });
      res.end(readFileSync(path));
      return;
    }
    if (req.method === "GET" && allowed.has(path) && existsSync(path)) {
      const html = readFileSync(path, "utf8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        path === "people.html"
          ? html.replace(
              /<head>/i,
              '<head><meta name="people-local" content="' + nonce + '">',
            )
          : html,
      );
      return;
    }
    if (req.url !== "/recognize" || req.method !== "POST")
      return send(404, { error: "NOT_FOUND" });
    if (
      req.headers.origin !== origin ||
      req.headers["x-people-local"] !== nonce
    )
      return send(403, { error: "FORBIDDEN" });
    const len = Number(req.headers["content-length"]);
    const type = req.headers["content-type"] || "";
    if (
      !Number.isSafeInteger(len) ||
      len < 1 ||
      len > 10485760 ||
      !["application/pdf", "image/jpeg", "image/png"].includes(type)
    )
      return send(400, { error: "INVALID_INPUT" });
    if (busy) return send(429, { error: "BUSY" });
    busy = true;
    try {
      const chunks: Buffer[] = [];
      for await (const b of req) chunks.push(b);
      if (!req.complete) throw Error();
      const data = await reader.read(Buffer.concat(chunks), type);
      send(200, data);
    } catch (e) {
      const error =
        e instanceof Error && ["PAGES", "DISABLED"].includes(e.message)
          ? e.message
          : "INVALID_INPUT";
      send(422, { error });
    } finally {
      busy = false;
    }
  },
);
server.listen(0, "127.0.0.1", () => {
  const address = server.address();
  if (!address || typeof address === "string") throw Error("DISABLED");
  origin = "http://127.0.0.1:" + address.port;
  const url = origin + "/people.html?sample=248&tab=list&view=new";
  console.log(url);
  if (process.argv.includes("--open") && process.env.SystemRoot)
    spawn(join(process.env.SystemRoot, "explorer.exe"), [url], {
      windowsHide: true,
      stdio: "ignore",
    }).unref();
});
process.on("exit", () => reader.close());
function stop() {
  server.close();
  server.closeAllConnections();
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
if (process.send) process.once("disconnect", stop);

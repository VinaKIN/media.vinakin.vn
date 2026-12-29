import { createServer, type IncomingMessage } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, relative, isAbsolute } from "node:path";
import { ZodError } from "zod";
import {
  catalogTrial,
  Fault,
  trialSeed,
} from "../modules/payroll/server/catalog-trial";
import { destinations, sectionLink } from "../modules/payroll/logic/navigation";

async function parseBody(req: IncomingMessage) {
  if (!req.headers["content-type"]?.startsWith("application/json"))
    throw new Fault(415, "Chỉ nhận JSON.");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 160000) throw new Fault(413, "Yêu cầu quá lớn.");
    chunks.push(c);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Fault(400, "Nội dung không hợp lệ.");
  }
}
const mime: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".css": "text/css",
  ".js": "text/javascript",
};
async function main() {
  if (
    process.env.CRM_GROUP_MODE === "authenticated" ||
    process.env.NODE_ENV === "production"
  )
    throw Error("Chỉ chạy trong phòng thử.");
  const dir = process.env.PAY_TRIAL_DIR;
  if (dir) {
    const path = relative(process.cwd(), resolve(dir));
    if (!(path.startsWith("..") || isAbsolute(path)))
      throw Error("Thư mục lưu phải ở ngoài kho mã.");
  }
  const seed = trialSeed(
    process.env.PAY_TRIAL_SEED
      ? await readFile(process.env.PAY_TRIAL_SEED, "utf8")
      : undefined,
  );
  const db = await catalogTrial(dir ? resolve(dir) : undefined, seed);
  const base = Number(process.env.PAY_TRIAL_PORT ?? 39962);
  const servers = ["finance", "director"].map((role, i) => {
    const host = "127.0.0.1:" + (base + i),
      origin = "http://" + host;
    const server = createServer(async (req, res) => {
      const json = (code: number, data: unknown) => {
        res.writeHead(code, {
          "Content-Type": "application/json; charset=utf-8",
        });
        res.end(JSON.stringify(data));
      };
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      res.setHeader("Referrer-Policy", "no-referrer");
      try {
        const method = req.method ?? "GET",
          url = new URL(req.url ?? "/", origin);
        if (
          req.headers.host !== host ||
          url.origin !== origin ||
          (req.headers.origin ?? origin) !== origin ||
          (method !== "GET" && req.headers.origin !== origin)
        )
          throw new Fault(403, "Sai nguồn truy cập.");
        const path = url.pathname;
        if (path.startsWith("/api/")) {
          if (
            req.headers["sec-fetch-site"] &&
            !["same-origin", "none"].includes(req.headers["sec-fetch-site"])
          )
            throw new Fault(403, "Sai nguồn truy cập.");
          const body = method === "GET" ? undefined : await parseBody(req);
          const data = await db.execute(
            {
              tenant: "trial",
              user: "trial-" + role,
              role,
              scope: ["VinaKIN"],
            },
            {
              url,
              method,
              body,
              key: req.headers["idempotency-key"]?.toString(),
            },
          );
          return json(200, { ok: true, data });
        }
        if (method !== "GET") throw new Fault(405, "Chỉ cho xem.");
        const section =
          path === "/" || path === "/payroll"
            ? "salarycomposition"
            : path === "/me/payslips"
              ? "me"
              : path.startsWith("/payroll/")
                ? path.slice(9)
                : "";
        if (destinations.some(([, id]) => id === section)) {
          res.writeHead(302, {
            Location: "/" + sectionLink(section, true, role),
          });
          res.end();
          return;
        }
        if (path === "/payroll.html") {
          const html = await readFile("payroll.html", "utf8");
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(
            html.replace(
              "<head>",
              '<head><meta name="pay-catalog-role" content="' + role + '">',
            ),
          );
          return;
        }
        const type = mime[extname(path)];
        if (
          /^\/(assets|fonts)\/[a-z0-9_./-]+$/i.test(path) &&
          !path.includes("..") &&
          type
        ) {
          const file = await readFile(path.slice(1)).catch(() => null);
          if (file) {
            res.setHeader("Content-Type", type);
            res.end(file);
            return;
          }
        }
        throw new Fault(404, "Ngoài phạm vi Tiền lương.");
      } catch (e) {
        const fault =
          e instanceof Fault
            ? e
            : e instanceof ZodError
              ? new Fault(400, "Kiểm tra lại các trường và kiểu dữ liệu.")
              : e instanceof Error && e.constructor === Error && !("code" in e)
                ? new Fault(422, e.message)
                : new Fault(500, "Không xử lý được yêu cầu thử.");
        json(fault.status, { ok: false, message: fault.message });
      }
    });
    server.listen(base + i, "127.0.0.1", () =>
      console.log(role, origin + "/payroll/salarycomposition"),
    );
    return server;
  });
  async function stop() {
    await Promise.all(
      servers.map((s) => new Promise<void>((done) => s.close(() => done()))),
    );
    await db.close();
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
main().catch((e) => {
  console.error(
    "Không mở được phòng thử",
    e instanceof ZodError ? "Cần kiểm tra nguồn danh mục." : e.message,
  );
  process.exitCode = 1;
});

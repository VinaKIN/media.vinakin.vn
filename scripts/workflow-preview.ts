// Máy thử độc lập, chỉ lắng nghe loopback. Không phải dịch vụ đăng nhập thật.
import {
  createServer,
  type ServerResponse,
  type IncomingMessage,
} from "node:http";
import {
  existsSync,
  readFileSync,
  mkdirSync,
  renameSync,
  writeFileSync,
  copyFileSync,
} from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  command,
  execute,
  forUser,
  identities,
  roomSchema,
  seedRoom,
  type Person,
} from "../modules/teamspace/flow/logic/process";
const stored = z
  .object({ state: roomSchema, keys: z.record(z.string(), z.string()) })
  .strict();
const wire = z
  .object({ version: z.number().int().nonnegative(), action: command })
  .strict();
export function localServer(dir: string, root: string) {
  if (process.env.CRM_GROUP_MODE === "authenticated")
    throw Error("Chỉ dùng cho bản thử độc lập");
  mkdirSync(dir, { recursive: true });
  const db = join(dir, "workflow.json"),
    temp = join(dir, "pending.json"),
    backup = join(dir, "previous.json");
  function save(value: z.infer<typeof stored>) {
    writeFileSync(temp, JSON.stringify(value), { flush: true });
    stored.parse(JSON.parse(readFileSync(temp, "utf8")));
    if (existsSync(db)) copyFileSync(db, backup);
    renameSync(temp, db);
  }
  if (!existsSync(db)) save({ state: seedRoom(Date.now()), keys: {} });
  const read = () => stored.parse(JSON.parse(readFileSync(db, "utf8")));
  let snapshot = read();
  const sessions = new Map<string, { who: Person; csrf: string }>();
  const cards = identities.map((who) => ({ who, code: randomUUID() }));
  const send = (res: ServerResponse, data: unknown, status = 200) => {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(JSON.stringify(data));
  };
  function commit(
    action: z.infer<typeof command>,
    version: number,
    who: Person,
    key: string,
  ) {
    const k = who + "|" + key;
    const fingerprint = JSON.stringify({ action, version });
    if (snapshot.keys[k]) {
      if (snapshot.keys[k] !== fingerprint)
        throw Error("Mã lệnh đã dùng với nội dung khác.");
      return;
    }
    const state = execute(snapshot.state, action, who, version, Date.now());
    if (state === snapshot.state) return;
    const next = { state, keys: { ...snapshot.keys, [k]: fingerprint } };
    save(next);
    snapshot = next;
  }
  const server = createServer(
    async (req: IncomingMessage, res: ServerResponse) => {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("Referrer-Policy", "no-referrer");
      const address = server.address();
      if (!address || typeof address === "string") return send(res, {}, 503);
      const host = "127.0.0.1:" + address.port;
      if (req.headers.host !== host) return send(res, {}, 403);
      const pathname = new URL(req.url || "/", "http://" + host).pathname;
      try {
        if (!pathname.startsWith("/wf/")) {
          if (req.method !== "GET") return send(res, {}, 405);
          if (pathname === "/") {
            res.writeHead(302, {
              location: existsSync(join(root, "review.html"))
                ? "/review.html"
                : "/workflow.html?tab=work",
            });
            res.end();
            return;
          }
          if (pathname === "/favicon.ico") {
            res.writeHead(204);
            res.end();
            return;
          }
          if (
            !/^\/(?:(?:workflow|review|people|payroll|hr|business|chat|index|settings)\.html|hr\.webmanifest|hr-sw\.js|(?:assets|fonts)\/[a-zA-Z0-9_./-]+\.(?:css|svg|jpg|webp|png|woff2?|ttf|gif))$/.test(
              pathname,
            ) ||
            pathname.includes("..")
          )
            return send(res, { error: "Không tìm thấy trang thử." }, 404);
          const path = join(root, pathname.slice(1));
          const types: Record<string, string> = {
            html: "text/html; charset=utf-8",
            css: "text/css; charset=utf-8",
            webmanifest: "application/manifest+json",
            js: "text/javascript; charset=utf-8",
            svg: "image/svg+xml",
            ttf: "font/ttf",
            woff2: "font/woff2",
            woff: "font/woff",
            png: "image/png",
            jpg: "image/jpeg",
            gif: "image/gif",
            webp: "image/webp",
          };
          if (!existsSync(path)) return send(res, {}, 404);
          res.setHeader("Content-Type", types[path.split(".").at(-1)!]);
          // Chỉ phòng thử trên máy mới đánh dấu trang để dùng API cùng nguồn.
          if (pathname === "/workflow.html") {
            const page = readFileSync(path, "utf8");
            res.end(
              page.replace(
                "<head>",
                `<head><meta name="vk-workflow-room" content="${host}">`,
              ),
            );
          } else res.end(readFileSync(path));
          return;
        }
        if (
          req.method !== "POST" ||
          req.headers.origin !== "http://" + host ||
          req.headers["content-type"] !== "application/json" ||
          req.headers["x-vk-preview"] !== "workflow"
        )
          return send(res, {}, 403);
        const buffers: Buffer[] = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 65536) return send(res, {}, 413);
          buffers.push(chunk);
        }
        const body: unknown = JSON.parse(Buffer.concat(buffers).toString());
        if (pathname === "/wf/cards") return send(res, { cards });
        if (pathname === "/wf/login") {
          const login = z
            .object({ code: z.string().uuid() })
            .strict()
            .parse(body);
          const card = cards.find((c) => c.code === login.code);
          if (!card) return send(res, {}, 403);
          const id = randomUUID(),
            csrf = randomUUID();
          sessions.set(id, { who: card.who, csrf });
          return send(res, { id, csrf, who: card.who });
        }
        const id = String(req.headers["x-vk-session"] || ""),
          session = sessions.get(id);
        if (!session || req.headers["x-vk-csrf"] !== session.csrf)
          return send(
            res,
            { error: "Phiên thử đã đóng. Chọn lại tài khoản." },
            401,
          );
        const who = session.who;
        if (pathname === "/wf/logout") {
          sessions.delete(id);
          return send(res, { ok: true });
        }
        if (pathname === "/wf/command") {
          const parsed = wire.safeParse(body);
          const key = z
            .string()
            .uuid()
            .safeParse(req.headers["idempotency-key"]);
          if (!key.success || !parsed.success)
            return send(res, { error: "Kiểm tra lại dữ liệu nhập." }, 400);
          try {
            commit(parsed.data.action, parsed.data.version, who, key.data);
          } catch (e) {
            return send(
              res,
              {
                error:
                  e instanceof Error &&
                  !("code" in e) &&
                  !(e instanceof z.ZodError)
                    ? e.message
                    : "Không lưu được bản thử.",
              },
              409,
            );
          }
        } else if (pathname !== "/wf/state") return send(res, {}, 404);
        return send(res, { state: forUser(snapshot.state, who), who });
      } catch {
        return send(res, { error: "Không đọc được yêu cầu thử." }, 400);
      }
    },
  );
  const timer = setInterval(() => {
    try {
      commit(
        { kind: "tick", hours: 0 },
        snapshot.state.rev,
        "manager",
        randomUUID(),
      );
    } catch {
      console.error("Chưa kiểm tra được hạn.");
    }
  }, 30000);
  timer.unref();
  server.on("close", () => clearInterval(timer));
  return server;
}

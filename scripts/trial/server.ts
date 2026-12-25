import { readFileSync } from "node:fs";
import {
  createServer,
  request,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { join } from "node:path";
import { maxFile } from "../../lib/group/chat-parts";
import { guestMay } from "../../lib/group/chat-guest";
import { readRooms, roomsKey } from "../../lib/group/chat-rooms";
import { type Feedback } from "./feedback";
import { type TrialFiles } from "./files";
import {
  answerGuest,
  cookieOf,
  gatePage,
  guestCookie,
  guestId,
  Limit,
  newGuest,
  staffCookie,
  type StaffGate,
} from "./guest";
import { maxBytes, type TrialStore } from "./store";

const client = readFileSync(join(__dirname, "client.js"), "utf8");
const tag = '<script src="/__sync/client.js"></script>';

function reply(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(body));
}
async function readBytes(req: IncomingMessage, max: number) {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of req) {
    size += (part as Buffer).length;
    if (size > max) return undefined;
    parts.push(part as Buffer);
  }
  return Buffer.concat(parts);
}
async function readBody(req: IncomingMessage, max = maxBytes) {
  const bytes = await readBytes(req, max);
  try {
    return bytes && (JSON.parse(bytes.toString("utf8")) as unknown);
  } catch {
    return undefined;
  }
}

// Plain bytes for the page to show. A browser that opens this address by
// itself only gets a download, so nothing in a file can run here.
function hand(res: ServerResponse, bytes: Buffer | undefined) {
  if (!bytes) return reply(res, 404, {});
  res.writeHead(200, {
    "content-type": "application/octet-stream",
    "content-disposition": "attachment",
    "x-content-type-options": "nosniff",
    "cross-origin-resource-policy": "same-origin",
    "cache-control": "no-store",
  });
  res.end(bytes);
}
async function take(
  req: IncomingMessage,
  res: ServerResponse,
  files: TrialFiles,
  id: string,
) {
  try {
    const bytes = await readBytes(req, maxFile);
    reply(res, bytes ? files.put(id, bytes) : 413, {});
  } catch {
    reply(res, 500, {});
  }
}

// Stands in front of the built CRM. Trial data only: it has no sign-in of its
// own, so from outside it may only be reached at `site`, behind Cloudflare Access.
export function trialServer(
  store: TrialStore,
  app: URL,
  {
    site,
    feedback,
    gate,
    files,
  }: {
    site?: URL;
    feedback?: Feedback;
    gate?: StaffGate;
    files?: TrialFiles;
  } = {},
) {
  store.saved = (key, before, after) => {
    if (key === roomsKey) files?.tidy(before, after);
  };
  const looks = new Limit(300),
    joins = new Limit(5),
    acts = new Limit(60);
  return createServer(async (req, res) => {
    const host = `${req.socket.localAddress?.replace(/^::ffff:/, "")}:${req.socket.localPort}`,
      outside = !!site && req.headers.host === site.host,
      origin = outside ? site.origin : "http://" + host;
    // Another site must not reach this address through the visitor's browser.
    if (!outside && req.headers.host !== host) return reply(res, 421, {});
    // Closes the page when the route is opened before Access is. The tunnel
    // itself checks the signature ("Protect with Access").
    if (outside && !req.headers["cf-access-jwt-assertion"])
      return reply(res, 403, {
        error: "Chưa bật đăng nhập Cloudflare Access cho địa chỉ này.",
      });
    const url = new URL(req.url ?? "/", origin);
    const from = req.socket.remoteAddress ?? "",
      written =
        req.method === "POST" &&
        req.headers.origin === origin &&
        req.headers["content-type"] === "application/json",
      loaded =
        req.method === "POST" &&
        req.headers.origin === origin &&
        req.headers["content-type"] === "application/octet-stream";
    // The page behind the QR. It gets one room, never the shared copy.
    if (url.pathname === "/__sync/guest" && req.method === "POST") {
      if (!written) return reply(res, 403, {});
      if (looks.over(from)) return reply(res, 429, {});
      looks.add(from);
      const known = cookieOf(req.headers.cookie, guestCookie),
        secret = known && /^[\w-]{32}$/.test(known) ? known : newGuest(),
        body = (await readBody(req, 20_000)) as { op?: unknown } | undefined,
        limit =
          body?.op === "join" ? joins : body?.op === "do" ? acts : undefined,
        who = body?.op === "join" ? from : guestId(secret);
      if (limit?.over(who))
        return reply(res, 429, { error: "Bạn gửi hơi nhanh. Chờ một phút." });
      limit?.add(who);
      try {
        const done = answerGuest(store, body, secret);
        if (!done) return reply(res, 400, {});
        // Only someone who asks to come in gets a cookie.
        if (done.op === "join" && secret !== known)
          res.setHeader(
            "set-cookie",
            `${guestCookie}=${secret}; Path=/__sync/guest; Max-Age=2592000; HttpOnly; SameSite=Lax${outside ? "; Secure" : ""}`,
          );
        return reply(res, 200, done.answer);
      } catch {
        return reply(res, 500, {});
      }
    }
    // Files of the same page: only what is in the room behind their code.
    if (url.pathname === "/__sync/guest/file" && req.method === "POST") {
      if (!written && !loaded) return reply(res, 403, {});
      const secret = cookieOf(req.headers.cookie, guestCookie);
      if (!files || !secret || !/^[\w-]{32}$/.test(secret))
        return reply(res, 403, {});
      const who = guestId(secret),
        limit = loaded ? acts : looks,
        by = loaded ? who : from;
      if (limit.over(by)) return reply(res, 429, {});
      limit.add(by);
      const ask = (
          loaded
            ? {
                token: req.headers["x-vk-room"],
                file: req.headers["x-vk-file"],
              }
            : await readBody(req, 1000)
        ) as { token?: unknown; file?: unknown } | null | undefined,
        state = readRooms(store.value(roomsKey));
      if (typeof ask?.token !== "string" || typeof ask.file !== "string")
        return reply(res, 400, {});
      if (
        !state ||
        !guestMay(
          state,
          ask.token,
          who,
          new Date().toISOString(),
          loaded ? undefined : ask.file,
        )
      )
        return reply(res, 403, {});
      return loaded
        ? take(req, res, files, ask.file)
        : hand(res, files.get(ask.file));
    }
    const guestPage = url.pathname === "/crm/moi";
    // Behind the tunnel, Access already asked who this is.
    const visitor = !!gate && !outside && !gate.has(req.headers.cookie);
    if (visitor) {
      if (url.pathname === "/__sync/staff" && req.method === "POST") {
        if (!written) return reply(res, 403, {});
        const body = (await readBody(req, 1000)) as
            { code?: unknown } | null | undefined,
          status = gate.enter(body?.code, from);
        if (status === 200)
          res.setHeader(
            "set-cookie",
            `${staffCookie}=${gate.pass}; Path=/; Max-Age=15552000; HttpOnly; SameSite=Lax`,
          );
        return reply(res, status, {});
      }
      const open =
        (req.method === "GET" || req.method === "HEAD") &&
        // Exactly what was checked is what gets forwarded.
        req.url === url.pathname + url.search &&
        !/[%\\]|\/\//.test(url.pathname) &&
        (guestPage || /^\/(_next\/static|assets|fonts)\//.test(url.pathname));
      if (!open) {
        if (
          req.method !== "GET" ||
          url.pathname.startsWith("/__sync/") ||
          !req.headers.accept?.includes("text/html")
        )
          return reply(res, 401, {});
        res.writeHead(401, {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
        });
        return res.end(gatePage);
      }
    }
    if (url.pathname === "/__sync/state" && req.method === "GET")
      return reply(
        res,
        200,
        store.since(Number(url.searchParams.get("since")) || 0),
      );
    if (url.pathname === "/__sync/client.js" && req.method === "GET") {
      res.writeHead(200, {
        "content-type": "text/javascript; charset=utf-8",
        "cache-control": "no-store",
        "cross-origin-resource-policy": "same-origin",
      });
      return res.end(
        client.replace("/*start*/", () => JSON.stringify(store.since(0))),
      );
    }
    if (url.pathname === "/__sync/write" && req.method === "POST") {
      if (
        req.headers.origin !== origin ||
        req.headers["content-type"] !== "application/json"
      )
        return reply(res, 403, {});
      const body = (await readBody(req)) as
        { key?: unknown; base?: unknown; value?: unknown } | null | undefined;
      try {
        const result = store.write(body?.key, body?.base, body?.value);
        return reply(res, result.status, result);
      } catch {
        return reply(res, 500, {});
      }
    }
    const file = /^\/__sync\/file\/([\w-]+)$/.exec(url.pathname)?.[1];
    if (file && files) {
      if (req.method === "GET") return hand(res, files.get(file));
      if (!loaded) return reply(res, 403, {});
      return take(req, res, files, file);
    }
    if (url.pathname === "/__sync/feedback" && req.method === "POST") {
      if (
        req.headers.origin !== origin ||
        req.headers["content-type"] !== "application/json"
      )
        return reply(res, 403, {});
      const body = await readBody(req);
      try {
        return reply(res, feedback?.add(body) ?? 404, {});
      } catch {
        return reply(res, 500, {});
      }
    }
    if (url.pathname.startsWith("/__sync/")) return reply(res, 404, {});

    const headers: IncomingHttpHeaders = visitor
      ? {
          host: req.headers.host,
          accept: req.headers.accept,
          "accept-encoding": "identity",
        }
      : { ...req.headers, "accept-encoding": "identity" };
    delete headers["x-verified-client-cert-sha256"];
    const up = request(
      {
        hostname: app.hostname,
        port: app.port,
        method: req.method,
        path: req.url,
        headers,
      },
      (from) => {
        const out = { ...from.headers };
        if (out.location)
          out.location = out.location
            .replace(app.origin, origin)
            .replace("http://" + req.headers.host, origin);
        if (!out["content-type"]?.startsWith("text/html")) {
          res.writeHead(from.statusCode ?? 502, out);
          return from.pipe(res);
        }
        const parts: Buffer[] = [];
        from.on("data", (part: Buffer) => parts.push(part));
        from.on("end", () => {
          const html = Buffer.concat(parts)
            .toString("utf8")
            // A guest page must not load the script that carries all data.
            .replace(/<head[^>]*>/, (head) => (guestPage ? head : head + tag));
          delete out["content-length"];
          delete out["transfer-encoding"];
          delete out.etag;
          res.writeHead(from.statusCode ?? 502, out);
          res.end(html);
        });
      },
    );
    up.on("error", () => {
      if (res.headersSent) res.destroy();
      else reply(res, 502, {});
    });
    req.pipe(up);
  });
}

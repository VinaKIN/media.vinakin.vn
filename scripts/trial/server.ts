import { readFileSync } from "node:fs";
import {
  createServer,
  request,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { join } from "node:path";
import { type Feedback } from "./feedback";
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
async function readBody(req: IncomingMessage) {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of req) {
    size += (part as Buffer).length;
    if (size > maxBytes) return undefined;
    parts.push(part as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString("utf8")) as unknown;
  } catch {
    return undefined;
  }
}

// Stands in front of the built CRM. Trial data only: it has no sign-in of its
// own, so from outside it may only be reached at `site`, behind Cloudflare Access.
export function trialServer(
  store: TrialStore,
  app: URL,
  { site, feedback }: { site?: URL; feedback?: Feedback } = {},
) {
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

    const headers: IncomingHttpHeaders = {
      ...req.headers,
      "accept-encoding": "identity",
    };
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
            .replace(/<head[^>]*>/, (head) => head + tag);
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

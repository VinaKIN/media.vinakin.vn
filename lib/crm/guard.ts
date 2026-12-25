import { createRemoteJWKSet } from "jose";
import { Pool, type PoolClient } from "pg";
import { createClient } from "redis";
import { records } from "./records";
import { authenticate, hash, transaction, type Membership } from "./security";
import { readBody } from "../../modules/identity/server/body";
import { settings, webLogin } from "../../modules/identity/server/config";
import { cookieNames, forged, isWrite, readCookie, webTransaction } from "../../modules/identity/server/session";
const limits = { api: 60, auth: 10, webhook: 30 };
type Endpoint = keyof typeof limits;
export function bucket(endpoint: Endpoint, tenant: string, user: string) {
  return (
    "crm:" +
    endpoint +
    ":" +
    hash(JSON.stringify([tenant, user])).toString("hex")
  );
}
type Counter = {
  eval: (
    s: string,
    o: { keys: string[]; arguments: string[] },
  ) => Promise<unknown>;
};
async function within(redis: Counter, key: string, limit: number) {
  const n = await redis.eval(
    "local n=redis.call('incr',KEYS[1]); if n==1 then redis.call('expire',KEYS[1],60) end; return n",
    { keys: [key], arguments: [] },
  );
  return typeof n === "number" && n <= limit;
}
export const rate = (
  redis: Counter,
  endpoint: Endpoint,
  tenant: string,
  user: string,
) => within(redis, bucket(endpoint, tenant, user), limits[endpoint]);
const makeCache = (url: string) =>
  createClient({
    url,
    socket: { reconnectStrategy: false, connectTimeout: 2000 },
  }).on("error", () => console.warn("crm.redis_unavailable"));
let cache: ReturnType<typeof makeCache> | undefined;
// Without a listener, one idle connection dropped by the server would stop the whole process.
const makePool = (url: string) =>
  new Pool({ connectionString: url, max: 8 }).on("error", () =>
    console.warn("crm.database_connection_lost"),
  );
let pool: Pool | undefined;
let signingKeys: ReturnType<typeof createRemoteJWKSet> | undefined;
async function redis(url: string) {
  cache ??= makeCache(url);
  if (!cache.isOpen) await cache.connect();
  return cache;
}
// Web sign-in counts attempts here as well; the key never holds an address or a token in clear.
export const allow = async (url: string, who: string, limit: number) =>
  within(
    await redis(url),
    "crm:web:" + hash(who).toString("hex"),
    limit,
  );
async function checked(
  req: Request,
  handler: typeof records,
  url: string,
  c: PoolClient,
  m: Membership,
) {
  const role = await c.query(
    "select current_user='crm_runtime' and not rolsuper and not rolbypassrls as ok from pg_roles where rolname=session_user",
  );
  if (!role.rows[0]?.ok) throw Error("Unsafe database role");
  if (!(await rate(await redis(url), "api", m.tenant, m.actor)))
    return new Response(null, { status: 429 });
  return handler(req, c, m);
}
// A browser session from Google sign-in. Never used together with a bearer token.
async function web(req: Request, token: string, handler: typeof records) {
  if (req.headers.has("authorization") || !token)
    return new Response(null, { status: 401 });
  const s = settings(),
    db = process.env.CRM_DATABASE_URL;
  if (!s || !db) return new Response(null, { status: 503 });
  if (forged(req, token, s.origin))
    return Response.json({ error: "STALE_PAGE" }, { status: 403 });
  // Read everything before borrowing a connection, so a slow sender cannot hold one.
  // Handlers keep their own smaller limits; visit photos need up to 1.8 MB.
  if (isWrite(req)) {
    const body = await readBody(req, 2_000_000);
    if (!body) return new Response(null, { status: 413 });
    req = new Request(req.url, { method: req.method, headers: req.headers, body });
  }
  pool ??= makePool(db);
  return webTransaction(pool, token, (c, m) =>
    checked(req, handler, s.redis, c, m),
  );
}
export function readRecords(req: Request) {
  return guarded(req, records);
}
export async function guarded(req: Request, handler: typeof records) {
  if (webLogin()) {
    const token = readCookie(req.headers.get("cookie"), cookieNames.session);
    if (token !== undefined) return web(req, token, handler);
  }
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ") || !authorization.slice(7).trim())
    return new Response(null, { status: 401 });
  const {
    CRM_ISSUER: issuer,
    CRM_AUDIENCE: aud,
    CRM_JWKS: jwks,
    CRM_DATABASE_URL: db,
    CRM_REDIS_URL: url,
  } = process.env;
  if (
    !issuer ||
    !aud ||
    !jwks?.startsWith("https://") ||
    !db ||
    !url ||
    process.env.CRM_TRUST_MTLS_PROXY !== "enabled"
  )
    return new Response(null, { status: 503 });
  let identity;
  try {
    identity = await authenticate(
      authorization.slice(7),
      req.headers.get("x-verified-client-cert-sha256") ?? "",
      issuer,
      aud,
      (signingKeys ??= createRemoteJWKSet(new URL(jwks))),
    );
  } catch {
    console.warn("crm.auth_failed");
    return new Response(null, { status: 401 });
  }
  pool ??= makePool(db);
  await redis(url);
  return transaction(pool, identity, (c, m) =>
    checked(req, handler, url, c, m),
  );
}

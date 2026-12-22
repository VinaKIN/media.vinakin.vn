import { createRemoteJWKSet } from "jose";
import { Pool } from "pg";
import { createClient } from "redis";
import { records } from "./records";
import { authenticate, hash, transaction } from "./security";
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
export async function rate(
  redis: {
    eval: (
      s: string,
      o: { keys: string[]; arguments: string[] },
    ) => Promise<unknown>;
  },
  endpoint: Endpoint,
  tenant: string,
  user: string,
) {
  const n = await redis.eval(
    "local n=redis.call('incr',KEYS[1]); if n==1 then redis.call('expire',KEYS[1],60) end; return n",
    { keys: [bucket(endpoint, tenant, user)], arguments: [] },
  );
  return typeof n === "number" && n <= limits[endpoint];
}
const makeCache = (url: string) =>
  createClient({
    url,
    socket: { reconnectStrategy: false, connectTimeout: 2000 },
  }).on("error", () => console.warn("crm.redis_unavailable"));
let cache: ReturnType<typeof makeCache> | undefined;
let pool: Pool | undefined;
let signingKeys: ReturnType<typeof createRemoteJWKSet> | undefined;
export function readRecords(req: Request) {
  return guarded(req, records);
}
export async function guarded(req: Request, handler: typeof records) {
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
  pool ??= new Pool({ connectionString: db, max: 8 });
  cache ??= makeCache(url);
  const redis = cache;
  if (!redis.isOpen) await redis.connect();
  return transaction(pool, identity, async (c, m) => {
    const role = await c.query(
      "select current_user='crm_runtime' and not rolsuper and not rolbypassrls as ok from pg_roles where rolname=session_user",
    );
    if (!role.rows[0]?.ok) throw Error("Unsafe database role");
    if (!(await rate(redis, "api", m.tenant, m.actor)))
      return new Response(null, { status: 429 });
    return handler(req, c, m);
  });
}

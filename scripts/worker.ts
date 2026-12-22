import { createRemoteJWKSet } from "jose";
import { Pool } from "pg";
import { createClient } from "redis";
import { z } from "zod";
import { authenticate } from "../lib/crm/security";
import { tick } from "../lib/crm/delivery";
import { rate } from "../lib/crm/guard";
import { transaction } from "../lib/crm/security";
// One invocation per scheduled job. Credentials must be supplied by the workload identity provider.
async function run() {
  const env = z
    .object({
      CRM_WORKER_TOKEN: z.string().min(1),
      CRM_WORKLOAD_CERT_HASH: z.string().min(40),
      CRM_ISSUER: z.url(),
      CRM_JWKS: z.url().startsWith("https://"),
      CRM_WORKER_AUDIENCE: z.string().min(1),
      CRM_WORKER_DATABASE_URL: z.string().min(1),
      CRM_REDIS_URL: z.string().min(1),
      CRM_SEND: z.literal("enabled"),
    })
    .parse(process.env);
  const id = await authenticate(
    env.CRM_WORKER_TOKEN,
    env.CRM_WORKLOAD_CERT_HASH,
    env.CRM_ISSUER,
    env.CRM_WORKER_AUDIENCE,
    createRemoteJWKSet(new URL(env.CRM_JWKS)),
  );
  const pg = new Pool({
    connectionString: env.CRM_WORKER_DATABASE_URL,
    max: 2,
  });
  const redis = createClient({
    url: env.CRM_REDIS_URL,
    socket: { reconnectStrategy: false, connectTimeout: 2000 },
  });
  redis.on("error", () => console.warn("crm.queue_unavailable"));
  try {
    await redis.connect();
    await transaction(pg, id, async (c, m) => {
      const role = await c.query("select current_user='crm_delivery' ok");
      if (
        !role.rows[0].ok ||
        !(await rate(redis, "webhook", m.tenant, m.actor))
      )
        throw Error();
      const stats = await c.query(
        "select count(*) filter(where state='ready')::int depth, count(*) filter(where state in ('dead','reconcile'))::int dlq,coalesce(max(extract(epoch from now()-available)) filter(where state='ready'),0)::int oldest from crm.webhook_idempotency",
      );
      const { depth, dlq, oldest } = stats.rows[0];
      if (dlq || depth > 100 || oldest > 300)
        console.warn("crm.queue_alert", { depth, dlq, oldest });
    });
    const result = await tick(pg, id, redis);
    if (result !== "idle" && result !== "sent")
      console.warn("crm.delivery_attention", result);
  } finally {
    if (redis.isOpen) redis.destroy();
    await pg.end();
  }
}
run().catch(() => {
  console.error("crm.worker_failed");
  process.exitCode = 1;
});

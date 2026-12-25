import { Client } from "pg";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { verifyChain } from "../lib/crm/security";
async function check() {
  if (
    process.env.CRM_ENV !== "drill" ||
    !/^vk_drill_\d{14}$/.test(process.env.PGDATABASE ?? "")
  )
    throw Error();
  const checkpoints = z
    .array(
      z.object({
        tenant: z.uuid(),
        seq: z.number().int(),
        hash: z.string().length(64),
        count: z.number().int(),
      }),
    )
    .min(1)
    .parse(JSON.parse(readFileSync(process.env.CHECKPOINT_FILE ?? "", "utf8")));
  const c = new Client();
  await c.connect();
  try {
    const { rows } = await c.query(
      "select count(*)::int n from pg_class where relnamespace='crm'::regnamespace and relname in ('records','project_locks','transfer_requests','webhook_idempotency','webhook_dlq','decisions','submissions','alert_receipts','customer_profiles','web_events','web_failures','web_leads','dealers','dealer_accounts','dealer_requests','web_dossiers','web_consents','customer_imports','customer_consents','erasures') and relrowsecurity and relforcerowsecurity",
    );
    const login = await c.query(
      "select count(*)::int n from pg_class where relnamespace in ('sys'::regnamespace,'authn'::regnamespace) and relname in ('people','teams','logins','login_events','approvals','decisions','delegations','holidays','exports') and relrowsecurity and relforcerowsecurity",
    );
    if (
      rows[0].n !== 20 ||
      login.rows[0].n !== 9 ||
      new Set(checkpoints.map((x) => x.tenant)).size !== checkpoints.length
    )
      throw Error();
    if (
      (
        await c.query(
          "select tenant from crm.audit_heads union select tenant from crm.records",
        )
      ).rowCount !== checkpoints.length
    )
      throw Error();
    for (const cp of checkpoints) {
      const r = await c.query(
        "select * from crm.audit_log where tenant=$1 order by seq",
        [cp.tenant],
      );
      if (
        !verifyChain(r.rows, cp) ||
        !(
          await c.query(
            "select 1 from crm.audit_heads where tenant=$1 and seq=$2 and encode(hash,'hex')=$3",
            [cp.tenant, cp.seq, cp.hash],
          )
        ).rowCount ||
        (
          await c.query(
            "select count(*)::int n from crm.records where tenant=$1",
            [cp.tenant],
          )
        ).rows[0].n !== cp.count
      )
        throw Error();
    }
  } finally {
    await c.end();
  }
}
check().catch(() => {
  console.error("Drill verification failed");
  process.exitCode = 1;
});

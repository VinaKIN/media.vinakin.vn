import { Client } from "pg";
import { randomUUID } from "node:crypto";
async function seed() {
  const url = new URL(process.env.TEST_PG_URL ?? "");
  if (
    process.env.NODE_ENV === "production" ||
    process.env.CRM_ENV !== "test" ||
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    !/^\/vk_test_[a-f0-9]+$/.test(url.pathname)
  )
    throw Error("Only disposable local test databases");
  const c = new Client({ connectionString: url.href });
  await c.connect();
  try {
    const tenant = randomUUID(),
      actor = randomUUID();
    await c.query(
      "insert into crm.members(tenant,actor,position,enabled) values($1,$2,$3,false)",
      [tenant, actor, "sale"],
    );
  } finally {
    await c.end();
  }
}
seed().catch(() => {
  console.error("Seed refused or unavailable");
  process.exitCode = 1;
});

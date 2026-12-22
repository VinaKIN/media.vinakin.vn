import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { PoolClient, Pool } from "pg";
import {
  dto,
  hash,
  transaction,
  type Identity,
  type Membership,
} from "./security";
const channels = z.enum(["accounting", "zalo-oa", "zns", "sms", "email"]);
type Channel = z.infer<typeof channels>;
type Payload = z.infer<typeof dto>;
export interface Adapter {
  supportsKey: boolean;
  send: (data: Payload, key: string) => Promise<number>;
}
export function outbound(dest: Channel): Adapter {
  const name = channels.parse(dest).toUpperCase().replaceAll("-", "_");
  return {
    supportsKey: false,
    async send(data, key) {
      const url = process.env["CRM_" + name + "_URL"],
        token = process.env["CRM_" + name + "_TOKEN"];
      if (
        process.env.CRM_SEND !== "enabled" ||
        !url ||
        !token ||
        new URL(url).protocol !== "https:"
      )
        throw Error("Disabled adapter");
      const result = await fetch(url, {
        method: "POST",
        redirect: "error",
        headers: {
          "Idempotency-Key": key,
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify(dto.parse(data)),
        signal: AbortSignal.timeout(8000),
      });
      return result.status;
    },
  };
}
export async function enqueue(
  c: PoolClient,
  m: Membership,
  input: unknown,
  destination: Channel,
  key: string,
) {
  const body = dto.parse(input),
    digest = hash(JSON.stringify(body));
  const args = [m.tenant, channels.parse(destination), z.uuid().parse(key)];
  await c.query(
    "insert into crm.webhook_idempotency(tenant,destination,idempotency_key,actor,record_id,payload_hash) values($1,$2,$3,$4,$5,$6) on conflict(tenant,destination,idempotency_key) do nothing",
    [...args, m.actor, body.id, digest],
  );
  const r = await c.query<{ id: string; payload_hash: Buffer }>(
    "select id,payload_hash from crm.webhook_idempotency where tenant=$1 and destination=$2 and idempotency_key=$3",
    args,
  );
  if (!r.rows[0]?.payload_hash.equals(digest))
    throw Error("Idempotency conflict");
  return r.rows[0].id;
}
export function outcome(status: number, attempt: number, safe: boolean) {
  if (status >= 200 && status < 300) return "sent";
  if (!safe && (status === 0 || status >= 500)) return "reconcile";
  return (status === 0 || status === 429 || status >= 500) && attempt < 5
    ? "ready"
    : "dead";
}
type Job = {
  id: string;
  tenant: string;
  record_id: string;
  idempotency_key: string;
  destination: Channel;
  payload_hash: Buffer;
  attempt: number;
  state: string;
  lease: string;
};
export async function processJob(
  pool: Pool,
  identity: Identity,
  id: string,
  resolve: (d: Channel) => Adapter = outbound,
) {
  const claim = await transaction(pool, identity, async (c, m) => {
    const job = (
      await c.query<Job>(
        "select * from crm.webhook_idempotency where tenant=$1 and id=$2 and ((state='ready' and available<=now()) or (state='leased' and until_at<=now())) for update skip locked",
        [m.tenant, id],
      )
    ).rows[0];
    if (!job) return;
    const payload = dto.parse(
      (
        await c.query(
          "select id,resource,version from crm.records where tenant=$1 and id=$2",
          [m.tenant, job.record_id],
        )
      ).rows[0],
    );
    const lease = randomUUID();
    await c.query(
      "update crm.webhook_idempotency set state='leased',attempt=attempt+1,lease=$3,until_at=now()+interval '30 seconds' where tenant=$1 and id=$2",
      [m.tenant, id, lease],
    );
    return { job, payload, lease };
  });
  if (!claim) return "idle";
  const { job, payload, lease } = claim;
  const adapter = resolve(channels.parse(job.destination));
  let state: string;
  if (
    !hash(JSON.stringify(payload)).equals(job.payload_hash) ||
    (job.state === "leased" && !adapter.supportsKey)
  )
    state = "reconcile";
  else if (job.attempt >= 5) state = "dead";
  else {
    let status = 0;
    try {
      status = await adapter.send(payload, job.idempotency_key);
    } catch {
      status = 0;
    }
    state = outcome(status, job.attempt + 1, adapter.supportsKey);
  }
  return transaction(pool, identity, async (c, m) => {
    const r = await c.query(
      "update crm.webhook_idempotency set state=$4,lease=null,until_at=null,available=now()+($5 * interval '1 second') where tenant=$1 and id=$2 and lease=$3 returning id",
      [
        m.tenant,
        id,
        lease,
        state,
        2 ** Math.min(5, job.attempt) + Math.random(),
      ],
    );
    if (!r.rowCount) return "lost";
    if (state === "dead" || state === "reconcile")
      await c.query(
        "insert into crm.webhook_dlq(tenant,id,reason) values($1,$2,$3)",
        [m.tenant, id, state],
      );
    return state;
  });
}
export async function replay(c: PoolClient, m: Membership, id: string) {
  const r = await c.query(
    "update crm.webhook_idempotency set state='ready',attempt=0,available=now() where tenant=$1 and id=$2 and state='dead' and crm.record_ok(tenant,record_id,'replay') returning id",
    [m.tenant, id],
  );
  if (!r.rowCount) throw Error("Replay denied");
  await c.query("delete from crm.webhook_dlq where tenant=$1 and id=$2", [
    m.tenant,
    id,
  ]);
}
interface Queue {
  rPush(key: string, value: string): Promise<number>;
  lPop(key: string): Promise<string | null>;
}
export async function tick(
  pool: Pool,
  identity: Identity,
  queue: Queue,
  resolve?: (d: Channel) => Adapter,
) {
  const { topic, ids } = await transaction(pool, identity, async (c, m) => ({
    topic: "crm:jobs:" + m.tenant,
    ids: (
      await c.query<{ id: string }>(
        "select id from crm.webhook_idempotency where tenant=$1 and ((state='ready' and available<=now()) or (state='leased' and until_at<=now())) order by available limit 1",
        [m.tenant],
      )
    ).rows,
  }));
  for (const { id } of ids) await queue.rPush(topic, id);
  const id = await queue.lPop(topic);
  return id ? processJob(pool, identity, z.uuid().parse(id), resolve) : "idle";
}

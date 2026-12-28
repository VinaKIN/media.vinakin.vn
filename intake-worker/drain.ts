// Chạy phía máy chủ nội bộ. Không đóng gói cùng Worker nhận yêu cầu.
import {
  createDecipheriv,
  createHash,
  privateDecrypt,
  type KeyObject,
} from "node:crypto";
import { z } from "zod";
import { eventSchema, type Source, sourceHosts } from "../lib/web/contract";
import type { IntakeStore } from "../lib/web/intake";
import { pullSignature } from "./worker";
const packet = z.strictObject({
  lease: z.uuid(),
  items: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-f0-9]{64}$/),
        sealed: z.string().max(1500000),
        received: z.int().positive(),
      }),
    )
    .max(50),
});
const sealed = z.strictObject({
  version: z.string(),
  key: z.base64(),
  iv: z.base64(),
  data: z.base64(),
  tag: z.base64(),
});
const item = z.strictObject({
  source: z.enum(["web", "meta", "zalo"]),
  account: z.string(),
  event: z.string(),
  content: z.unknown(),
});
type Entry = z.infer<typeof item>;
export type Consumer = {
  enabled: boolean;
  origin: string;
  pullKey: string;
  keys: ReadonlyMap<string, KeyObject>;
  tenant: string;
  web: ReadonlyMap<string, Source>;
  store: IntakeStore;
  social?: (
    message: Entry,
    id: string,
    tenant: string,
  ) => Promise<"stored" | "duplicate" | "conflict">;
};
export async function drain(
  c: Consumer,
  send: typeof fetch = fetch,
  clock: () => number = Date.now,
) {
  if (
    !c.enabled ||
    !c.keys.size ||
    c.pullKey.length < 32 ||
    !z.uuid().safeParse(c.tenant).success
  )
    throw Error("DISABLED");
  const url = new URL(c.origin);
  if (
    url.protocol !== "https:" ||
    url.origin !== c.origin ||
    url.username ||
    url.password
  )
    throw Error("DISABLED");
  async function post(path: string, fields: object): Promise<unknown> {
    const stamp = String(Math.floor(clock() / 1000)),
      body = JSON.stringify(fields);
    const r = await send(c.origin + path, {
      method: "POST",
      body,
      headers: {
        "X-Vk-Timestamp": stamp,
        "X-Vk-Signature":
          "v1=" + pullSignature(c.pullKey, path, stamp, Buffer.from(body)),
      },
      signal: AbortSignal.timeout(15000),
      redirect: "error",
    });
    if (!r.ok) throw Error(r.status === 429 ? "RATE_LIMITED" : "UNAVAILABLE");
    return r.json();
  }
  const batch = packet.parse(await post("/pull", { limit: 50 }));
  const ids: string[] = [];
  for (const row of batch.items) {
    try {
      const box = sealed.parse(JSON.parse(row.sealed));
      const privateKey = c.keys.get(box.version);
      if (!privateKey) continue;
      const key = privateDecrypt(
        { key: privateKey, oaepHash: "sha256" },
        Buffer.from(box.key, "base64"),
      );
      if (
        Buffer.from(box.tag, "base64").length !== 16 ||
        Buffer.from(box.iv, "base64").length !== 12
      )
        continue;
      const dec = createDecipheriv(
        "aes-256-gcm",
        key,
        Buffer.from(box.iv, "base64"),
        { authTagLength: 16 },
      );
      dec.setAAD(Buffer.from(row.id));
      dec.setAuthTag(Buffer.from(box.tag, "base64"));
      const parsed = item.parse(
        JSON.parse(
          Buffer.concat([
            dec.update(Buffer.from(box.data, "base64")),
            dec.final(),
          ]).toString("utf8"),
        ),
      );
      const expected = createHash("sha256")
        .update(JSON.stringify([parsed.source, parsed.account, parsed.event]))
        .digest("hex");
      if (expected !== row.id) continue;
      if (parsed.source !== "web") {
        if (!c.social) continue;
        const result = await c.social(parsed, row.id, c.tenant);
        if (result === "stored" || result === "duplicate") ids.push(row.id);
        continue;
      }
      const source = c.web.get(parsed.account);
      if (!source) continue;
      const event = eventSchema.parse(parsed.content);
      if (
        event.event_id !== parsed.event ||
        (event.type === "dossier.upserted" &&
          !sourceHosts[source].includes(
            new URL(event.data.dossier_url).hostname,
          ))
      )
        continue;
      const result = await c.store.accept({
        tenant: c.tenant,
        source,
        event,
        contentHash: createHash("sha256")
          .update(JSON.stringify(event))
          .digest("hex"),
        receivedAt: new Date(row.received * 1000).toISOString(),
      });
      if (result === "stored" || result === "duplicate") ids.push(row.id);
    } catch {
      continue;
    } // Không ghi dữ liệu khách. Chưa ACK sẽ nhận lại sau khi hết thuê.
  }
  const ack = ids.length
    ? z
        .strictObject({ acknowledged: z.int().nonnegative().max(ids.length) })
        .parse(await post("/ack", { lease: batch.lease, ids })).acknowledged
    : 0;
  return {
    pulled: batch.items.length,
    acknowledged: ack,
    remaining: batch.items.length - ack,
  };
}

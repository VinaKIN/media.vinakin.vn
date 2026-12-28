// Binding riêng từng công ty, không nhận tenant hoặc tên miền từ client.
import {
  createHash,
  createHmac,
  timingSafeEqual,
  randomUUID,
  randomBytes,
  createCipheriv,
  publicEncrypt,
  constants,
} from "node:crypto";
import { z } from "zod";
import { verifySignature } from "../lib/web/signature";
import { eventSchema } from "../lib/web/contract";
const id = z.string().min(1).max(128);
const secret = z.string().min(32);
const config = z
  .strictObject({
    publicKey: z.string().min(1),
    keyVersion: id,
    pullKey: secret,
    web: z
      .array(z.strictObject({ account: id, keyId: id, secret }))
      .max(100)
      .default([]),
    meta: z
      .strictObject({ secret, verify: secret, pages: z.array(id).min(1) })
      .optional(),
    zalo: z
      .strictObject({ app: id, secret, accounts: z.array(id).min(1) })
      .optional(),
  })
  .refine((x) => new Set(x.web.map((w) => w.keyId)).size === x.web.length);
export type Config = z.infer<typeof config>;
interface Statement {
  bind(...args: (string | number)[]): Statement;
  all(): Promise<{ results: unknown[] }>;
  run(): Promise<{ success: boolean }>;
}
export interface QueueDatabase {
  prepare(sql: string): Statement;
  batch(commands: Statement[]): Promise<{ success: boolean }[]>;
}
export type Bindings = {
  ENABLED?: string;
  CONFIG?: string;
  QUEUE?: QueueDatabase;
  LIMITER?: { limit(args: { key: string }): Promise<{ success: boolean }> };
};
const hash = (s: string | Uint8Array) =>
  createHash("sha256").update(s).digest("hex");
const sign = (s: string, data: string | Uint8Array) =>
  createHmac("sha256", s).update(data).digest("hex");
const equal = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(hash(a), "hex"), Buffer.from(hash(b), "hex"));
export const pullSignature = (
  key: string,
  path: string,
  stamp: string,
  body: Uint8Array,
) => sign(key, ["POST", path, stamp, hash(body)].join("\n"));
export const zaloSignature = (
  app: string,
  secret: string,
  stamp: string,
  body: Uint8Array,
) =>
  createHash("sha256")
    .update(app)
    .update(body)
    .update(stamp)
    .update(secret)
    .digest("hex");
const metaEntry = z.object({
  id,
  changes: z
    .array(
      z.object({
        field: id,
        value: z.looseObject({
          leadgen_id: id.optional(),
          page_id: id.optional(),
          comment_id: id.optional(),
        }),
      }),
    )
    .default([]),
  messaging: z
    .array(z.looseObject({ message: z.looseObject({ mid: id }) }))
    .default([]),
});
const envelope = z.object({
  object: z.literal("page"),
  entry: z.array(metaEntry).min(1),
});
const zaloEvent = z.looseObject({
  app_id: id,
  timestamp: z.union([id, z.int()]),
  event_name: id,
  recipient: z.object({ id }),
  message: z.looseObject({ msg_id: id }),
});
type Item = {
  source: string;
  account: string;
  event: string;
  content: unknown;
};
class Rejected extends Error {
  constructor(readonly status: number) {
    super("REQUEST_REJECTED");
  }
}
function check(v: unknown, status = 400): asserts v {
  if (!v) throw new Rejected(status);
}
async function read(req: Request) {
  const reader = req.body?.getReader();
  check(reader);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 512 * 1024) {
      await reader.cancel();
      throw new Rejected(413);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
function parse(raw: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  } catch {
    throw new Rejected(400);
  }
}
export function verifyEvents(
  path: string,
  raw: Buffer,
  headers: Headers,
  conf: Config,
  now: number,
): Item[] {
  if (path === "/in/web") {
    check(conf.web.length, 503);
    const src = conf.web.find((w) => w.keyId === headers.get("x-vk-key-id"));
    check(
      src &&
        verifySignature(
          src.secret,
          headers.get("x-vk-timestamp") ?? "",
          raw,
          headers.get("x-vk-signature") ?? "",
          now,
        ),
      401,
    );
    const event = eventSchema.parse(parse(raw));
    return [
      {
        source: "web",
        account: src.account,
        event: event.event_id,
        content: event,
      },
    ];
  }
  if (path === "/in/meta") {
    const m = conf.meta;
    check(m, 503);
    check(
      equal(
        headers.get("x-hub-signature-256") ?? "",
        "sha256=" + sign(m.secret, raw),
      ),
      401,
    );
    const payload = envelope.parse(parse(raw));
    const items: Item[] = [];
    for (const e of payload.entry) {
      check(m.pages.includes(e.id), 403);
      check(e.messaging.length + e.changes.length);
      for (const msg of e.messaging)
        items.push({
          source: "meta",
          account: e.id,
          event: "msg:" + msg.message.mid,
          content: msg,
        });
      for (const change of e.changes) {
        const v = change.value;
        check(!v.page_id || v.page_id === e.id, 403);
        if (change.field === "leadgen") check(v.leadgen_id);
        items.push({
          source: "meta",
          account: e.id,
          event:
            change.field + ":" + (v.leadgen_id ?? hash(JSON.stringify(change))),
          content: change,
        });
      }
    }
    return items;
  }
  if (path === "/in/zalo") {
    const a = conf.zalo;
    check(a, 503);
    const stamps = [
      ...raw.toString("utf8").matchAll(/"timestamp"\s*:\s*"?(\d{13})"?/g),
    ];
    const stamp = stamps[0]?.[1];
    check(
      stamps.length === 1 &&
        stamp &&
        equal(
          headers.get("x-zevent-signature") ?? "",
          "mac=" + zaloSignature(a.app, a.secret, stamp, raw),
        ),
      401,
    );
    const ev = zaloEvent.parse(parse(raw));
    check(
      ev.app_id === a.app &&
        a.accounts.includes(ev.recipient.id) &&
        String(ev.timestamp) === stamp,
      403,
    );
    return [
      {
        source: "zalo",
        account: ev.recipient.id,
        event: ev.event_name + ":" + ev.message.msg_id,
        content: ev,
      },
    ];
  }
  throw new Rejected(503);
}
function seal(raw: string, id: string, c: Config) {
  const key = randomBytes(32),
    iv = randomBytes(12);
  const aes = createCipheriv("aes-256-gcm", key, iv);
  aes.setAAD(Buffer.from(id));
  const data = Buffer.concat([aes.update(raw, "utf8"), aes.final()]);
  const wrapped = publicEncrypt(
    {
      key: c.publicKey,
      oaepHash: "sha256",
      padding: constants.RSA_PKCS1_OAEP_PADDING,
    },
    key,
  );
  return JSON.stringify({
    version: c.keyVersion,
    key: wrapped.toString("base64"),
    iv: iv.toString("base64"),
    tag: aes.getAuthTag().toString("base64"),
    data: data.toString("base64"),
  });
}
export async function enqueue(
  db: QueueDatabase,
  items: Item[],
  c: Config,
  now: number,
) {
  check(items.length && items.length <= 1000, 413);
  const commands = items.map((item) => {
    const id = hash(JSON.stringify([item.source, item.account, item.event])),
      raw = JSON.stringify(item);
    return db
      .prepare(
        "INSERT INTO intake(id,digest,sealed,received) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET digest=excluded.digest",
      )
      .bind(id, hash(raw), seal(raw, id, c), now);
  });
  const results = await db.batch(commands);
  check(
    results.length === commands.length && results.every((x) => x.success),
    500,
  );
}
const success = () => Response.json({ ok: true });
export async function handle(
  req: Request,
  env: Bindings,
  now = Math.floor(Date.now() / 1000),
) {
  const url = new URL(req.url),
    path = url.pathname;
  if (
    ![
      "/in/web",
      "/in/meta",
      "/in/zalo",
      "/in/tiktok",
      "/pull",
      "/ack",
    ].includes(path)
  )
    return new Response(null, { status: 404 });
  const db = env.QUEUE,
    limiter = env.LIMITER;
  if (
    path === "/in/tiktok" ||
    env.ENABLED !== "yes" ||
    !env.CONFIG ||
    !db ||
    !limiter
  )
    return new Response(null, { status: 503 });
  let c: Config;
  try {
    c = config.parse(JSON.parse(env.CONFIG));
  } catch {
    return new Response(null, { status: 503 });
  }
  try {
    check(
      (
        await limiter.limit({
          key:
            path + ":" + hash(req.headers.get("cf-connecting-ip") ?? "local"),
        })
      ).success,
      429,
    );
    if (req.method === "GET" && path === "/in/meta") {
      check(c.meta, 503);
      const challenge = url.searchParams.get("hub.challenge");
      check(
        challenge &&
          url.searchParams.get("hub.mode") === "subscribe" &&
          equal(url.searchParams.get("hub.verify_token") ?? "", c.meta.verify),
        403,
      );
      return new Response(challenge, {
        headers: { "Content-Type": "text/plain" },
      });
    }
    check(req.method === "POST", 405);
    const raw = await read(req);
    if (path === "/pull" || path === "/ack") {
      const stamp = req.headers.get("x-vk-timestamp") ?? "";
      check(
        /^\d{10}$/.test(stamp) &&
          Math.abs(Number(stamp) - now) <= 300 &&
          equal(
            req.headers.get("x-vk-signature") ?? "",
            "v1=" + pullSignature(c.pullKey, path, stamp, raw),
          ),
        401,
      );
      if (path === "/pull") {
        const { limit } = z
          .strictObject({ limit: z.int().min(1).max(50) })
          .parse(parse(raw));
        const lease = randomUUID();
        const rows = await db
          .prepare(
            "UPDATE intake SET lease=?,expires=? WHERE id IN (SELECT id FROM intake WHERE sealed IS NOT NULL AND expires<=? AND received>? ORDER BY received,id LIMIT ?) RETURNING id,sealed,received",
          )
          .bind(lease, now + 300, now, now - 14 * 86400, limit)
          .all();
        return Response.json(
          { lease, items: rows.results },
          { headers: { "Cache-Control": "no-store" } },
        );
      }
      const receipt = z
        .strictObject({
          lease: z.uuid(),
          ids: z
            .array(z.string().regex(/^[a-f0-9]{64}$/))
            .min(1)
            .max(50),
        })
        .parse(parse(raw));
      const ack = await db
        .prepare(
          "UPDATE intake SET sealed=NULL,lease=NULL WHERE lease=? AND expires>? AND id IN (" +
            receipt.ids.map(() => "?").join(",") +
            ") RETURNING id",
        )
        .bind(receipt.lease, now, ...receipt.ids)
        .all();
      return Response.json({ acknowledged: ack.results.length });
    }
    await enqueue(db, verifyEvents(path, raw, req.headers, c, now), c, now);
    return success();
  } catch (e) {
    const status =
      e instanceof Rejected
        ? e.status
        : e instanceof z.ZodError
          ? 400
          : e instanceof Error && e.message.includes("EVENT_CONFLICT")
            ? 409
            : 500;
    return new Response(null, { status });
  }
}
const worker = {
  fetch: (req: Request, env: Bindings) => handle(req, env),
  async scheduled(_: unknown, env: Bindings) {
    if (env.ENABLED !== "yes" || !env.QUEUE) return;
    const result = await env.QUEUE.prepare(
      "DELETE FROM intake WHERE received<=? RETURNING sealed IS NOT NULL AS pending",
    )
      .bind(Math.floor(Date.now() / 1000) - 14 * 86400)
      .all();
    const count = result.results.filter(
      (r) => r && typeof r === "object" && "pending" in r && r.pending,
    ).length;
    if (count) console.warn("EXPIRED_UNACKNOWLEDGED", count);
  },
};
export default worker;

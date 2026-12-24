// Đầu nhận /api/intake/web. Kho lưu được truyền vào; kho PostgreSQL ở store.ts.
import { createHash } from "node:crypto";
import { eventSchema, parseBody, type Source, type WebEvent } from "./contract";
import type { Stage } from "./rules";
import { verifySignature, type IntakeKey } from "./signature";

export const maxBodyBytes = 32 * 1024;

export type Incoming = {
  tenant: string;
  source: Source;
  event: WebEvent;
  contentHash: string;
  receivedAt: string;
  stages?: Record<string, Stage>;
};
/** accept() chỉ được trả về sau khi sự kiện đã lưu bền vững. */
export type IntakeStore = {
  accept(incoming: Incoming): Promise<"stored" | "duplicate" | "conflict">;
};
export type IntakeDeps = {
  keys: IntakeKey[] | null;
  store: IntakeStore;
  allow(keyId: string): Promise<boolean>;
  now?: () => Date;
};

function reply(status: number, code: string) {
  return Response.json({ code }, { status, headers: { "Cache-Control": "no-store" } });
}

async function readCapped(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > maxBodyBytes) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = req.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function receive(req: Request, deps: IntakeDeps) {
  if (!deps.keys) return reply(503, "not_configured");
  if (req.method !== "POST") return reply(405, "method");
  // Máy chủ gọi máy chủ: yêu cầu từ trình duyệt luôn mang Origin.
  if (req.headers.has("origin")) return reply(401, "unauthorized");
  const type = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return reply(400, "content_type");
  try {
    const body = await readCapped(req);
    if (!body) return reply(413, "too_large");
    const now = (deps.now ?? (() => new Date()))();
    const key = deps.keys.find((k) => k.id === req.headers.get("x-vk-key-id"));
    if (
      !key ||
      !verifySignature(
        key.secret,
        req.headers.get("x-vk-timestamp") ?? "",
        body,
        req.headers.get("x-vk-signature") ?? "",
        Math.floor(now.getTime() / 1000),
      )
    )
      return reply(401, "unauthorized");
    if (!(await deps.allow(key.id))) return reply(429, "rate_limited");

    let json: unknown;
    try {
      json = parseBody(new TextDecoder("utf-8", { fatal: true }).decode(body));
    } catch {
      return reply(400, "invalid_json");
    }
    const parsed = eventSchema.safeParse(json);
    if (!parsed.success) return reply(400, "invalid_event");
    const event = parsed.data;
    if (
      event.type === "dossier.upserted" &&
      !key.hosts.includes(new URL(event.data.dossier_url).hostname)
    )
      return reply(400, "invalid_event");

    const result = await deps.store.accept({
      tenant: key.tenant,
      source: key.source,
      event,
      contentHash: createHash("sha256").update(body).digest("hex"),
      receivedAt: now.toISOString(),
      stages: key.stages,
    });
    if (result === "conflict") return reply(409, "conflict");
    return result === "duplicate" ? reply(200, "duplicate") : reply(202, "accepted");
  } catch {
    // Không ghi nội dung lỗi: thông báo của DB có thể chứa dữ liệu cá nhân.
    console.warn("crm.intake_failed");
    return reply(503, "unavailable");
  }
}

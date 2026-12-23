// Chỉ chạy trên máy chủ.
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { sources } from "./contract";
import { stages, type Stage } from "./rules";

export const maxSkewSeconds = 300;

export function sign(secret: string, timestamp: string, body: string | Uint8Array) {
  return createHmac("sha256", secret).update(timestamp + ".").update(body).digest("hex");
}

export function verifySignature(
  secret: string,
  timestamp: string,
  body: Uint8Array,
  header: string,
  nowSeconds: number,
) {
  if (!/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > maxSkewSeconds) return false;
  const match = /^v1=([0-9a-f]{64})$/.exec(header);
  if (!match) return false;
  return timingSafeEqual(
    Buffer.from(match[1], "hex"),
    Buffer.from(sign(secret, timestamp, body), "hex"),
  );
}

const key = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  secret: z.string().min(32),
  source: z.enum(sources),
  tenant: z.uuid(),
  hosts: z.array(z.string().min(3)).min(1),
  // Giá trị giai đoạn riêng của web → mã chuẩn.
  stages: z.record(z.string(), z.enum(stages.map((s) => s.id) as [Stage, ...Stage[]])).optional(),
});
export type IntakeKey = z.infer<typeof key>;

/** null khi chưa bật hoặc cấu hình thiếu/sai: nơi gọi trả 503. */
export function intakeKeys(env: Record<string, string | undefined>): IntakeKey[] | null {
  if (env.CRM_INTAKE !== "enabled" || !env.CRM_INTAKE_KEYS) return null;
  try {
    const keys = z.array(key).min(1).parse(JSON.parse(env.CRM_INTAKE_KEYS));
    return new Set(keys.map((k) => k.id)).size === keys.length ? keys : null;
  } catch {
    return null;
  }
}

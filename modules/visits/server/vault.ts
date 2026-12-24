import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import type { Config } from "../logic/routes";
export type Policy = { key: Buffer; notice: string; revision: string; days: number; config: Config };
export function settings(env = process.env): Policy | undefined {
  if (env.CRM_GROUP_MODE !== "authenticated" || env.CRM_VISITS_ENABLED !== "enabled") return;
  const key = Buffer.from(env.CRM_VISITS_KEY ?? "", "base64");
  const days = Number(env.CRM_VISITS_RETENTION_DAYS);
  const notice = env.CRM_VISITS_NOTICE?.trim(),
    revision = env.CRM_VISITS_POLICY?.trim();
  if (!notice || !revision || key.length !== 32 || !Number.isSafeInteger(days) || days <= 0) return;
  const threshold = (value?: string) =>
    Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null;
  return {
    key,
    days,
    notice,
    revision,
    config: {
      radius: threshold(env.CRM_VISITS_RADIUS_M),
      accuracy: threshold(env.CRM_VISITS_ACCURACY_M),
      minimum: threshold(env.CRM_VISITS_MINUTES),
      skew: threshold(env.CRM_VISITS_SKEW_MINUTES),
    },
  };
}
export function vault(secret: Buffer, tenant: string) {
  const derive = (use: string) =>
    createHmac("sha256", secret)
      .update(tenant + ":" + use)
      .digest();
  const key = derive("body");
  return {
    digest: (value: string | Buffer) => createHmac("sha256", derive("digest")).update(value).digest(),
    seal(label: string, value: unknown) {
      const iv = randomBytes(12),
        c = createCipheriv("aes-256-gcm", key, iv);
      c.setAAD(Buffer.from(label));
      const data = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
      return Buffer.concat([iv, c.getAuthTag(), data]);
    },
    read(label: string, body: Buffer): unknown {
      const d = createDecipheriv("aes-256-gcm", key, body.subarray(0, 12));
      d.setAAD(Buffer.from(label));
      d.setAuthTag(body.subarray(12, 28));
      return JSON.parse(Buffer.concat([d.update(body.subarray(28)), d.final()]).toString("utf8"));
    },
  };
}
export const capture = z.strictObject({
  deviceAt: z.string(),
  offline: z.boolean(),
  position: z.strictObject({ lat: z.number(), lng: z.number(), accuracy: z.number() }).optional(),
  photo: z.string().optional(),
});
export async function cleanPhoto(data: string) {
  if (!/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+={0,2}$/.test(data)) throw Error("photo");
  const raw = Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
  if (raw[0] !== 255 || raw[1] !== 216) throw Error("photo");
  const file = sharp(raw, { limitInputPixels: 2400000, failOn: "warning" });
  const { width, height, format } = await file.metadata();
  if (format !== "jpeg" || Math.min(width, height) < 64) throw Error("photo");
  // Re-encode without metadata or trailing bytes, including any embedded GPS.
  return file
    .rotate()
    .resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
}

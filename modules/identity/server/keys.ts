// Khóa mã hóa bí mật của mã 6 số. Khóa nằm ở tệp riêng trên máy chủ, tách khỏi cơ sở dữ liệu và bản sao lưu.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { KeyService } from "../../../lib/crm/security";

export const keyVersion = "file-1";
export function seal(key: Buffer, purpose: string, plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(purpose));
  return Buffer.concat([iv, c.update(plain, "utf8"), c.final(), c.getAuthTag()]);
}
export const keyService = (key: Buffer): KeyService => ({
  async decrypt(ciphertext, version, purpose) {
    if (version !== keyVersion || ciphertext.length < 29) throw Error("Unknown key");
    const d = createDecipheriv("aes-256-gcm", key, ciphertext.subarray(0, 12)).setAAD(Buffer.from(purpose));
    d.setAuthTag(ciphertext.subarray(-16));
    return Buffer.concat([d.update(ciphertext.subarray(12, -16)), d.final()]);
  },
});

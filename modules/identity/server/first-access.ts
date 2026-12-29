import { readFileSync } from "node:fs";
import { createHmac, randomInt } from "node:crypto";
import type { Pool } from "pg";
import type { Settings } from "./config";
import { digest } from "./session";

type Letter = { to: string; subject: string; text: string };
export type Transport = (letter: Letter) => Promise<boolean>;

// Không gọi kênh thật nếu chưa bật, thiếu khóa hoặc không có đường dẫn HTTPS cố định.
export function firstTransport(env = process.env): Transport | undefined {
  if (env.CRM_FIRST_ACCESS_MAIL !== "enabled") return;
  const url = URL.parse(env.CRM_FIRST_ACCESS_RELAY || "");
  const file = env.CRM_FIRST_ACCESS_TOKEN_FILE;
  if (!url || url.protocol !== "https:" || url.username || url.password || url.search || url.hash || !file) return;
  let secret: string;
  try {
    secret = readFileSync(file, "utf8").trim();
  } catch { return; }
  if (!secret || /[\r\n]/.test(secret)) return;
  return async (letter) => {
    const response = await fetch(url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + secret },
      body: JSON.stringify(letter),
    });
    await response.body?.cancel();
    return response.ok;
  };
}

async function deliver(s: Settings, send: Transport | undefined, to: string, digits?: string) {
  if (!send || !to.endsWith("@" + s.domain) || /[\s,;<>]/.test(to) || to.split("@").length !== 2) return false;
  try {
    return await send({
      to,
      subject: digits ? "Xác nhận truy cập VinaKIN lần đầu" : "Thư mời sử dụng VinaKIN",
      text: digits
        ? "Mã xác nhận VinaKIN của bạn là " + digits + ". Mã có hiệu lực 5 phút và chỉ dùng một lần. Không chia sẻ mã. Nếu bạn không yêu cầu, hãy báo quản trị viên."
        : "Tài khoản công ty của bạn đã sẵn sàng. Mở " + s.origin + "/dang-nhap và chọn đúng tài khoản Google công ty. Sau đó nhập mã 6 số từ thư xác nhận. Nếu cần hỗ trợ, liên hệ quản trị viên VinaKIN.",
    });
  } catch { return false; }
}

// Chỉ chạy sau khi thao tác ghi được xác nhận. Phiếu chờ không tạo hàng đợi.
export async function sendNextInvitation(pool: Pool, s: Settings, send: Transport | undefined) {
  if (!send || !s.key) return false;
  const row = (await pool.query("select * from authn.first_claim()")).rows[0];
  if (!row) return false;
  const ok = await deliver(s, send, row.mail);
  await pool.query("select authn.first_receipt($1,$2)", [row.ticket, ok]);
  return true;
}

export function firstProof(key: Buffer, browser: string, digits: string) {
  return createHmac("sha256", key).update("vinakin/first-access/v1/" + browser + "/" + digits).digest();
}
export async function issueFirstCode(pool: Pool, s: Settings, browser: string, send: Transport | undefined): Promise<string> {
  if (!send || !s.key) return "unavailable";
  const code = String(randomInt(1000000)).padStart(6, "0");
  const proof = firstProof(s.key, browser, code);
  const key = digest(browser);
  const row = (await pool.query("select * from authn.first_code($1,$2)", [key, proof])).rows[0];
  if (!row) return "expired";
  if (row.wait_seconds === -1) return issueFirstCode(pool, s, browser, send);
  if (row.wait_seconds) return "wait";
  const ok = await deliver(s, send, row.mail, code);
  const receipt = await pool.query("select authn.first_delivered($1,$2,$3) ok", [key, proof, ok]);
  return ok && receipt.rows[0]?.ok ? "sent" : "failed";
}

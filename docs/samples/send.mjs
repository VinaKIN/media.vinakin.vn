// Mã mẫu Node (18+), không thư viện ngoài. Chỉ chạy trên máy chủ web.
import { createHmac } from "node:crypto";

/** body là chuỗi đã JSON.stringify một lần; gửi lại thì dùng đúng chuỗi đó. */
export function buildRequest(url, { keyId, secret }, body, now = Date.now()) {
  const timestamp = String(Math.floor(now / 1000));
  const signature = createHmac("sha256", secret).update(timestamp + "." + body).digest("hex");
  return new Request(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-vk-key-id": keyId,
      "x-vk-timestamp": timestamp,
      "x-vk-signature": "v1=" + signature,
    },
    body,
  });
}

/** "done": CRM đã nhận. "retry": gửi lại theo lịch. "stop": sửa dữ liệu, không gửi lại. */
export async function send(url, key, body) {
  let status = 0;
  try {
    const request = buildRequest(url, key, body);
    status = (await fetch(request, { redirect: "error", signal: AbortSignal.timeout(8000) })).status;
  } catch {
    return "retry";
  }
  if (status === 200 || status === 202) return "done";
  return [400, 405, 409, 413].includes(status) ? "stop" : "retry";
}

export const retryMinutes = [1, 5, 30, 120, 720];

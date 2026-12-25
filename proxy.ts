import { NextResponse, type NextRequest } from "next/server";
import { webLogin } from "./modules/identity/server/config";

// Chỉ khi có đăng nhập thật: trang không chạy mã lạ và không bị nhúng vào trang khác.
export function proxy(request: NextRequest) {
  if (!webLogin()) return NextResponse.next();
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self' https://accounts.google.com",
    "frame-ancestors 'none'",
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  // Giữ Origin cho biểu mẫu đăng nhập, không gửi đường dẫn ra ngoài.
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = { matcher: ["/crm/:path*", "/hr/:path*", "/dang-nhap", "/tai-khoan/:path*"] };

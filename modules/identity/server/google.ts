// Google Workspace OIDC: mã một lần kèm PKCE. Máy chủ web chỉ gọi hai địa chỉ của Google ở tệp này.
import { createHash } from "node:crypto";
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import { z } from "zod";
import type { Settings } from "./config";

export type Provider = { authorize: string; token: string; issuer: string[]; keys: JWTVerifyGetKey };
let provider: Provider | undefined;
export const google = () =>
  (provider ??= {
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    keys: createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs")),
  });
// Google không trả lời, hoặc cấu hình ứng dụng sai: khác với việc người dùng không được vào.
export class ProviderDown extends Error {}

export const callback = (s: Settings) => s.origin + "/api/auth/callback";
export function authorizeUrl(p: Provider, s: Settings, state: string, nonce: string, verifier: string) {
  const url = new URL(p.authorize);
  url.search = new URLSearchParams({
    client_id: s.clientId,
    redirect_uri: callback(s),
    response_type: "code",
    scope: "openid email",
    state,
    nonce,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    hd: s.domain,
    prompt: "select_account",
  }).toString();
  return url.href;
}

const claims = z.object({
  sub: z.string().min(1).max(255),
  email: z.string().max(254).toLowerCase().pipe(z.email()),
  email_verified: z.literal(true),
  hd: z.string(),
  nonce: z.string(),
  azp: z.string().optional(),
});
// undefined: mã hoặc token không hợp lệ, hoặc không thuộc công ty.
export async function exchange(p: Provider, s: Settings, code: string, verifier: string, nonce: string) {
  let raw: unknown;
  try {
    const r = await fetch(p.token, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
        client_id: s.clientId,
        client_secret: s.secret,
        redirect_uri: callback(s),
      }),
    });
    raw = await r.json();
    if (!r.ok) {
      if (z.object({ error: z.literal("invalid_grant") }).safeParse(raw).success) return;
      throw new ProviderDown();
    }
  } catch {
    throw new ProviderDown();
  }
  const token = z.object({ id_token: z.string().max(20000) }).safeParse(raw).data?.id_token;
  if (!token) return;
  try {
    const { payload } = await jwtVerify(token, p.keys, {
      issuer: p.issuer,
      audience: s.clientId,
      algorithms: ["RS256"],
      clockTolerance: 30,
      maxTokenAge: "10m",
      requiredClaims: ["exp", "iat", "sub", "aud", "iss"],
    });
    const c = claims.safeParse(payload).data;
    if (!c || c.nonce !== nonce || c.hd !== s.domain || !c.email.endsWith("@" + s.domain) || (c.azp && c.azp !== s.clientId)) return;
    return { sub: c.sub, email: c.email };
  } catch (e) {
    // Lỗi kiểm token là lỗi của jose; còn lại, và hết giờ tải khóa, là mất kết nối.
    if (e instanceof errors.JOSEError && !(e instanceof errors.JWKSTimeout) && e.code !== "ERR_JOSE_GENERIC") return;
    throw new ProviderDown();
  }
}

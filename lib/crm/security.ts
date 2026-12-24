import { createHash } from "node:crypto";
import { jwtVerify, type JWTVerifyGetKey } from "jose";
import { verify } from "otplib";
import { z } from "zod";
import type { Pool, PoolClient } from "pg";
export const roles = ["director", "manager", "sale", "dealer"] as const;
export type Membership = {
  position: (typeof roles)[number];
  tenant: string;
  actor: string;
  team: string | null;
  dealer: string | null;
  enabled: boolean;
};
export type RecordRef = {
  tenant: string;
  id: string;
  resource: string;
  assignee: string | null;
  shared: string | null;
  team: string | null;
};
export function can(
  m: Membership,
  r: RecordRef,
  grants: ReadonlySet<string>,
  op: string,
) {
  if (
    !m.enabled ||
    ["cost", "cost_ledger", "grants"].includes(r.resource) ||
    (m.position === "dealer" &&
      (op !== "read" || ["project", "report"].includes(r.resource))) ||
    m.tenant !== r.tenant ||
    !grants.has(r.resource + ":" + op) ||
    ![
      "read",
      "create",
      "update",
      "delete",
      "approve",
      "export",
      "ai",
      "replay",
    ].includes(op)
  )
    return false;
  return (
    m.position === "director" ||
    (m.position === "manager" && !!m.team && m.team === r.team) ||
    (m.position === "sale" &&
      m.actor === r.assignee &&
      (op !== "create" || m.team === r.team)) ||
    (m.position === "dealer" && !!m.dealer && m.dealer === r.shared)
  );
}
export const resource = z.enum([
  "customer",
  "contact",
  "deal",
  "activity",
  "project",
  "quote",
  "order",
  "product",
  "category",
  "pricing",
  "report",
]);
export const dto = z.object({
  id: z.uuid(),
  resource,
  version: z.number().int().positive(),
});
export const session = z.object({
  sid: z.uuid(),
  sub: z.uuid(),
  cnf: z.object({ "x5t#S256": z.string().min(40) }),
  iat: z.number(),
  exp: z.number(),
  nbf: z.number(),
});
export type Identity = z.infer<typeof session>;
export async function authenticate(
  token: string,
  cert: string,
  issuer: string,
  audience: string,
  key: JWTVerifyGetKey,
) {
  if (!issuer.startsWith("https://") || !audience || !cert)
    throw Error("Unauthorized");
  const { payload } = await jwtVerify(token, key, {
    issuer,
    audience,
    algorithms: ["RS256"],
    maxTokenAge: "10m",
    requiredClaims: ["exp", "nbf", "sub", "iat"],
  });
  const claims = session.parse(payload);
  if (claims.exp - claims.iat > 600 || claims.cnf["x5t#S256"] !== cert)
    throw Error("Reauthentication required");
  return claims;
}
export async function transaction<T>(
  pool: Pool,
  identity: Identity,
  work: (db: PoolClient, m: Membership) => Promise<T>,
) {
  const c = await pool.connect();
  // The pool stops listening while a client is borrowed; the query itself still rejects.
  const ignore = () => undefined;
  c.on("error", ignore);
  try {
    await c.query("begin");
    const bound = await c.query("select crm.bind_session($1,$2,$3) ok", [
      identity.sid,
      identity.sub,
      identity.cnf["x5t#S256"],
    ]);
    if (!bound.rows[0]?.ok) {
      console.warn("crm.membership_denied");
      throw Error("Unauthorized");
    }
    const m = await c.query<Membership>("select * from crm.identity()");
    if (!m.rowCount || !roles.includes(m.rows[0].position))
      throw Error("Denied");
    const result = await work(c, m.rows[0]);
    await c.query("commit");
    return result;
  } catch (error) {
    await c.query("rollback");
    throw error;
  } finally {
    c.release();
    c.off("error", ignore);
  }
}
export const hash = (value: string) =>
  createHash("sha256").update(value).digest();
export interface KeyService {
  decrypt(
    ciphertext: Buffer,
    keyVersion: string,
    purpose: string,
  ): Promise<Buffer>;
}
export async function totp(
  db: PoolClient,
  actor: string,
  token: string,
  kms?: KeyService,
) {
  if (!kms) return false;
  const { rows } = await db.query<{
    cipher: Buffer;
    key_version: string;
    last_step: string;
  }>("select * from authn.factor where actor=$1 for update", [actor]);
  const row = rows[0];
  if (!row) return false;
  const budget = await db.query(
    "update authn.factor set attempts=case when reset_at<=now() then 1 else attempts+1 end,reset_at=case when reset_at<=now() then now()+interval '5 minutes' else reset_at end where actor=$1 and (attempts<5 or reset_at<=now()) returning actor",
    [actor],
  );
  if (!budget.rowCount || !/^\d{6}$/.test(token)) return false;
  const secret = await kms.decrypt(
    row.cipher,
    row.key_version,
    "totp:" + actor,
  );
  try {
    const epoch = Math.floor(Date.now() / 1000),
      step = Math.floor(epoch / 30);
    if (
      step <= Number(row.last_step) ||
      !(
        await verify({
          secret: secret.toString(),
          token,
          epoch,
          period: 30,
          epochTolerance: 0,
        })
      ).valid
    )
      return false;
    await db.query(
      "update authn.factor set last_step=$2, attempts=0 where actor=$1",
      [actor, step],
    );
    return true;
  } finally {
    secret.fill(0);
  }
}
export const cookiePolicy = {
  httpOnly: true,
  secure: true,
  sameSite: "strict",
  path: "/",
} as const;
export async function recover(db: PoolClient, actor: string, code: string) {
  if (code.length < 32) return false;
  return (
    (
      await db.query(
        "delete from authn.recovery where actor=$1 and digest=$2",
        [actor, hash(code)],
      )
    ).rowCount === 1
  );
}
export type AuditRow = {
  tenant: string;
  seq: string;
  actor: string;
  record_id: string;
  event: string;
  at_us: string;
  prev_hash: Buffer;
  row_hash: Buffer;
};
export function verifyChain(
  rows: AuditRow[],
  checkpoint: { tenant: string; seq: number; hash: string },
) {
  let prev = Buffer.alloc(32);
  for (const [i, x] of rows.entries()) {
    if (
      x.tenant !== checkpoint.tenant ||
      Number(x.seq) !== i + 1 ||
      !prev.equals(x.prev_hash)
    )
      return false;
    const digest = createHash("sha256")
      .update(prev)
      .update(
        ["v1", x.tenant, x.seq, x.actor, x.record_id, x.event, x.at_us].join(
          "|",
        ),
        "utf8",
      )
      .digest();
    if (!digest.equals(x.row_hash)) return false;
    prev = digest;
  }
  return (
    rows.length === checkpoint.seq && prev.toString("hex") === checkpoint.hash
  );
}

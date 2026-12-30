// Chỉ dùng ở máy chủ. Kho riêng có kết nối và khóa độc lập với sổ nhân viên.
import { createHmac } from "node:crypto";
import { z } from "zod";
import type { Pool } from "pg";
import { open, seal } from "./people";
const word = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((v) => !/^[-+=@]/.test(v));
const bundles = {
  identity: z
    .strictObject({
      kind: z.enum(["CCCD", "Hộ chiếu"]),
      number: word,
      issued: z.iso.date(),
      issuer: word,
      until: z.iso.date().optional(),
    })
    .refine((x) => !x.until || x.until >= x.issued),
  insurance: z.strictObject({
    number: word,
    since: z.iso.date(),
    status: z.enum(["Đang tham gia", "Tạm dừng", "Đã dừng"]),
  }),
  bank: z.strictObject({
    bank: word,
    holder: word,
    number: z.string().regex(/^\d{1,40}$/),
  }),
};
const request = z.strictObject({
  id: z.string().regex(/^[A-Z0-9][A-Z0-9_-]{1,23}$/),
  request: z.uuid(),
  section: z.enum(["identity", "insurance", "bank"]),
  op: z.enum(["save", "reveal"]),
  purpose: z.enum([
    "Đối chiếu hồ sơ",
    "Kiểm tra chính chủ",
    "Đối soát kế toán",
  ]),
  revision: z.number().int().nonnegative(),
  value: z.unknown().optional(),
});
type Session = {
  tenant: string;
  actor: string;
  person: string;
  role: "hr" | "accountant" | "director" | "employee";
};
type Services = {
  privatePool: Pool;
  privateKey: Buffer;
  session: () => Promise<Session | null>;
  // Kiểm tra phạm vi, phiên hoạt động, đồng ý theo mục đích và quyền ghi riêng tại nguồn.
  authorized: (
    session: Session,
    access: Omit<z.infer<typeof request>, "value">,
  ) => Promise<boolean>;
};
export async function protectedRecord(
  services: Services | undefined,
  body: unknown,
) {
  const deny = (error: string) => ({ ok: false as const, error });
  if (!services || services.privateKey?.length !== 32) return deny("DISABLED");
  try {
    const session = await services.session(),
      result = request.safeParse(body);
    if (
      !session ||
      !["hr", "accountant", "director", "employee"].includes(session.role) ||
      !session.tenant ||
      !session.actor ||
      !session.person
    )
      return deny("FORBIDDEN");
    if (!result.success) return deny("INVALID_INPUT");
    const { value, ...access } = result.data;
    const { tenant, actor, role, person } = session;
    const { id, op, section, revision, purpose, request: key } = access;
    if (
      (role === "employee" && id !== person) ||
      (purpose === "Kiểm tra chính chủ" && id !== person) ||
      (purpose === "Đối soát kế toán" &&
        role !== "accountant" &&
        role !== "director") ||
      (op === "save" && (purpose !== "Đối chiếu hồ sơ" || id === person)) ||
      (op === "save" && role !== "hr") ||
      !(await services.authorized(session, access))
    )
      return deny("FORBIDDEN");
    const validated = bundles[section].safeParse(value);
    if (op === "save" ? !validated.success : value !== undefined)
      return deny("INVALID_INPUT");
    const label = JSON.stringify([tenant, id, section]);
    const digest = createHmac("sha256", services.privateKey)
      .update(JSON.stringify([actor, role, access, validated.data]))
      .digest();
    const c = await services.privatePool.connect();
    try {
      await c.query("BEGIN");
      const fail = async (code: string) => {
        await c.query("ROLLBACK");
        return deny(code);
      };
      const {
        rows: [scope],
      } = await c.query<{ name: string; path: string }>(
        "select current_schema() as name, current_setting('search_path') as path",
      );
      if (
        !/^hr_private(_[a-f0-9]{32})?$/.test(scope.name) ||
        scope.path !== scope.name
      )
        return await fail("DISABLED");
      // Tên có hậu tố chỉ dùng được trên cụm thử tại máy, đúng tổ chức và kết nối.
      if (scope.name !== "hr_private") {
        const url = services.privatePool.options.connectionString;
        if (
          process.env.NODE_ENV === "production" ||
          !url ||
          process.env.TEST_PG_URL !== url ||
          !["127.0.0.1", "localhost"].includes(new URL(url).hostname) ||
          scope.name !== "hr_private_" + tenant.replaceAll("-", "")
        )
          return await fail("DISABLED");
      }
      if (scope.name === "hr_private") {
        const {
          rows: [security],
        } = await c.query<{ ok: boolean }>(`
          select not r.rolsuper and not r.rolbypassrls
          and pg_catalog.current_setting('row_security')='on'
          and not exists (select 1 from pg_catalog.pg_class
             where relnamespace=pg_catalog.pg_my_temp_schema() and relname in ('records','audit'))
          and not has_schema_privilege(current_user,'hr_private','CREATE')
          and not has_table_privilege(current_user,'hr_private.audit','DELETE,UPDATE,TRUNCATE')
          and not has_table_privilege(current_user,'hr_private.records','DELETE,TRUNCATE')
          and 2=(select count(*) from pg_catalog.pg_class c
             where c.relnamespace='hr_private'::regnamespace and c.relname in ('audit','records')
             and c.relkind='r' and c.relrowsecurity and c.relforcerowsecurity and not pg_has_role(current_user,c.relowner,'MEMBER'))
          as ok from pg_catalog.pg_roles r where r.rolname=current_user`);
        if (!security?.ok) return await fail("DISABLED");
      }
      await c.query("select set_config('app.tenant',$1,true)", [tenant]);
      await c.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [
        label,
      ]);
      // Quyền có thể bị thu hồi trong lúc chờ khóa.
      if (!(await services.authorized(session, access)))
        return await fail("FORBIDDEN");
      const existing = await c.query<{ digest: Buffer; revision: number }>(
        "select digest,revision from audit where tenant=$1 and request=$2",
        [tenant, key],
      );
      if (existing.rows.length) {
        if (!existing.rows[0].digest.equals(digest))
          return await fail("IDEMPOTENCY_MISMATCH");
        if (op === "reveal") return await fail("REAUTH_REQUIRED");
        await c.query("COMMIT");
        return { ok: true as const, revision: existing.rows[0].revision };
      }
      const record = (
        await c.query<{ payload: Buffer; revision: number }>(
          "select payload,revision from records where tenant=$1 and employee=$2 and section=$3 for update",
          [tenant, id, section],
        )
      ).rows[0];
      if (revision !== (record?.revision ?? 0))
        return await fail("VERSION_CONFLICT");
      if (!record && op === "reveal") return await fail("NOT_FOUND");
      const next = op === "save" ? revision + 1 : revision;
      let revealed;
      if (op === "save") {
        const payload = seal(
          services.privateKey,
          label + "/" + next,
          Buffer.from(JSON.stringify(validated.data)),
        );
        await c.query(
          "insert into records(tenant,employee,section,revision,payload) values($1,$2,$3,$4,$5) on conflict(tenant,employee,section) do update set revision=excluded.revision,payload=excluded.payload",
          [tenant, id, section, next, payload],
        );
      } else {
        revealed = bundles[section].parse(
          JSON.parse(
            open(
              services.privateKey,
              label + "/" + revision,
              record.payload,
            ).toString("utf8"),
          ),
        );
      }
      await c.query(
        "insert into audit(tenant,request,actor,employee,section,purpose,operation,revision,digest) values($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [tenant, key, actor, id, section, purpose, op, next, digest],
      );
      await c.query("COMMIT");
      return {
        ok: true as const,
        revision: next,
        ...(revealed ? { value: revealed } : {}),
      };
    } catch {
      await c.query("ROLLBACK");
      return deny("UPSTREAM_DOWN");
    } finally {
      c.release();
    }
  } catch {
    return deny("UNAVAILABLE");
  }
}

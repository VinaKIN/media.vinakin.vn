import { standardActions } from "../../logic/standards";
import {
  contractSchema,
  orderSchema,
  gearSchema,
  studySchema,
} from "../../logic/people-data";
import { personalActions } from "../../logic/personal";
import { photoSlot } from "../../logic/people-data";
// Bộ xử lý nội bộ, chưa nối HTTP. Phiên và quyền được lấy lại trên máy chủ.
import {
  createCipheriv,
  createHash,
  createDecipheriv,
  createHmac,
  randomBytes,
  randomUUID,
} from "node:crypto";
import type { Pool } from "pg";
import { z } from "zod";
import { schema, type Book } from "../../logic/model";
import { applyChange } from "../../logic/directory";
import { metadata } from "../../logic/attachments";
import { extraFieldSchema, topics, targets } from "../../logic/people-data";
const code = z.string().regex(/^[A-Z0-9][A-Z0-9_-]{1,23}$/);
const field = z.string().trim().min(1).max(100);
const record = z.record(
  z.string().regex(/^[A-Za-z][A-Za-z0-9]{0,48}$/),
  z.string().max(100),
);
const rows = z.array(record).min(1).max(500);
const action = z.discriminatedUnion("kind", [
  ...personalActions,
  ...standardActions,
  z.strictObject({ kind: z.literal("dispatch"), target: z.enum(targets) }),
  z.strictObject({
    kind: z.literal("stage"),
    exit: z.boolean(),
    from: z.number().int().min(0).max(5),
    confirmed: z.literal(true),
  }),
  z.strictObject({ kind: z.literal("contract"), value: contractSchema }),
  z.strictObject({ kind: z.literal("order"), value: orderSchema }),
  z.strictObject({ kind: z.literal("gear"), value: gearSchema }),
  z.strictObject({ kind: z.literal("course"), value: studySchema }),
  z.strictObject({
    kind: z.enum(["return", "receive"]),
    index: z.number().int().nonnegative(),
    condition: field.optional(),
  }),
  z.strictObject({
    kind: z.literal("submitPhoto"),
    slot: photoSlot,
    caption: z.string().trim().max(100).optional(),
  }),
  z.strictObject({
    kind: z.literal("readPhoto"),
    slot: photoSlot,
    index: z.number().int().nonnegative(),
  }),
  z.strictObject({
    kind: z.literal("request"),
    item: field,
    due: z.iso.date().or(z.literal("")),
  }),
  z.strictObject({
    kind: z.enum(["verify", "returnFile", "reply"]),
    index: z.number().int().nonnegative(),
    text: field,
  }),
  z.strictObject({ kind: z.literal("submitFile"), item: field }),
  z.strictObject({
    kind: z.literal("readFile"),
    index: z.number().int().nonnegative(),
    version: z.number().int().nonnegative(),
  }),
  z.strictObject({ kind: z.literal("field"), field: extraFieldSchema }),
  z.strictObject({
    kind: z.literal("catalog"),
    key: field,
    values: z.array(field).min(1).max(100),
  }),
  z.strictObject({
    kind: z.literal("import"),
    mode: z.enum(["create", "both", "update"]),
    rows,
  }),
  z.strictObject({
    kind: z.literal("stageBatch"),
    topic: z.enum(topics),
    rows,
  }),
  z.strictObject({
    kind: z.enum(["applyBatch", "cancelBatch"]),
    batch: z.number().int().positive(),
  }),
]);
const input = z.strictObject({
  key: z.uuid(),
  version: z.number().int().nonnegative(),
  id: code.or(z.literal("")),
  action,
});
type Session = {
  tenant: string;
  user: string;
  person: string;
  permission: "manage" | "self";
  configure: boolean;
  files: boolean;
};
type Services = {
  pool: Pool;
  key: Buffer;
  session: () => Promise<Session | null>;
  scan: (file: File) => Promise<"clean" | "blocked">;
  now: () => string;
};
type Result =
  | { ok: true; version: number; data: { file?: Buffer } }
  | { ok: false; error: string; ref: string };
function fail(error: string): Result {
  return { ok: false, error, ref: randomUUID() };
}
export function seal(key: Buffer, label: string, bytes: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(label));
  const payload = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), payload]);
}
export function open(key: Buffer, label: string, data: Buffer) {
  const cipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  cipher.setAAD(Buffer.from(label));
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]);
}
export function packBook(key: Buffer, tenant: string, b: Book) {
  return seal(
    key,
    tenant + "/people",
    Buffer.from(JSON.stringify(schema.parse(b))),
  );
}
export async function peopleCommand(
  s: Services | undefined,
  body: unknown,
  file?: File,
): Promise<Result> {
  if (!s || s.key.length !== 32) return fail("DISABLED");
  try {
    const user = await s.session();
    if (!user) return fail("NO_SESSION");
    const parsed = input.safeParse(body);
    if (!parsed.success) return fail("INVALID_INPUT");
    const { key, version, id, action: a } = parsed.data;
    const { tenant, user: actor, permission, person } = user;
    const self = permission === "self";
    const global = [
      "import",
      "undoUpdate",
      "stageBatch",
      "cancelBatch",
      "applyBatch",
      "field",
      "catalog",
    ].includes(a.kind);
    if (
      global !== !id ||
      !["self", "manage"].includes(permission) ||
      !tenant ||
      !actor ||
      !person ||
      (self &&
        (id !== person ||
          ![
            "submitFile",
            "readFile",
            "reply",
            "about",
            "suggestContact",
            "submitPhoto",
            "choosePhoto",
            "readPhoto",
          ].includes(a.kind))) ||
      (["catalog", "field", "dispatch"].includes(a.kind) && !user.configure) ||
      ([
        "readFile",
        "verify",
        "original",
        "returnFile",
        "submitFile",
        "submitPhoto",
        "choosePhoto",
        "readPhoto",
      ].includes(a.kind) &&
        !user.files)
    )
      return fail("FORBIDDEN");
    if (
      ["verify", "reviewContact", "original", "stage", "standard"].includes(
        a.kind,
      ) &&
      person === id
    )
      return fail("SELF_APPROVAL");
    if ((a.kind === "submitFile" || a.kind === "submitPhoto") !== !!file)
      return fail("INVALID_INPUT");
    const meta = file ? await metadata(file) : undefined;
    const digest = createHmac("sha256", s.key)
      .update(
        JSON.stringify([
          tenant,
          actor,
          permission,
          person,
          parsed.data,
          meta?.digest,
          meta?.ext,
        ]),
      )
      .digest();
    const client = await s.pool.connect();
    try {
      await client.query("BEGIN");
      const rollback = async (reason: string) => {
        await client.query("ROLLBACK");
        return fail(reason);
      };
      await client.query("select set_config('app.tenant',$1,true)", [tenant]);
      const current = await client.query<{ payload: Buffer; version: number }>(
        "select version,payload from people_book where tenant=$1 for update",
        [tenant],
      );
      if (!current.rowCount) return await rollback("NOT_FOUND");
      const book = schema.parse(
        JSON.parse(
          open(s.key, tenant + "/people", current.rows[0].payload).toString(
            "utf8",
          ),
        ),
      );
      const existing = await client.query<{ digest: Buffer; version: number }>(
        "select digest,version from people_receipt where tenant=$1 and request=$2",
        [tenant, key],
      );
      if (existing.rowCount) {
        const prev = existing.rows[0];
        if (!prev.digest.equals(digest))
          return await rollback("IDEMPOTENCY_MISMATCH");
        if (a.kind === "readFile" || a.kind === "readPhoto")
          return await rollback("REAUTH_REQUIRED");
        await client.query("COMMIT");
        return { ok: true, version: prev.version, data: {} };
      }
      if (version !== current.rows[0].version || book.rev !== version)
        return await rollback("VERSION_CONFLICT");
      if (a.kind === "applyBatch") {
        const draft = book.directory?.batches?.find(
          (x) => x.batch === a.batch && x.status === "Nháp",
        );
        if (
          draft?.topic === "standard" &&
          draft.rows.some((row) => row.id === person)
        )
          return await rollback("SELF_APPROVAL");
      }
      if (file && (await s.scan(file)) !== "clean")
        return await rollback("FILE_BLOCKED");
      const now = s.now();
      let next: Book;
      try {
        if (a.kind === "submitPhoto") {
          if (!meta) return await rollback("INVALID_INPUT");
          next = applyChange(
            book,
            self ? person : "hr",
            id,
            {
              kind: "photos",
              items: [{ id, file: meta, slot: a.slot, caption: a.caption }],
            },
            now,
            version,
          );
        } else if (a.kind === "submitFile") {
          if (!meta) return await rollback("INVALID_INPUT");
          next = applyChange(
            book,
            self ? person : "hr",
            id,
            { kind: "upload", files: [{ file: meta, id, item: a.item }] },
            now,
            version,
          );
        } else
          next = applyChange(book, self ? person : "hr", id, a, now, version);
      } catch {
        return await rollback("STATE_CONFLICT");
      }
      let output: Buffer | undefined;
      if (file && meta) {
        const bytes = Buffer.from(await file.arrayBuffer());
        await client.query(
          "insert into people_blob(tenant,token,owner_id,body) values($1,$2,$3,$4)",
          [
            tenant,
            meta.key,
            id,
            seal(s.key, tenant + "/" + id + "/" + meta.key, bytes),
          ],
        );
      }
      if (a.kind === "readPhoto") {
        const img = book.directory?.profiles[id]?.personal?.images[a.index];
        if (!img || img.slot !== a.slot) return await rollback("NOT_FOUND");
        const token = img.file.key;
        const result = await client.query<{ body: Buffer }>(
          "select body from people_blob where tenant=$1 and token=$2 and owner_id=$3",
          [tenant, token, id],
        );
        if (!result.rowCount) return await rollback("NOT_FOUND");
        output = open(
          s.key,
          tenant + "/" + id + "/" + token,
          result.rows[0].body,
        );
        if (
          output.length !== img.file.size ||
          createHash("sha256").update(output).digest("hex") !== img.file.digest
        )
          return await rollback("FILE_BLOCKED");
      }
      if (a.kind === "readFile" || a.kind === "verify") {
        const versions =
          book.directory?.profiles[id]?.requests?.[a.index]?.versions;
        const token = (
          a.kind === "readFile" ? versions?.[a.version] : versions?.at(-1)
        )?.file.key;
        if (!token) return await rollback("NOT_FOUND");
        const r = await client.query<{ body: Buffer }>(
          "select body from people_blob where tenant=$1 and token=$2 and owner_id=$3",
          [tenant, token, id],
        );
        if (!r.rowCount) return await rollback("NOT_FOUND");
        const content = open(
          s.key,
          tenant + "/" + id + "/" + token,
          r.rows[0].body,
        );
        const expected = (
          a.kind === "readFile" ? versions?.[a.version] : versions?.at(-1)
        )?.file;
        if (
          !expected ||
          content.length !== expected.size ||
          createHash("sha256").update(content).digest("hex") !== expected.digest
        )
          return await rollback("FILE_BLOCKED");
        if (a.kind === "readFile") output = content;
      }
      await client.query(
        "update people_book set version=$2,payload=$3 where tenant=$1",
        [tenant, next.rev, packBook(s.key, tenant, next)],
      );
      await client.query(
        "insert into people_receipt(tenant,request,digest,version) values($1,$2,$3,$4)",
        [tenant, key, digest, next.rev],
      );
      await client.query(
        "insert into people_audit(tenant,request,actor,action,at_time) values($1,$2,$3,$4,$5)",
        [tenant, key, actor, a.kind, now],
      );
      const after = book.directory?.packets?.[0]?.code ?? 0;
      for (const pkt of next.directory?.packets ?? []) {
        if (pkt.code <= after) break;
        await client.query(
          "insert into people_outbox(tenant,request,code,target) values($1,$2,$3,$4)",
          [tenant, key, pkt.code, pkt.target],
        );
      }
      await client.query("COMMIT");
      return {
        ok: true,
        version: next.rev,
        data: output ? { file: output } : {},
      };
    } catch {
      await client.query("ROLLBACK");
      return fail("UPSTREAM_DOWN");
    } finally {
      client.release();
    }
  } catch {
    return fail("INVALID_INPUT");
  }
}

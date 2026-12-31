import { gunzipSync } from "node:zlib";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { fold } from "../logic/template";
import type { PoolClient } from "pg";
import type { Membership } from "../../../lib/crm/security";
import { readBody } from "../../identity/server/body";
import { importReport } from "../../../shared/data/logic/guided-import";
import { writeXlsx } from "../../../shared/data/logic/sheet";
import { request, classify, holderNames, prepare, statuses, type Hit, type Directory } from "../logic/check";

const headers = { "Cache-Control": "private, no-store" };
const reply = (data: unknown, status = 200) =>
  Response.json(status < 400 ? { ok: true, data } : { ok: false, ...(data as object), ref: randomUUID() }, {
    status,
    headers,
  });
const search = z
  .object({ op: z.literal("search"), query: z.string().max(160), after: z.uuid().optional() })
  .strict();
const denied = () => reply({ error: "denied" }, 403);
export async function customerApi(req: Request, db: PoolClient, m: Membership) {
  if (!["sale", "manager", "director", "accountant"].includes(m.position)) return denied();
  const {
    read,
    create: canCreate,
    download,
  } = (
    await db.query(
      "select crm.has_op('customer','read') as read,crm.has_op('customer','create') as create,crm.has_op('customer','export') as download",
    )
  ).rows[0];
  if (!read) return denied();
  const create = !!m.team && canCreate && ["manager", "sale"].includes(m.position);
  const report = create && m.position === "manager" && download;
  let input = req.method === "POST" ? await readBody(req, 2_000_000) : null;
  if (input && req.headers.get("content-type") === "application/gzip") {
    try {
      input = gunzipSync(input, { maxOutputLength: 24 * 1024 * 1024 });
    } catch {
      return reply({ error: "size" }, 413);
    }
  }
  if (req.method === "POST" && !input) return reply({ error: "size" }, 413);
  let json: unknown = null;
  if (input)
    try {
      json = JSON.parse(input.toString("utf8"));
    } catch {
      return reply({ error: "format" }, 400);
    }
  const page = search.safeParse(json);
  const key = req.headers.get("idempotency-key");
  const parsed = request.safeParse(json);
  if (req.method !== "GET" && !page.success) {
    if (!create) return denied();
    if (req.method !== "POST") return reply({}, 405);
    if (!parsed.success) return reply({ error: "format" }, 400);
    if (["report", "reviewFile"].includes(parsed.data.op) && !report) return denied();
    if (parsed.data.op !== "preview" && !z.uuid().safeParse(key).success)
      return reply({ error: "invalid_key" }, 400);
    if (parsed.data.op === "commit") {
      // Same lock order as web intake and the legacy import. Wait before reading the current directory.
      for (const lock of [10, 11])
        await db.query("select pg_advisory_xact_lock(hashtextextended($1,$2))", [m.tenant, lock]);
    }
  }
  const staff: Directory["holders"] = create
    ? (await db.query("select actor,label from crm.web_holders() where team=$1", [m.team])).rows
    : [];
  const holders = m.position === "manager" ? staff : [];
  if (req.method === "GET" || page.success) {
    const { query, after } = page.success ? page.data : { query: "", after: undefined };
    const result = await db.query(
      `with visible as materialized (
       select d.*,row_number() over(order by name,id) n from crm.customer_directory() d
       where $1::text='' or strpos(regexp_replace(lower(translate(normalize(concat_ws(' ',code,name,phone,city,contact),NFD),'Đđ','dd')),'[^a-z0-9]','','g'),$1)>0
     ), subset as (
       select * from visible where n>coalesce((select n from visible where id=$2::uuid),0) order by n limit 41
     )
     select (select count(*)::int from visible) total,
       coalesce(jsonb_agg(to_jsonb(subset)-'n' order by n),'[]'::jsonb) customers from subset`,
      [fold(query), after],
    );
    const { total, customers } = result.rows[0];
    const next = customers.length > 40 ? customers[39].id : null;
    return reply({
      create,
      report,
      holders,
      customers: customers.slice(0, 40),
      total,
      next,
    } satisfies Directory);
  }
  if (!parsed.success) return reply({ error: "format" }, 400);
  const { op, rows, ticket } = parsed.data;
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([m.tenant, m.actor, m.position, m.team, rows, ticket]))
    .digest();
  if (op === "commit") {
    const previous = (
      await db.query("select crm.customer_excel_receipt($1,$2) as created", [key, fingerprint])
    ).rows[0].created;
    if (previous === -1) return reply({ error: "IDEMPOTENCY_MISMATCH" }, 409);
    if (previous > 0) return reply({ created: previous, receipt: key });
  }
  const batch = prepare(rows, m.actor, new Set(holders.map((h) => h.actor)), holderNames(staff));
  const probe = batch.map(({ line, keys }) => ({ line, keys }));
  const hits = await db.query<Hit>("select * from crm.customer_excel_hits($1)", [JSON.stringify(probe)]);
  const snapshot =
    (op === "report" || op === "reviewFile" || op === "reopen") &&
    parsed.data.receipt &&
    parsed.data.previous;
  const results = snapshot || classify(batch, hits.rows);
  const digest = createHash("sha256")
    .update(
      JSON.stringify([m.tenant, m.actor, m.team, m.position, rows, results, batch.map((x) => x.owner)]),
    )
    .digest();
  const current = digest.toString("hex");
  if (op === "preview") return reply({ results, ticket: current });
  if (ticket !== current) return reply({ error: "stale" }, 409);
  if (
    snapshot &&
    !(
      (await db.query("select crm.customer_excel_receipt($1,$2) ok", [parsed.data.receipt, fingerprint]))
        .rows[0].ok > 0
    )
  )
    return denied();
  const matches = results.filter((r) => r.status === "duplicate" || r.status === "possible");
  if (op === "reopen") return snapshot ? reply({ results, ticket: current }) : denied();
  if (op === "reviewFile") {
    if (!snapshot) return denied();
    const data = writeXlsx(
      importReport(
        parsed.data.receipt!,
        "Khách hàng · " + m.actor,
        results.map((r, i) => ({
          line: String(r.line),
          code: rows[i].id,
          status: r.status === "valid" ? "Đã thêm" : statuses[r.status],
          reason: r.reasons.join(" · "),
          group: r.status === "valid" ? "ok" : r.status === "error" ? "error" : "duplicate",
        })),
      ),
    );
    await db.query("select crm.note_export('customer.review',$1)", [results.length]);
    return new Response(data, {
      headers: {
        ...headers,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="Phieu-kiem-duyet.xlsx"',
      },
    });
  }
  if (op === "report") {
    if (!matches.length) return reply({ error: "empty" }, 422);
    const source = new Map(rows.map((r) => [r.line, r]));
    const data = writeXlsx([
      {
        name: "Đối chiếu",
        rows: [
          ["Dòng Excel", "Mã trong tệp", "Tên trong tệp", "Phân loại", "Lý do"],
          ...matches.map((r) => [
            String(r.line),
            source.get(r.line)!.id,
            source.get(r.line)!.name,
            statuses[r.status],
            r.reasons.join(" · "),
          ]),
        ],
      },
    ]);
    await db.query("select crm.note_export('customer.duplicates',$1)", [matches.length]);
    return new Response(data, {
      headers: {
        ...headers,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="Khach-trung.xlsx"',
      },
    });
  }
  const valid = batch.filter((_, i) => results[i].status === "valid");
  if (!valid.length) return reply({ error: "empty" }, 422);
  const { receipt } = (
    await db.query("select crm.create_customer_batch($1,$2,$3,$4,$5) receipt", [
      JSON.stringify(valid),
      fingerprint,
      rows.length,
      matches.length,
      key,
    ])
  ).rows[0];
  return reply({ receipt, created: valid.length }, 201);
}

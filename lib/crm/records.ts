import { z } from "zod";
import type { PoolClient } from "pg";
import { resource, dto, type Membership } from "./security";
const title = z.string().trim().min(1).max(160);
const revision = z.number().int().positive().max(2147483646);
const command = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("create"), resource, title }),
  z.strictObject({
    op: z.literal("update"),
    id: z.uuid(),
    version: revision,
    title,
  }),
  z.strictObject({ op: z.literal("submit"), id: z.uuid(), version: revision }),
  z.strictObject({
    op: z.literal("approve"),
    id: z.uuid(),
    version: revision,
    level: z.union([z.literal(1), z.literal(2)]),
    accept: z.boolean(),
    reason: z.string().trim().min(1).max(500).optional(),
  }),
  z.strictObject({ op: z.literal("protect"), id: z.uuid() }),
  z.strictObject({ op: z.literal("transfer"), id: z.uuid(), lockId: z.uuid() }),
]);
const json = (data: unknown) =>
  Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
export function failure(error: unknown) {
  const code =
    typeof error === "object" && error && "code" in error
      ? String(error.code)
      : "";
  const status =
    error instanceof Error && error.message === "Unauthorized"
      ? 401
      : code === "42501" ||
          (error instanceof Error && error.message === "Denied")
        ? 403
        : code === "P0002"
          ? 404
          : ["40001", "23P01", "23505", "40P01"].includes(code) ||
              (error instanceof Error && error.message === "project protected")
            ? 409
            : ["22023", "23514", "22P02"].includes(code)
              ? 400
              : 503;
  console.warn("crm.request_denied", status);
  return new Response(null, { status });
}
export async function records(req: Request, c: PoolClient, m: Membership) {
  const query = new URL(req.url).searchParams;
  const permitted = async (r: string, op: string) =>
    (await c.query("select crm.has_op($1,$2) ok", [r, op])).rows[0].ok === true;
  const find = async (id: string) =>
    (
      await c.query<{
        id: string;
        resource: string;
        version: number;
        phase: string;
      }>(
        "select id,resource,version,phase from crm.records where tenant=$1 and id=$2",
        [m.tenant, id],
      )
    ).rows[0];
  if (req.method === "GET") {
    const op = query.get("export") === "1" ? "export" : "read",
      id = query.get("id");
    if (id !== null) {
      if (!z.uuid().safeParse(id).success)
        return new Response(null, { status: 400 });
      const row = await find(id);
      if (!row) return new Response(null, { status: 404 });
      if (!(await permitted(row.resource, op)))
        return new Response(null, { status: 403 });
      if (op === "export")
        await c.query("select crm.note_export($1,1)", [row.resource]);
      return json(dto.parse(row));
    }
    const resources = resource.options;
    if (
      !(
        await c.query(
          "select 1 from unnest($1::text[]) r where crm.has_op(r,$2) and crm.has_op(r,'read') limit 1",
          [resources, op],
        )
      ).rowCount
    )
      return new Response(null, { status: 403 });
    const result = await c.query(
      "select id,resource,version from crm.records where tenant=$1 and crm.record_ok(tenant,id,$2) order by id limit 100",
      [m.tenant, op],
    );
    if (op === "export")
      await c.query("select crm.note_export('records',$1)", [result.rows.length]);
    return json(result.rows.map((row) => dto.parse(row)));
  }
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const parsed = command.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const cmd = parsed.data;
  if (cmd.op === "create") {
    if (
      !(await permitted(cmd.resource, "create")) ||
      !(await permitted(cmd.resource, "read")) ||
      m.position === "dealer"
    )
      return new Response(null, { status: 403 });
    const candidates = await c.query("select crm.duplicates($1,$2,$3,1) id", [
      m.tenant,
      cmd.resource,
      cmd.title,
    ]);
    const result = await c.query(
      "insert into crm.records(tenant,resource,team,assignee,title) values($1,$2,$3,$4,$5) returning id,resource,version",
      [m.tenant, cmd.resource, m.team, m.actor, cmd.title],
    );
    return json({
      ...dto.parse(result.rows[0]),
      duplicateCandidates: candidates.rows.map((r) => z.uuid().parse(r.id)),
    });
  }
  const row = await find(cmd.id);
  if (!row) return new Response(null, { status: 404 });
  if (!(await permitted(row.resource, cmd.op)))
    return new Response(null, { status: 403 });
  if (cmd.op === "protect" || cmd.op === "transfer") {
    if (row.resource !== "project") return new Response(null, { status: 403 });
    const result =
      cmd.op === "protect"
        ? await c.query(
            "insert into crm.project_locks(tenant,project,owner_id) values($1,$2,$3) returning id",
            [m.tenant, row.id, m.actor],
          )
        : await c.query(
            "insert into crm.transfer_requests(tenant,lock_id,requester) select tenant,id,$3 from crm.project_locks where tenant=$1 and project=$2 and id=$4 returning id",
            [m.tenant, row.id, m.actor, cmd.lockId],
          );
    return result.rowCount
      ? json({ id: z.uuid().parse(result.rows[0].id) })
      : new Response(null, { status: 404 });
  }
  if (row.version !== cmd.version || row.phase === "published")
    return new Response(null, { status: 409 });
  if (cmd.op === "update") {
    const result = await c.query(
      "update crm.records set title=$3,version=version+1 where tenant=$1 and id=$2 and version=$4 returning id,resource,version",
      [m.tenant, row.id, cmd.title, cmd.version],
    );
    return result.rowCount
      ? json(dto.parse(result.rows[0]))
      : new Response(null, { status: 409 });
  }
  const result = await c.query("select crm.review($1,$2,$3,$4,$5) phase", [
    row.id,
    cmd.version,
    cmd.op === "submit" ? 0 : cmd.level,
    cmd.op === "approve" ? cmd.accept : null,
    cmd.op === "approve" ? cmd.reason : null,
  ]);
  return json({
    phase: z
      .enum(["pending", "rejected", "published"])
      .parse(result.rows[0].phase),
  });
}

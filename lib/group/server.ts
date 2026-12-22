import type { PoolClient } from "pg";
import type { Membership } from "../crm/security";
import { guarded } from "../crm/guard";
import { failure } from "../crm/records";
import { check, command, medium, rights, view } from "./model";

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function groupApi(req: Request, db: PoolClient, m: Membership) {
  const mediaOnly = new URL(req.url).pathname === "/api/media";
  if (!["GET", "POST"].includes(req.method))
    return new Response(null, { status: 405 });
  const writing = req.method === "POST";
  const params = writing
    ? command.safeParse(await req.json().catch(() => null))
    : undefined;
  if (
    params &&
    (!params.success || (params.data.op === "publish") !== mediaOnly)
  )
    return json({ error: "invalid_command" }, 400);
  // Serialize state checks and writes per tenant, including media supersession vs approvals.
  // A read uses the same lock in shared mode so the projection cannot mix revisions.
  await db.query(
    writing
      ? "select pg_advisory_xact_lock(hashtextextended($1,9))"
      : "select pg_advisory_xact_lock_shared(hashtextextended($1,9))",
    [m.tenant],
  );
  const access = await db.query<{ key: string }>(
    "select key from unnest($1::text[]) as x(key) where crm.hub_right(key)",
    [["read", "media", ...rights]],
  );
  const grants = new Set(access.rows.map((r) => r.key));
  if (!grants.has("media") || (!mediaOnly && !grants.has("read")))
    return json({ error: "denied" }, 403);
  const files = await db.query(
    "select id,brand,kind,version,at from crm.hub_media where tenant=$1 order by at desc",
    [m.tenant],
  );
  const media = files.rows.map((f) =>
    medium.parse({ ...f, at: f.at.toISOString() }),
  );
  if (mediaOnly && !writing) return json(media);
  const projects = mediaOnly
    ? []
    : (
        await db.query(
          "select id,name,address,brand,partner,at,until_at from crm.hub_projects where tenant=$1 order by at desc",
          [m.tenant],
        )
      ).rows.map((p) => ({
        id: p.id,
        name: p.name,
        address: p.address,
        brand: p.brand,
        partner: p.partner,
        at: p.at.toISOString(),
        until: p.until_at.toISOString(),
      }));
  const events = mediaOnly
    ? []
    : (
        await db.query(
          "select id,project,position,at,action from crm.hub_events where tenant=$1 order by ordinal",
          [m.tenant],
        )
      ).rows.map((e) => ({ ...e, at: e.at.toISOString() }));
  const current = view.parse({
    projects,
    events,
    media,
    position: m.position,
    rights: rights.filter((r) => grants.has(r)),
    now: (
      await db.query("select clock_timestamp() as t")
    ).rows[0].t.toISOString(),
  });
  if (!params) return json(current);
  const c = params.data;
  if (!grants.has(c.op === "append" ? c.action.op : c.op))
    return json({ error: "denied" }, 403);
  if (c.op === "append" && !projects.some((p) => p.id === c.project))
    return json({ error: "not_found" }, 404);
  if (check(current, c)) return json({ error: "conflict" }, 409);
  if (c.op === "publish") {
    await db.query(
      "insert into crm.hub_media(tenant,id,brand,kind,version) values($1,$2,$3,$4,$5)",
      [m.tenant, c.objectId, c.brand, c.kind, c.previous + 1],
    );
  } else if (c.op === "register") {
    await db.query(
      "insert into crm.hub_projects(tenant,name,address,brand,partner) values($1,$2,$3,$4,$5)",
      [m.tenant, c.name, c.address, c.brand, c.partner],
    );
  } else {
    await db.query(
      "insert into crm.hub_events(tenant,project,actor,position,action) values($1,$2,$3,$4,$5)",
      [m.tenant, c.project, m.actor, m.position, c.action],
    );
  }
  return json({ accepted: true }, 201);
}

export async function handleGroup(req: Request) {
  try {
    return await guarded(req, groupApi);
  } catch (error) {
    return failure(error);
  }
}

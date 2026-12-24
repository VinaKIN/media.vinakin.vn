import { z } from "zod";
import type { PoolClient } from "pg";
import type { Membership } from "../../../lib/crm/security";
import { guarded } from "../../../lib/crm/guard";
import {
  command,
  dayOf,
  hasOpen,
  trip,
  totalCost,
  transition,
  VisitError,
  type Stop,
  type Trip,
  type Fix,
} from "../logic/routes";
import { endpoints, type Snapshot } from "../api";
import { settings, vault, cleanPhoto, capture, type Policy } from "./vault";

const open = z.strictObject({
  route: z.uuid(),
  key: z.uuid(),
  reason: z.string().trim().min(1).max(160),
  positionOnly: z.boolean().optional(),
});
const response = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
const deny = () => response({ error: "Không có quyền hoặc chưa xác nhận chính sách đi tuyến." }, 403);
const bad = () => response({ error: "Kiểm tra lại biểu mẫu, mã yêu cầu và ảnh chụp." }, 400);
const conflict = () => response({ error: "Dữ liệu đã thay đổi. Hãy tải lại để đối chiếu." }, 409);
const unavailable = () => response({ error: "Đi tuyến nội bộ chưa sẵn sàng." }, 503);
const max = 1800000;
async function payload(req: Request) {
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > max ||
    !req.body
  )
    return;
  const reader = req.body.getReader(),
    parts: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((bytes += value.byteLength) > max) {
      await reader.cancel();
      return;
    }
    parts.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } catch {
    return;
  }
}
const relations = `select c.customer, r.id, r.resource as kind, '' as href,
 case when r.resource='order' and r.phase='published' then coalesce(c.revenue_vnd,0) else 0 end::float8 as revenue
 from (select * from work.record_customers union all
 select distinct tenant,deal as id,customer,null::bigint from crm.web_leads l
 where tenant=$1 and deal is not null and customer is not null and erased_at is null
 and not exists(select from work.record_customers k where k.tenant=l.tenant and k.id=l.deal)) c
 join crm.records r using(tenant,id) join crm.customer_profiles p on p.tenant=c.tenant and p.id=c.customer
 where c.tenant=$1 and p.erased_at is null and r.resource in ('deal','quote','order')`;
export async function work(req: Request, db: PoolClient, m: Membership, policy: Policy) {
  const name = new URL(req.url).pathname.split("/").pop();
  const { tenant: t, actor: a } = m;
  const one = async (sql: string, args: unknown[]) => (await db.query(sql, args)).rows[0];
  if (!m.enabled || m.position === "dealer") return deny();
  const permit = await one(
    `select expires,crm.has_op('visit','approve') as leader from work.visit_permissions
 where tenant=$1 and actor=$2 and policy=$3 and crm.has_op('visit','read')`,
    [t, a, policy.revision],
  );
  if (!permit) return deny();
  const actor = { id: a, leader: permit.leader && ["manager", "director"].includes(m.position) };
  const { read, seal, digest } = vault(policy.key, t);
  const scope = digest(JSON.stringify([a, m.position, m.team, policy.revision])).toString("hex");
  const unpack = (row: { id: string; body: Buffer }): Trip => trip.parse(read("route:" + row.id, row.body));
  if (req.method === "GET" && name === "routes") {
    const routes = (await db.query("select id,body from work.routes where tenant=$1", [t])).rows.map(unpack);
    const clients = (
      await db.query(
        "select id,name,coalesce(province,'') as city,'' as owner from crm.customer_profiles where tenant=$1 and erased_at is null order by name",
        [t],
      )
    ).rows;
    const links = (await db.query(relations, [t])).rows;
    const staff = (
      await db.query(
        "select actor as id,coalesce(label,'Sale '||left(actor::text,8)) as name from crm.web_holders() where actor=$1 or $2::boolean order by name,actor",
        [a, actor.leader],
      )
    ).rows;
    return response({
      actor,
      staff,
      scope,
      routes,
      clients,
      links,
      today: dayOf(new Date().toISOString()),
      notice: policy.notice,
      days: policy.days,
      config: policy.config,
      validUntil: permit.expires.toISOString(),
    } satisfies Snapshot);
  }
  if (req.method !== "POST" || req.headers.get("x-visit-scope") !== scope) return deny();
  const input = await payload(req);
  async function evidence(route: string, id: string, reason: string) {
    const e = await one("select body from work_private.evidence where tenant=$1 and route=$2 and id=$3", [
      t,
      route,
      id,
    ]);
    if (!e) throw new VisitError("DENIED");
    const file = capture.parse(read("proof:" + id, e.body));
    await db.query("insert into work.evidence_reads(tenant,route,id,actor,reason) values($1,$2,$3,$4,$5)", [
      t,
      route,
      id,
      a,
      seal("log:" + id, reason),
    ]);
    return file;
  }
  if (name === "visit.open") {
    const parsed = open.safeParse(input);
    if (!parsed.success) return bad();
    const { route, key, reason, positionOnly } = parsed.data;
    if (!(await one("select crm.has_op('visit_evidence','read') ok", [])).ok) return deny();
    const file = await evidence(route, key, positionOnly ? "GPS · " + reason : reason);
    return response(
      positionOnly ? { position: file.position, deviceAt: file.deviceAt, offline: file.offline } : file,
    );
  }
  const parsed = command.safeParse(input);
  if (!parsed.success) return bad();
  const c = parsed.data,
    { op, key, route } = c;
  if (
    name !== endpoints[op.action] ||
    req.headers.get("idempotency-key") !== key ||
    ("stop" in op && !z.uuid().safeParse(op.stop).success)
  )
    return bad();
  const required =
    op.action === "decide" || op.action === "review"
      ? "approve"
      : op.action === "plan" && !c.version
        ? "create"
        : "update";
  if (!(await one("select crm.has_op('visit',$1) ok", [required])).ok) return deny();
  // Serialize route changes and duplicate checks, including two devices of the same employee.
  await db.query("select pg_advisory_xact_lock(hashtextextended($1,14))", [t]);
  const old = await one("select id,body from work.routes where tenant=$1 and id=$2", [t, route]);
  const previous = old ? unpack(old) : undefined;
  const hash = digest(JSON.stringify([a, c]));
  const replay = await one("select digest from work.visit_commands where tenant=$1 and id=$2", [t, key]);
  if (replay) return previous && hash.equals(replay.digest) ? response(previous) : conflict();
  if (c.version !== (previous?.version ?? 0)) return conflict();
  const points = op.action === "plan" ? op.points : op.action === "extra" ? [op.point] : [];
  if (points.length) {
    if (!points.every((p) => z.uuid().safeParse(p.id).success && z.uuid().safeParse(p.customer).success))
      return bad();
    const ids = [...new Set(points.map((p) => p.customer))];
    if (
      (
        await db.query(
          "select id from crm.customer_profiles where tenant=$1 and id=any($2::uuid[]) and erased_at is null",
          [t, ids],
        )
      ).rowCount !== ids.length
    )
      return deny();
  }
  const stop = "stop" in op ? previous?.stops.find((s) => s.id === op.stop) : undefined;
  if (
    stop &&
    !(await one("select id from crm.customer_profiles where tenant=$1 and id=$2 and erased_at is null", [
      t,
      stop.customer,
    ]))
  )
    return deny();
  if (
    op.action === "link" &&
    (!stop ||
      !z.uuid().safeParse(op.record).success ||
      !(await one(relations + " and c.id=$2 and c.customer=$3", [t, op.record, stop.customer])))
  )
    return deny();
  const siteKey = (s: Stop) =>
    digest(JSON.stringify([s.customer, s.site.normalize("NFC").toLocaleLowerCase("vi")]));
  let ref: Fix | undefined;
  if (stop && (op.action === "in" || op.action === "out")) {
    const token = siteKey(stop);
    const site = await one("select body from work_private.sites where tenant=$1 and customer=$2 and site=$3", [
      t,
      stop.customer,
      token,
    ]);
    if (site) ref = read("site:" + token.toString("hex"), site.body) as Fix;
  }
  let photo: string | undefined,
    fingerprint: Buffer | undefined,
    duplicate = false;
  if ("photo" in op && op.photo) {
    const file = await cleanPhoto(op.photo).catch(() => null);
    if (!file) return bad();
    photo = "data:image/jpeg;base64," + file.toString("base64");
    fingerprint = digest(file);
    duplicate = !!(await one("select 1 from work_private.evidence where tenant=$1 and fingerprint=$2 limit 1", [
      t,
      fingerprint,
    ]));
  }
  const busy =
    op.action === "in" &&
    !!(await one("select 1 from work.routes where tenant=$1 and owner=$2 and opened", [t, a]));
  const now = new Date().toISOString();
  const next = transition(previous, c, actor, now, busy, { ref, duplicate, config: policy.config });
  const body = seal("route:" + route, next);
  if (previous) {
    const updated = await db.query(
      "update work.routes set body=$3,version=$4,opened=$5 where tenant=$1 and id=$2 and version=$6",
      [t, route, body, next.version, hasOpen(next), c.version],
    );
    if (!updated.rowCount) throw new VisitError("VERSION");
  } else
    await db.query(
      "insert into work.routes(tenant,id,owner,team,version,opened,body) values($1,$2,$3,$4,1,false,$5)",
      [t, route, a, m.team, body],
    );
  // Fail by throwing after the first write so that guarded() rolls back the entire mutation.
  await db.query(
    "insert into work.visit_commands(tenant,id,route,actor,action,version,digest) values($1,$2,$3,$4,$5,$6,$7)",
    [t, key, route, a, op.action, next.version, hash],
  );
  if (previous && op.action === "plan")
    await db.query("delete from work.route_stops where tenant=$1 and route=$2", [t, route]);
  if (points.length)
    await db.query(
      "insert into work.route_stops select $1,$2,id,customer from unnest($3::uuid[],$4::uuid[]) p(id,customer)",
      [t, route, points.map((p) => p.id), points.map((p) => p.customer)],
    );
  const expiry = new Date(Date.parse(now) + policy.days * 86400000);
  if (op.action === "in" || op.action === "out" || (op.action === "expense" && photo)) {
    const file =
      op.action === "expense"
        ? { photo, offline: false, deviceAt: now }
        : { photo, offline: op.offline, deviceAt: op.deviceAt, position: op.position };
    if (op.action !== "expense")
      await db.query("insert into work.visits values($1,$2,$3,$4,$5,$6,$7)", [
        t,
        route,
        op.stop,
        op.action,
        key,
        op.deviceAt,
        now,
      ]);
    await db.query("insert into work_private.evidence values($1,$2,$3,$4,$5,$6)", [
      t,
      key,
      route,
      seal("proof:" + key, file),
      fingerprint,
      expiry,
    ]);
  }
  if (op.action === "review" && op.verifySite) {
    if (
      !op.accept ||
      !stop ||
      stop.events[0].issues.join() !== "NEW" ||
      !(await one("select crm.has_op('visit_evidence','read') ok", [])).ok
    )
      throw new VisitError("DENIED");
    const file = await evidence(route, stop.events[0].id, op.reason);
    if (!file.position) throw new VisitError("STATE");
    const token = siteKey(stop);
    await db.query("insert into work_private.sites values($1,$2,$3,$4,$5,$6)", [
      t,
      stop.customer,
      token,
      seal("site:" + token.toString("hex"), file.position),
      a,
      expiry,
    ]);
  }
  if (op.action === "finish" && totalCost(next))
    await db.query("insert into work.expense_requests values($1,$2,$3,$4)", [t, route, key, totalCost(next)]);
  if (op.action === "link")
    await db.query("insert into work.visit_links values($1,$2,$3,$4)", [t, route, op.stop, op.record]);
  return response(next);
}
export async function handleWork(req: Request) {
  const policy = settings();
  if (!policy) return unavailable();
  try {
    return await guarded(req, (r, c, m) => work(r, c, m, policy));
  } catch (e) {
    if (e instanceof VisitError)
      return response({ error: e.message }, ["DENIED", "SELF"].includes(e.code) ? 403 : 409);
    if (e instanceof z.ZodError) return bad();
    if (e && typeof e === "object" && "code" in e) {
      if (e.code === "42501") return deny();
      if (e.code === "23505" || e.code === "23503") return conflict();
    }
    return unavailable();
  }
}

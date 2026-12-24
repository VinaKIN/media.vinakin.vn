// API đọc và xử lý khách web, hồ sơ, đại lý. Chỉ chạy qua guarded: phiên thật, quyền web.* đã duyệt.
// RLS là lớp chặn chính; các kiểm tra ở đây để trả đúng mã lỗi.
import type { PoolClient } from "pg";
import type { z } from "zod";
import { guarded } from "../crm/guard";
import { failure } from "../crm/records";
import type { Membership } from "../crm/security";
import {
  channelsView,
  dealerRow,
  dossierRow,
  erasureRow,
  eventRow,
  leadRow,
  leadView,
  meView,
  page,
  requestRow,
  requestView,
  rightKeys,
  webCommand,
  webQuery,
  type WebCommand,
  type WebQuery,
} from "./live";
import { erasureSql, leadContact, plain, privacyCommand, readDue, readPerson, type Answer } from "./privacy";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const problem = (error: string, status: number, more: object = {}) =>
  json({ error, ...more }, status);

const reply = (a: Answer) => ("error" in a ? problem(a.error, a.status) : json(a.data));

const contact = leadContact;
const late = `(l.status='new' and l.replied_at is null and l.respond_by<clock_timestamp() and ${contact} is not false)`;
const leadSql = `select l.id,l.version,l.source,l.form,l.name,l.phone_raw,l.email,l.province,l.message,l.party,l.detail,
 l.received_at,l.respond_by,l.replied_at,l.status,l.reason,l.assignee,l.customer,l.deal,l.ordinal,${contact} contact,${late} overdue,
 (case when l.status='converted' then 0 else (select count(*)::int from crm.web_matches('lead',l.id)) end) matches
 from crm.web_leads l where l.tenant=$1`;
const dossierSql = `select d.id,d.version,d.source,d.dossier_code,d.dealer_ref,d.stage_raw,d.stage,d.stage_since,d.est_value_vnd::float8 est_value_vnd,
 d.updated_at,d.revision,d.dossier_url,d.project_name,d.province,d.brand,d.pending_approvals,d.dealer,d.deal,d.ordinal,p.name dealer_name
 from crm.web_dossiers d left join crm.dealers e on e.tenant=d.tenant and e.id=d.dealer
 left join crm.customer_profiles p on p.tenant=e.tenant and p.id=e.customer where d.tenant=$1`;
const requestSql = `select q.id,q.version,q.source,q.company,q.contact,q.phone_raw,q.email,q.province,q.note,q.sale_email,
 q.received_at,q.status,q.reason,q.dealer,q.ordinal,crm.person_contact('request',q.id) may_contact from crm.dealer_requests q where q.tenant=$1`;

type Db = PoolClient;
const allowed = async (db: Db, key: (typeof rightKeys)[number]) =>
  (await db.query("select crm.web_right($1,$2) ok", key.split("."))).rows[0].ok === true;
const staff = async (db: Db) =>
  (await db.query<{ actor: string; team: string; label: string | null }>("select * from crm.web_holders()"))
    .rows;

async function list<T extends z.ZodType>(
  db: Db,
  shape: T,
  sql: string,
  alias: string,
  tenant: string,
  q: { limit: number; before?: number },
  filters: [string, unknown][],
) {
  const values: unknown[] = [tenant];
  const where = filters
    .filter(([, v]) => v !== undefined)
    .map(([part, v]) => {
      if (v === null) return " and " + part;
      values.push(v);
      return " and " + part.replace("?", "$" + values.length);
    });
  if (q.before) {
    values.push(q.before);
    where.push(` and ${alias}.ordinal<$${values.length}`);
  }
  values.push(q.limit + 1);
  const { rows } = await db.query(
    `${sql}${where.join("")} order by ${alias}.ordinal desc limit $${values.length}`,
    values,
  );
  const shown = rows.slice(0, q.limit);
  return json(
    page(shape).parse({
      rows: shown.map(plain),
      next: rows.length > q.limit ? Number(shown.at(-1)!.ordinal) : null,
    }),
  );
}

async function read(db: Db, m: Membership, q: WebQuery) {
  const t = m.tenant;
  if (q.view === "me") {
    const { rows } = await db.query<{ key: string }>(
      "select k key from unnest($1::text[]) k where crm.web_right(split_part(k,'.',1),split_part(k,'.',2))",
      [rightKeys],
    );
    if (!rows.length) return problem("denied", 403);
    return json(
      meView.parse({
        position: m.position,
        rights: rows.map((r) => r.key),
        staff: await staff(db),
      }),
    );
  }
  const need = {
    leads: "lead.read",
    lead: "lead.read",
    dossiers: "dossier.read",
    dossier: "dossier.read",
    requests: "request.read",
    request: "request.read",
    dealers: "dealer.read",
    channels: "event.read",
    events: "event.read",
    person: "privacy.read",
    erasures: "privacy.read",
    due: "privacy.approve",
  } as const;
  if (!(await allowed(db, need[q.view]))) return problem("denied", 403);

  if (q.view === "leads")
    return list(db, leadRow, leadSql, "l", t, q, [
      ["l.status=?", q.status],
      ["l.source=?", q.source],
      ["l.form=?", q.form],
      ["l.province=?", q.province],
      q.holder === "none" ? ["l.assignee is null", null] : ["l.assignee=?", q.holder],
      [late, q.overdue ? null : undefined],
    ]);
  if (q.view === "lead") {
    const { rows } = await db.query(leadSql + " and l.id=$2", [t, q.id]);
    if (!rows[0]) return problem("not_found", 404);
    const history = await db.query(
      `select c.purpose,c.granted,c.at,c.note,c.notice_id,c.actor is not null by_staff from crm.web_consents c
       join crm.web_leads l on l.tenant=c.tenant and l.source=c.source and l.submission_id=c.ref
       where c.tenant=$1 and c.subject='submission' and l.id=$2 order by c.ordinal desc`,
      [t, q.id],
    );
    const matches = await db.query("select * from crm.web_matches('lead',$1)", [q.id]);
    return json(
      leadView.parse({
        lead: plain(rows[0]),
        consents: history.rows.map(plain),
        matches: matches.rows,
      }),
    );
  }
  if (q.view === "person") return reply(await readPerson(db, t, q.kind, q.id));
  if (q.view === "due") return reply(await readDue(db, t));
  if (q.view === "erasures")
    return list(db, erasureRow, erasureSql, "e", t, q, [["e.status=?", q.status]]);
  if (q.view === "dossiers")
    return list(db, dossierRow, dossierSql, "d", t, q, [
      ["d.source=?", q.source],
      ["(d.dealer is null or d.stage is null)", q.state === "pending" ? null : undefined],
      ["d.dealer is not null and d.stage is not null", q.state === "linked" ? null : undefined],
    ]);
  if (q.view === "dossier") {
    const { rows } = await db.query(dossierSql + " and d.id=$2", [t, q.id]);
    return rows[0] ? json(dossierRow.parse(plain(rows[0]))) : problem("not_found", 404);
  }
  if (q.view === "requests")
    return list(db, requestRow, requestSql, "q", t, q, [["q.status=?", q.status]]);
  if (q.view === "request") {
    const { rows } = await db.query(requestSql + " and q.id=$2", [t, q.id]);
    if (!rows[0]) return problem("not_found", 404);
    const matches = await db.query("select * from crm.web_matches('request',$1)", [q.id]);
    return json(requestView.parse({ request: plain(rows[0]), matches: matches.rows }));
  }
  if (q.view === "dealers")
    return list(
      db,
      dealerRow,
      `select e.id,e.customer,e.status,e.joined::text joined,e.ordinal,p.name,p.legacy_code code,p.province,
       coalesce((select jsonb_agg(jsonb_build_object('source',a.source,'ref',a.dealer_ref) order by a.source,a.dealer_ref)
       from crm.dealer_accounts a where a.tenant=e.tenant and a.dealer=e.id),'[]') accounts
       from crm.dealers e left join crm.customer_profiles p on p.tenant=e.tenant and p.id=e.customer where e.tenant=$1`,
      "e",
      t,
      q,
      [],
    );
  if (q.view === "events")
    return list(
      db,
      eventRow,
      `select v.id,v.source,v.type,v.ref,v.received_at,v.outcome,v.code,v.ordinal,coalesce(f.state='open',false) open,f.attempts
       from crm.web_events v left join crm.web_failures f on f.tenant=v.tenant and f.id=v.id where v.tenant=$1`,
      "v",
      t,
      q,
      [
        ["v.source=?", q.source],
        ["v.outcome=?", q.state],
      ],
    );
  const { rows } = await db.query(
    `select c.source,c.enabled,
     (select count(*)::int from crm.web_events v where v.tenant=c.tenant and v.source=c.source) received,
     (select count(*)::int from crm.web_events v where v.tenant=c.tenant and v.source=c.source and v.outcome='late') late,
     (select coalesce(sum(n.duplicates),0)::int from crm.web_counts n where n.tenant=c.tenant and n.source=c.source) duplicates,
     (select coalesce(sum(n.conflicts),0)::int from crm.web_counts n where n.tenant=c.tenant and n.source=c.source) conflicts,
     (select count(*)::int from crm.web_failures f join crm.web_events v on v.tenant=f.tenant and v.id=f.id
      where f.tenant=c.tenant and v.source=c.source and f.state='open') failed,
     (select count(*)::int from crm.web_dossiers d where d.tenant=c.tenant and d.source=c.source and (d.dealer is null or d.stage is null)) waiting,
     (select max(v.received_at) from crm.web_events v where v.tenant=c.tenant and v.source=c.source) last
     from crm.web_channels c where c.tenant=$1 order by c.source`,
    [t],
  );
  return json(channelsView.parse({ channels: rows.map(plain) }));
}

// Khách mới vẫn là crm.records, thêm thông tin liên hệ ở customer_profiles.
async function newCustomer(
  db: Db,
  tenant: string,
  who: { team: string; assignee: string },
  p: { name: string; phone_raw: string; phone: string; email: string | null; province: string | null; source: string },
) {
  const { rows } = await db.query<{ id: string }>(
    "insert into crm.records(tenant,resource,title,team,assignee) values($1,'customer',$2,$3,$4) returning id",
    [tenant, p.name, who.team, who.assignee],
  );
  await db.query(
    "insert into crm.customer_profiles(tenant,id,name,phone_raw,phone,email,province,origin) values($1,$2,$3,$4,$5,$6,$7,$8)",
    [tenant, rows[0].id, p.name, p.phone_raw, p.phone, p.email, p.province, "web:" + p.source],
  );
  return rows[0].id;
}
const readable = async (db: Db, tenant: string, id: string, resource: string) =>
  !!(
    await db.query("select 1 from crm.records where tenant=$1 and id=$2 and resource=$3", [
      tenant,
      id,
      resource,
    ])
  ).rowCount;
/** Vì sao không được gắn thêm gì vào người này: đã xóa, hoặc đang chờ duyệt xóa. DB kiểm tra lại lần nữa bằng trigger. */
const held = async (db: Db, kind: "lead" | "request" | "customer", id: string) =>
  (await db.query<{ state: "erased" | "erasing" | null }>("select crm.person_hold($1,$2) state", [kind, id])).rows[0].state;
const createRight = async (db: Db, ...resources: string[]) =>
  (
    await db.query("select bool_and(crm.has_op(r,'create') and crm.has_op(r,'read')) ok from unnest($1::text[]) r", [
      resources,
    ])
  ).rows[0].ok === true;

const needs: Record<WebCommand["op"], (typeof rightKeys)[number]> = {
  "lead.status": "lead.update",
  "lead.assign": "lead.transfer",
  "lead.convert": "lead.update",
  "lead.consent": "lead.update",
  "request.accept": "request.approve",
  "request.reject": "request.approve",
  "dossier.link": "dealer.approve",
  "dossier.stage": "dossier.approve",
  "dossier.deal": "dossier.update",
  "event.retry": "event.replay",
  "privacy.find": "privacy.read",
  "privacy.correct": "privacy.update",
  "privacy.consent": "privacy.update",
  "privacy.request": "privacy.update",
  "privacy.decide": "privacy.approve",
  "privacy.expire": "privacy.approve",
};

async function leadCommand(db: Db, m: Membership, c: Extract<WebCommand, { op: `lead.${string}` }>) {
  const t = m.tenant;
  const { rows } = await db.query(
    `select l.id,l.version,l.status,l.source,l.submission_id,l.name,l.phone_raw,l.phone,l.email,l.province,l.team,l.assignee,
     l.customer,l.deal,l.erased_at,l.detail->>'project_name' project,${contact} contact from crm.web_leads l where l.tenant=$1 and l.id=$2 for update of l`,
    [t, c.id],
  );
  const lead = rows[0];
  if (!lead) return problem("not_found", 404);
  if (lead.erased_at) return problem("conflict", 409);
  if (c.op === "lead.consent") {
    await db.query(
      "insert into crm.web_consents(tenant,source,subject,ref,purpose,granted,note,actor) values($1,$2,'submission',$3,$4,$5,$6,$7)",
      [t, lead.source, lead.submission_id, c.purpose, c.granted, c.reason, m.actor],
    );
    return json({ ok: true });
  }
  // Bấm hai lần trả lại đúng cơ hội đã tạo.
  if (c.op === "lead.convert" && lead.deal)
    return json({ customer: lead.customer, deal: lead.deal, repeated: true });
  if (lead.version !== c.version || lead.status === "converted") return problem("conflict", 409);
  if (c.op === "lead.status") {
    if (c.status === "rejected" && !c.reason) return problem("reason", 400);
    if (c.status !== "rejected" && lead.contact === false) return problem("no_contact", 409);
    await db.query(
      `update crm.web_leads set status=$3,reason=coalesce($4,reason),replied_at=case when $3='rejected' then replied_at else coalesce(replied_at,clock_timestamp()) end,
       contacted_at=case when $3='rejected' then contacted_at else clock_timestamp() end,version=version+1 where tenant=$1 and id=$2`,
      [t, c.id, c.status, c.reason ?? null],
    );
    return json({ ok: true });
  }
  if (c.op === "lead.assign") {
    const holder = (await staff(db)).find((s) => s.actor === c.assignee);
    if (!holder) return problem("not_found", 404);
    if (lead.assignee && lead.assignee !== holder.actor && !c.reason) return problem("reason", 400);
    await db.query(
      "update crm.web_leads set team=$3,assignee=$4,reason=coalesce($5,reason),version=version+1 where tenant=$1 and id=$2",
      [t, c.id, holder.team, holder.actor, c.reason ?? null],
    );
    return json({ ok: true });
  }
  if (!lead.assignee) return problem("unassigned", 409);
  if (!(await createRight(db, "customer", "deal"))) return problem("denied", 403);
  let customer = c.customer ?? null;
  if (customer && !(await readable(db, t, customer, "customer"))) return problem("not_found", 404);
  const stop = (await held(db, "lead", c.id)) ?? (customer && (await held(db, "customer", customer)));
  if (stop) return problem(stop, 409);
  if (!customer && !c.create) {
    const matches = await db.query("select * from crm.web_matches('lead',$1)", [c.id]);
    if (matches.rowCount) return problem("matches", 409, { matches: matches.rows });
  }
  customer ??= await newCustomer(db, t, lead, lead);
  const deal = (
    await db.query<{ id: string }>(
      "insert into crm.records(tenant,resource,title,team,assignee) values($1,'deal',$2,$3,$4) returning id",
      [t, String(lead.project ?? lead.name).slice(0, 160), lead.team, lead.assignee],
    )
  ).rows[0].id;
  await db.query(
    "update crm.web_leads set status='converted',customer=$3,deal=$4,version=version+1 where tenant=$1 and id=$2",
    [t, c.id, customer, deal],
  );
  return json({ customer, deal, repeated: false });
}

async function requestCommand(
  db: Db,
  m: Membership,
  c: Extract<WebCommand, { op: `request.${string}` }>,
) {
  const t = m.tenant;
  const { rows } = await db.query(
    "select id,version,status,company,phone_raw,phone,email,province,source from crm.dealer_requests where tenant=$1 and id=$2",
    [t, c.id],
  );
  const request = rows[0];
  if (!request) return problem("not_found", 404);
  if (request.version !== c.version || request.status !== "open") return problem("conflict", 409);
  if (c.op === "request.reject") {
    const done = await db.query(
      "update crm.dealer_requests set status='rejected',reason=$3,version=version+1 where tenant=$1 and id=$2 and status='open'",
      [t, c.id, c.reason],
    );
    return done.rowCount ? json({ ok: true }) : problem("conflict", 409);
  }
  let customer = c.customer;
  const waiting = await held(db, "request", c.id);
  if (waiting) return problem(waiting, 409);
  if (customer) {
    if (!(await readable(db, t, customer, "customer"))) return problem("not_found", 404);
    const gone = await held(db, "customer", customer);
    if (gone) return problem(gone, 409);
  } else {
    const holder = (await staff(db)).find((s) => s.actor === c.assignee);
    if (!holder) return problem("unassigned", 409);
    if (!(await createRight(db, "customer"))) return problem("denied", 403);
    customer = await newCustomer(
      db,
      t,
      { team: holder.team, assignee: holder.actor },
      { ...request, name: String(request.company).slice(0, 160) } as Parameters<typeof newCustomer>[3],
    );
  }
  await db.query(
    "insert into crm.dealers(tenant,customer) values($1,$2) on conflict(tenant,customer) do nothing",
    [t, customer],
  );
  const dealer = (
    await db.query<{ id: string }>("select id from crm.dealers where tenant=$1 and customer=$2", [t, customer])
  ).rows[0];
  // Ném lỗi để hủy cả giao dịch, không để lại khách vừa tạo.
  if (!dealer) throw Error("Denied");
  await db.query(
    "update crm.dealer_requests set status='accepted',dealer=$3,version=version+1 where tenant=$1 and id=$2 and status='open'",
    [t, c.id, dealer.id],
  );
  return json({ customer, dealer: dealer.id });
}

async function dossierCommand(
  db: Db,
  m: Membership,
  c: Extract<WebCommand, { op: `dossier.${string}` }>,
) {
  const t = m.tenant;
  const { rows } = await db.query(
    "select id,version,source,dealer_ref,dealer from crm.web_dossiers where tenant=$1 and id=$2 for update",
    [t, c.id],
  );
  const dossier = rows[0];
  if (!dossier) return problem("not_found", 404);
  if (dossier.version !== c.version) return problem("conflict", 409);
  if (c.op === "dossier.stage") {
    await db.query(
      "update crm.web_dossiers set stage=$3,version=version+1 where tenant=$1 and id=$2",
      [t, c.id, c.stage],
    );
    return json({ ok: true });
  }
  if (c.op === "dossier.deal") {
    if (!(await readable(db, t, c.deal, "deal"))) return problem("not_found", 404);
    await db.query("update crm.web_dossiers set deal=$3,version=version+1 where tenant=$1 and id=$2", [
      t,
      c.id,
      c.deal,
    ]);
    return json({ ok: true });
  }
  if (dossier.dealer) return problem("account_taken", 409);
  if (!(await db.query("select 1 from crm.dealers where tenant=$1 and id=$2", [t, c.dealer])).rowCount)
    return problem("not_found", 404);
  await db.query(
    "insert into crm.dealer_accounts(tenant,source,dealer_ref,dealer,linked_by) values($1,$2,$3,$4,$5)",
    [t, dossier.source, dossier.dealer_ref, c.dealer, m.actor],
  );
  // Mọi hồ sơ của tài khoản này cùng ra khỏi hàng chờ.
  const linked = await db.query(
    "update crm.web_dossiers set dealer=$4,version=version+1 where tenant=$1 and source=$2 and dealer_ref=$3 and dealer is null",
    [t, dossier.source, dossier.dealer_ref, c.dealer],
  );
  return json({ linked: linked.rowCount });
}

export async function webApi(req: Request, db: Db, m: Membership) {
  if (m.position === "dealer") return problem("denied", 403);
  if (req.method === "GET") {
    const q = webQuery.safeParse(Object.fromEntries(new URL(req.url).searchParams));
    return q.success ? read(db, m, q.data) : problem("invalid_query", 400);
  }
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const parsed = webCommand.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return problem("invalid_command", 400);
  const c = parsed.data;
  if (!(await allowed(db, needs[c.op]))) return problem("denied", 403);
  // Cùng khóa với crm.web_accept: gắn tài khoản không bỏ sót hồ sơ đang tới.
  await db.query("select pg_advisory_xact_lock(hashtextextended($1,10))", [m.tenant]);
  if (
    c.op === "privacy.find" ||
    c.op === "privacy.correct" ||
    c.op === "privacy.consent" ||
    c.op === "privacy.request" ||
    c.op === "privacy.decide" ||
    c.op === "privacy.expire"
  )
    return reply(await privacyCommand(db, m, c));
  if (c.op === "event.retry") {
    const { rows } = await db.query("select crm.web_retry($1) outcome", [c.id]);
    return json({ outcome: rows[0].outcome });
  }
  if (c.op === "lead.status" || c.op === "lead.assign" || c.op === "lead.convert" || c.op === "lead.consent")
    return leadCommand(db, m, c);
  if (c.op === "request.accept" || c.op === "request.reject") return requestCommand(db, m, c);
  return dossierCommand(db, m, c);
}

export async function handleWeb(req: Request) {
  try {
    return await guarded(req, webApi);
  } catch (error) {
    return failure(error);
  }
}

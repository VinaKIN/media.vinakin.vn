// Bộ kiểm tra đợt 2 trên PostgreSQL. Dùng chung cho bản trong tiến trình (npm test) và máy chủ thật (integration).
// Mọi tên, số điện thoại, email đều là giả định.
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import type { TestContext } from "node:test";
import type { Pool } from "pg";
import { failure } from "../../lib/crm/records";
import { transaction, verifyChain } from "../../lib/crm/security";
import { webApi } from "../../lib/web/api";
import { receive } from "../../lib/web/intake";
import { leadView, page, leadRow, type LeadRow } from "../../lib/web/live";
import { assignLead, hasConsent } from "../../lib/web/rules";
import { sign, type IntakeKey } from "../../lib/web/signature";
import { postgresStore } from "../../lib/web/store";

type Admin = { query: (sql: string, values?: unknown[]) => Promise<{ rows: any[] }> }; // eslint-disable-line @typescript-eslint/no-explicit-any
export type WebEnv = { admin: Admin; runtime: Pool; intake: Pool };

export async function webSuite(t: TestContext, { admin, runtime, intake }: WebEnv) {
  const tenant = uuid(),
    other = uuid(),
    g = uuid(),
    h = uuid();
  const one = async (sql: string, values?: unknown[]) => (await admin.query(sql, values)).rows[0];
  const count = async (table: string, where = "true", values: unknown[] = []) =>
    Number((await one(`select count(*)::int n from crm.${table} where ${where}`, values)).n);

  async function member(tid: string, position: string, team: string | null, dealer: string | null = null) {
    const actor = uuid(),
      sid = uuid(),
      cert = uuid() + uuid();
    await admin.query("insert into crm.members values($1,$2,$3,$4,$5,true)", [tid, actor, position, team, dealer]);
    await admin.query("insert into crm.role_contexts values($1,$2,$3,$4,$5,true)", [tid, actor, position, team, dealer]);
    await admin.query(
      "insert into crm.sessions(sid,tenant,actor,device,expires,selected_role) values($1,$2,$3,$4,now()+interval '1 hour',$5)",
      [sid, tid, actor, cert, position],
    );
    return { sub: actor, sid, cnf: { "x5t#S256": cert }, iat: 1, exp: 2, nbf: 1 };
  }
  type User = Awaited<ReturnType<typeof member>>;
  const grant = (user: User, position: string, pairs: string[]) =>
    admin.query(
      `insert into crm.grants(tenant,actor,position,resource,op,reviewed) select m.tenant,m.actor,$2,split_part(x,':',1),split_part(x,':',2),true
       from crm.members m cross join unnest($3::text[]) x where m.actor=$1`,
      [user.sub, position, pairs],
    );
  const own = ["web.lead:read", "web.lead:update", "web.dossier:read", "web.dossier:update", "web.dealer:read"];
  const lead = [
    ...own,
    "web.lead:transfer",
    "web.dossier:approve",
    "web.dealer:approve",
    "web.request:read",
    "web.request:approve",
    "web.event:read",
    "web.event:replay",
  ];
  const records = ["customer:read", "customer:create", "deal:read", "deal:create"];

  const director = await member(tenant, "director", null),
    manager = await member(tenant, "manager", g),
    manager2 = await member(tenant, "manager", h),
    sale = await member(tenant, "sale", g),
    sale2 = await member(tenant, "sale", g),
    dealer = await member(tenant, "dealer", null, uuid()),
    stranger = await member(other, "director", null);

  const key = (id: string, source: "gertio" | "romadio", more: Partial<IntakeKey> = {}): IntakeKey => ({
    id,
    secret: (id + "-gia-dinh-khong-dung-that-000000000000").slice(0, 40),
    source,
    tenant,
    hosts: [source + ".com"],
    ...more,
  });
  const gertio = key("g1", "gertio"),
    romadio = key("r1", "romadio", { stages: { "bao-gia": "quoting" } });
  const keys = [gertio, romadio];
  const store = postgresStore(intake);
  async function post(body: string, by = gertio, now = new Date()) {
    const at = String(Math.floor(now.getTime() / 1000));
    const res = await receive(
      new Request("https://crm.example.test/api/intake/web", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-vk-key-id": by.id,
          "x-vk-timestamp": at,
          "x-vk-signature": "v1=" + sign(by.secret, at, body),
        },
        body,
      }),
      { keys, store, allow: async () => true, now: () => now },
    );
    return { status: res.status, text: await res.text() };
  }
  const event = (type: string, data: object, occurred = new Date()) =>
    JSON.stringify({ schema: "1", event_id: uuid(), type, occurred_at: occurred.toISOString(), data });
  const agree = (granted = true, at = new Date(Date.now() - 60_000)) => ({
    purpose: "contact",
    granted,
    at: at.toISOString(),
    policy_version: "2026-01",
    notice_id: "n1",
  });
  let serial = 0;
  const form = (submission: string, over: object = {}) => ({
    submission_id: submission,
    form: "contact",
    name: "Khách Giả Định " + ++serial,
    phone: "+84 900 000 " + String(100 + serial),
    email: `khach${serial}@example.test`,
    province: "Hà Nội",
    message: "Nội dung giả định",
    consent: agree(),
    ...over,
  });
  const dossier = (code: string, revision: number, over: object = {}, host = "romadio.com") => ({
    dossier_code: code,
    dealer_ref: "DL-1",
    stage: "quoting",
    est_value_vnd: 250_000_000,
    updated_at: new Date().toISOString(),
    revision,
    dossier_url: `https://${host}/ho-so?ma=${code}`,
    ...over,
  });

  const api = (user: User, input: string | object) =>
    transaction(runtime, user, (c, m) =>
      webApi(
        typeof input === "string"
          ? new Request("http://localhost/api/web?" + input)
          : new Request("http://localhost/api/web", { method: "POST", body: JSON.stringify(input) }),
        c,
        m,
      ),
    ).catch(failure);
  const leads = async (user: User, more = "") =>
    page(leadRow).parse(await (await api(user, "view=leads&limit=100" + more)).json()).rows;
  const leadOf = async (submission: string) =>
    one("select * from crm.web_leads where tenant=$1 and submission_id=$2", [tenant, submission]);
  const detail = async (user: User, id: string) => leadView.parse(await (await api(user, "view=lead&id=" + id)).json());

  await t.test("mặc định tắt: khóa đúng vẫn bị từ chối khi kênh chưa mở", async () => {
    const body = event("lead.submitted", form("OFF-1"));
    assert.equal((await post(body)).status, 503);
    await admin.query("insert into crm.web_channels(tenant,source) values($1,'gertio'),($1,'romadio')", [tenant]);
    assert.equal((await post(body)).status, 503);
    assert.equal(await count("web_events"), 0);
    await admin.query("update crm.web_channels set enabled=true where tenant=$1", [tenant]);
    // Chưa ai được cấp quyền: mọi vai trò đều bị từ chối.
    for (const u of [director, manager, sale, dealer]) assert.equal((await api(u, "view=leads")).status, 403);
    for (const u of [director, stranger]) await grant(u, "director", [...lead, ...records]);
    for (const u of [manager, manager2]) await grant(u, "manager", [...lead, ...records]);
    for (const u of [sale, sale2]) await grant(u, "sale", [...lead, ...records]);
    await grant(dealer, "dealer", [...lead, ...records]);
    await admin.query(
      "insert into crm.web_staff select tenant,actor,'Nhân viên giả định' from crm.members where tenant=$1 and position='sale'",
      [tenant],
    );
  });

  await t.test("W2 mười lần đồng thời chỉ tạo một khách; khác nội dung trả 409", async () => {
    const body = event("lead.submitted", form("W2-1"));
    const all = await Promise.all(Array.from({ length: 10 }, () => post(body)));
    assert.deepEqual(all.map((r) => r.status).sort(), [...Array(9).fill(200), 202]);
    assert.equal(await count("web_leads", "submission_id='W2-1'"), 1);
    assert.equal((await post(body.replace("Nội dung", "Noi dung"))).status, 409);
    // Cùng mã phiếu với event_id mới cũng không tạo khách thứ hai.
    assert.equal((await post(event("lead.submitted", form("W2-1")))).status, 202);
    assert.equal(await count("web_leads", "submission_id='W2-1'"), 1);
    const c = await one("select duplicates,conflicts from crm.web_counts where tenant=$1 and source='gertio'", [tenant]);
    assert.deepEqual([c.duplicates, c.conflicts], [9, 1]);
    const row = await leadOf("W2-1");
    assert.match(row.phone, /^0900000\d{3}$/);
    assert.match(row.phone_raw, /^\+84 /);
  });

  await t.test("W3 bản cũ đến sau không ghi đè", async () => {
    assert.equal((await post(event("dossier.upserted", dossier("HS-3", 3)), romadio)).status, 202);
    assert.equal(
      (await post(event("dossier.upserted", dossier("HS-3", 2, { stage: "intake", est_value_vnd: 1 })), romadio)).status,
      202,
    );
    const row = await one("select revision,stage,est_value_vnd::float8 v from crm.web_dossiers where dossier_code='HS-3'");
    assert.deepEqual([row.revision, row.stage, row.v], [3, "quoting", 250_000_000]);
    assert.equal(await count("web_events", "ref='HS-3' and outcome='late'"), 1);
    // Mười bản khác nhau cùng lúc: giữ bản lớn nhất.
    await Promise.all(
      [5, 9, 4, 7, 10, 6, 8].map((n) => post(event("dossier.upserted", dossier("HS-3", n)), romadio)),
    );
    assert.equal((await one("select revision from crm.web_dossiers where dossier_code='HS-3'")).revision, 10);
  });

  await t.test("W3 lỗi giữa chừng: không trả 202 khi DB hỏng, không mất sự kiện khi xử lý lỗi", async () => {
    const body = event("lead.submitted", form("W3-DB"));
    await admin.query(`create function crm.test_break() returns trigger language plpgsql as $$ begin raise exception 'disk' using errcode='53100'; end $$`);
    await admin.query("create trigger test_break before insert on crm.web_events for each row execute function crm.test_break()");
    assert.equal((await post(body)).status, 503);
    await admin.query("drop trigger test_break on crm.web_events");
    await admin.query("drop function crm.test_break()");
    assert.equal(await count("web_leads", "submission_id='W3-DB'"), 0);
    assert.equal(await count("web_events", "ref='W3-DB'"), 0);
    assert.equal((await post(body)).status, 202);
    assert.equal(await count("web_leads", "submission_id='W3-DB'"), 1);

    await admin.query("alter table crm.web_leads add constraint test_fail check(submission_id<>'W3-LOI')");
    assert.equal((await post(event("lead.submitted", form("W3-LOI")))).status, 202);
    const kept = await one(
      "select e.id,e.outcome,e.code,f.payload->>'submission_id' ref from crm.web_events e join crm.web_failures f using(tenant,id) where e.ref='W3-LOI'",
    );
    assert.deepEqual([kept.outcome, kept.code, kept.ref], ["failed", "23514", "W3-LOI"]);
    const retry = { op: "event.retry", id: kept.id };
    for (const u of [sale, dealer]) assert.equal((await api(u, retry)).status, 403);
    assert.equal((await api(stranger, retry)).status, 404);
    assert.deepEqual(await (await api(manager, retry)).json(), { outcome: "failed" });
    await admin.query("alter table crm.web_leads drop constraint test_fail");
    assert.deepEqual(await (await api(manager, retry)).json(), { outcome: "applied" });
    assert.equal((await api(manager, retry)).status, 404);
    assert.equal(await count("web_leads", "submission_id='W3-LOI'"), 1);
    // Xử lý xong thì không giữ thêm một bản dữ liệu cá nhân.
    const done = await one("select payload,derived,state,attempts from crm.web_failures where id=$1", [kept.id]);
    assert.deepEqual([done.payload, done.derived, done.state, done.attempts], [null, null, "done", 3]);
  });

  await t.test("W4 crm_intake chỉ gọi được một hàm", async () => {
    const c = await intake.connect();
    try {
      for (const table of [
        "crm.records",
        "crm.sessions",
        "crm.members",
        "crm.grants",
        "crm.customer_profiles",
        "crm.web_leads",
        "crm.web_events",
        "crm.web_consents",
        "crm.web_channels",
        "crm.dealers",
        "crm.audit_log",
        "vault.cost_ledger",
        "authn.factor",
      ])
        await assert.rejects(c.query("select * from " + table), { code: "42501" }, table);
      await assert.rejects(c.query("insert into crm.web_channels values($1,'gertio',true)", [other]), { code: "42501" });
      for (const call of ["crm.identity()", "crm.web_retry(gen_random_uuid())", "crm.web_right('lead','read')"])
        await assert.rejects(c.query("select " + call), { code: "42501" }, call);
    } finally {
      c.release();
    }
    const callable = await admin.query(
      "select proname from pg_proc where pronamespace in ('crm'::regnamespace,'vault'::regnamespace,'authn'::regnamespace) and has_function_privilege('crm_intake',oid,'execute')",
    );
    assert.deepEqual(callable.rows.map((r) => r.proname), ["web_accept"]);
    const role = await one("select rolcanlogin,rolsuper,rolbypassrls from pg_roles where rolname='crm_intake'");
    assert.deepEqual(Object.values(role), [false, false, false]);
    // Tenant trong body bị từ chối; tenant chưa mở kênh không ghi được gì.
    const body = JSON.parse(event("lead.submitted", form("W4-1")));
    assert.equal((await post(JSON.stringify({ ...body, tenant: other }))).status, 400);
    assert.equal((await post(JSON.stringify({ ...body, data: { ...body.data, tenant: other } }))).status, 400);
    assert.equal(await count("web_leads", "tenant=$1", [other]), 0);
  });

  await t.test("W4 RLS chặn chéo tenant và vai trò", async () => {
    assert.ok((await leads(director)).length >= 3);
    assert.deepEqual(await leads(stranger), []);
    const row = await leadOf("W2-1");
    assert.equal((await api(stranger, "view=lead&id=" + row.id)).status, 404);
    assert.equal((await api(dealer, "view=leads")).status, 403);
    const raw = await runtime.connect();
    try {
      // Không có phiên thì không thấy dòng nào, kể cả tự đặt biến của phía máy.
      await raw.query("begin");
      await raw.query("select set_config('crm.web_tenant',$1,true)", [tenant]);
      for (const table of ["web_leads", "web_dossiers", "dealer_requests", "web_consents", "customer_profiles", "dealers"])
        assert.equal((await raw.query("select 1 from crm." + table)).rows.length, 0, table);
      await raw.query("rollback");
      for (const sql of [
        "select payload from crm.web_failures",
        "select content_hash from crm.web_events",
        "delete from crm.web_leads",
        "update crm.web_leads set name='x'",
        "select * from crm.web_routes",
        "select crm.web_accept(null,null,null,null,null,null,null,null)",
      ])
        await assert.rejects(raw.query(sql), { code: "42501" }, sql);
    } finally {
      raw.release();
    }
  });

  await t.test("W7 nguồn theo khóa, trùng mã hồ sơ, giai đoạn lạ, trường chủ nhà", async () => {
    const both = "HS-CHUNG";
    assert.equal((await post(event("dossier.upserted", dossier(both, 1)), gertio)).status, 400);
    assert.equal((await post(event("dossier.upserted", dossier(both, 1)), romadio)).status, 202);
    assert.equal(
      (await post(event("dossier.upserted", dossier(both, 1, {}, "gertio.com")), gertio)).status,
      202,
    );
    const rows = (await admin.query("select source from crm.web_dossiers where dossier_code=$1 order by source", [both])).rows;
    assert.deepEqual(rows.map((r) => r.source), ["gertio", "romadio"]);
    for (const extra of [{ owner_name: "Giả định" }, { owner_phone: "0900000009" }, { address: "Số 1" }])
      assert.equal((await post(event("dossier.upserted", dossier("HS-CN", 1, extra)), romadio)).status, 400);
    await post(event("dossier.upserted", dossier("HS-LA", 1, { stage: "cho-ky-duyet" })), romadio);
    await post(event("dossier.upserted", dossier("HS-MAP", 1, { stage: "bao-gia" })), romadio);
    const stage = async (code: string) =>
      (await one("select stage from crm.web_dossiers where dossier_code=$1", [code])).stage;
    assert.equal(await stage("HS-LA"), null);
    assert.equal(await stage("HS-MAP"), "quoting");
    const waiting = await (await api(manager, "view=dossiers&state=pending&limit=100")).json();
    assert.ok(waiting.rows.some((r: { dossier_code: string }) => r.dossier_code === "HS-LA"));
  });

  await t.test("chia khách theo tỉnh giống hàm nghiệp vụ chung, không khớp thì vào hàng chờ", async () => {
    await admin.query(
      "insert into crm.web_routes(tenant,province,assignee,team) values($1,'Đà Nẵng',$2,$4),($1,'Đà Nẵng',$3,$4)",
      [tenant, sale.sub, sale2.sub, g],
    );
    const held = new Map<string, number>([sale.sub, sale2.sub].map((id) => [id, 0]));
    for (let i = 0; i < 5; i++) {
      const expected = assignLead(
        "Đà Nẵng",
        [...held].map(([id, newLeads]) => ({ id, provinces: ["Đà Nẵng"], newLeads })),
      )!;
      await post(event("lead.submitted", form("DN-" + i, { province: "Đà Nẵng" })));
      assert.equal((await leadOf("DN-" + i)).assignee, expected);
      held.set(expected, held.get(expected)! + 1);
    }
    assert.equal((await leadOf("W2-1")).assignee, null);
    // Người đã nghỉ không được chia thêm.
    await admin.query("update crm.members set enabled=false where actor=$1", [sale2.sub]);
    for (const n of [5, 6]) {
      await post(event("lead.submitted", form("DN-" + n, { province: "Đà Nẵng" })));
      assert.equal((await leadOf("DN-" + n)).assignee, sale.sub);
    }
    await admin.query("update crm.members set enabled=true where actor=$1", [sale2.sub]);
  });

  await t.test("Q70 hạn trả lời: chiều thứ Bảy và Chủ nhật dồn sang 08:30 thứ Hai", async () => {
    const cases = [
      ["Q70-1", "2026-12-26T09:00:00+07:00", "2026-12-26T09:30:00+07:00"],
      ["Q70-2", "2026-12-26T11:50:00+07:00", "2026-12-28T08:20:00+07:00"],
      ["Q70-3", "2026-12-26T14:00:00+07:00", "2026-12-28T08:30:00+07:00"],
      ["Q70-4", "2026-12-27T10:00:00+07:00", "2026-12-28T08:30:00+07:00"],
    ];
    for (const [id, sent, due] of cases) {
      const at = new Date(sent);
      assert.equal((await post(event("lead.submitted", form(id), at), gertio, at)).status, 202);
      const { respond_by } = await one(
        "select respond_by from crm.web_leads where tenant=$1 and submission_id=$2",
        [tenant, id],
      );
      assert.equal(new Date(respond_by).toISOString(), new Date(due).toISOString(), id);
    }
  });

  await t.test("P1 mỗi người chỉ thấy khách trong phạm vi của mình", async () => {
    const mine = await leads(sale),
      theirs = await leads(sale2);
    assert.ok(mine.length && theirs.length);
    assert.ok(mine.every((l) => l.assignee === sale.sub));
    assert.ok(theirs.every((l) => l.assignee === sale2.sub));
    assert.equal((await api(sale, "view=lead&id=" + theirs[0].id)).status, 404);
    assert.equal(
      (await api(sale, { op: "lead.status", id: theirs[0].id, version: 1, status: "contacting" })).status,
      404,
    );
    // QLKD nhóm khác thấy hàng chờ chung, không thấy khách của nhóm này.
    assert.ok((await leads(manager2)).every((l) => l.assignee === null));
    assert.equal((await leads(manager)).length, (await leads(director)).length);
    for (const view of ["requests", "channels", "events"]) assert.equal((await api(sale, "view=" + view)).status, 403);
    const me = await (await api(sale, "view=me")).json();
    assert.deepEqual(me.staff.map((s: { actor: string }) => s.actor), [sale.sub]);
    assert.deepEqual(me.rights.sort(), ["dealer.read", "dossier.read", "dossier.update", "lead.read", "lead.update"]);
  });

  await t.test("trạng thái, phân công, phiên bản cũ", async () => {
    const target = (await leads(sale)).find((l) => l.status === "new")!;
    const act = (user: User, more: object, version = target.version) => api(user, { id: target.id, version, ...more });
    assert.equal((await act(sale, { op: "lead.assign", assignee: sale2.sub })).status, 403);
    assert.equal((await act(sale, { op: "lead.status", status: "rejected" })).status, 400);
    assert.equal((await act(sale, { op: "lead.status", status: "contacting" })).status, 200);
    assert.equal((await act(sale, { op: "lead.status", status: "qualified" })).status, 409);
    const { lead: now } = await detail(sale, target.id);
    assert.ok(now.replied_at && now.version === target.version + 1 && !now.overdue);
    assert.equal((await act(manager2, { op: "lead.assign", assignee: sale2.sub }, now.version)).status, 404);
    assert.equal((await act(manager, { op: "lead.assign", assignee: uuid() }, now.version)).status, 404);
    // Đang có người phụ trách thì chuyển đi phải nêu lý do.
    const bare = await act(manager, { op: "lead.assign", assignee: sale2.sub }, now.version);
    assert.deepEqual([bare.status, (await bare.json()).error], [400, "reason"]);
    const moved = { op: "lead.assign", assignee: sale2.sub, reason: "Sale nghỉ phép" };
    assert.equal((await act(manager, moved, now.version)).status, 200);
    assert.equal((await one("select reason from crm.web_leads where id=$1", [target.id])).reason, "Sale nghỉ phép");
    assert.equal((await api(sale, "view=lead&id=" + target.id)).status, 404);
    // Bỏ qua API, ghi thẳng bằng phiên của Sale: DB vẫn chặn.
    await assert.rejects(
      transaction(runtime, sale2, (c) =>
        c.query("update crm.web_leads set assignee=$2,version=version+1 where id=$1", [target.id, sale.sub]),
      ),
      { code: "42501" },
    );
    // QLKD có quyền sửa nhưng chưa được duyệt quyền giao: API và DB đều chặn.
    const transfer = "update crm.grants set reviewed=$2 where actor=$1 and resource='web.lead' and op='transfer'";
    await admin.query(transfer, [manager.sub, false]);
    const held = await one("select id,version from crm.web_leads where id=$1", [target.id]);
    assert.equal(
      (await api(manager, { op: "lead.assign", id: held.id, version: held.version, assignee: sale.sub })).status,
      403,
    );
    await assert.rejects(
      transaction(runtime, manager, (c) =>
        c.query("update crm.web_leads set assignee=$2,version=version+1 where id=$1", [held.id, sale.sub]),
      ),
      { code: "42501" },
    );
    await admin.query(transfer, [manager.sub, true]);
  });

  await t.test("C1 rút đồng ý có hiệu lực ngay, còn lịch sử", async () => {
    await post(event("lead.submitted", form("C1-1", { form: "footer", province: "Đà Nẵng" })));
    const { id, version } = await leadOf("C1-1");
    const state = async () => (await detail(director, id)).lead.contact;
    assert.equal(await state(), true);
    // Biểu mẫu chân trang chỉ cấp contact.
    assert.deepEqual((await detail(director, id)).consents.map((c) => c.purpose), ["contact"]);
    await post(event("consent.changed", { submission_id: "C1-1", purpose: "contact", granted: false }));
    assert.equal(await state(), false);
    const call = { op: "lead.status", id, version, status: "contacting" };
    const refused = await api(director, call);
    assert.deepEqual([refused.status, (await refused.json()).error], [409, "no_contact"]);
    // Đồng hồ web chạy nhanh không thắng được lần rút sau đó.
    await post(
      event("consent.changed", { submission_id: "C1-1", purpose: "contact", granted: true }, new Date(Date.now() + 864e5)),
    );
    assert.equal(await state(), true);
    await post(event("consent.changed", { submission_id: "C1-1", purpose: "contact", granted: false }));
    assert.equal(await state(), false);
    assert.equal(
      (await api(director, { op: "lead.consent", id, purpose: "contact", granted: true, reason: "Khách gọi lại" })).status,
      200,
    );
    assert.equal(await state(), true);
    const { consents } = await detail(director, id);
    assert.equal(consents.length, 5);
    assert.equal(hasConsent(consents, "contact"), true);
    assert.equal(hasConsent(consents, "marketing"), false);
    for (const sql of ["update crm.web_consents set granted=true", "delete from crm.web_consents"])
      await assert.rejects(admin.query(sql), /append only/);
    // Rút đồng ý tới trước biểu mẫu vẫn được tính.
    await post(event("consent.changed", { submission_id: "C1-2", purpose: "contact", granted: false }));
    await post(event("lead.submitted", form("C1-2")));
    assert.equal((await detail(director, (await leadOf("C1-2")).id)).lead.contact, false);
    // Quá hạn phản hồi không tính khách đã rút đồng ý.
    await admin.query("alter table crm.web_leads disable trigger user");
    await admin.query("update crm.web_leads set respond_by=now()-interval '1 day' where submission_id in ('C1-2','W3-DB')");
    await admin.query("alter table crm.web_leads enable trigger user");
    const late = (await leads(director, "&overdue=1")).map((l) => l.id);
    assert.ok(late.includes((await leadOf("W3-DB")).id));
    assert.ok(!late.includes((await leadOf("C1-2")).id));
  });

  await t.test("L1 chuyển cơ hội hai lần chỉ tạo một; không tự gộp khách trùng", async () => {
    const row = await leadOf("DN-5");
    const convert = { op: "lead.convert", id: row.id, version: row.version };
    const waiting = await leadOf("W2-1");
    assert.equal(
      (await (await api(manager, { op: "lead.convert", id: waiting.id, version: waiting.version })).json()).error,
      "unassigned",
    );
    const before = await count("records", "tenant=$1", [tenant]);
    const both = await Promise.all([api(sale, convert), api(sale, convert)]);
    const results = await Promise.all(both.map((r) => r.json()));
    assert.deepEqual(both.map((r) => r.status), [200, 200]);
    assert.equal(results[0].deal, results[1].deal);
    assert.deepEqual(results.map((r) => r.repeated).sort(), [false, true]);
    assert.equal(await count("records", "tenant=$1", [tenant]), before + 2);

    // Cùng số điện thoại: phải chọn gắn vào khách có sẵn hoặc tạo mới.
    await post(event("lead.submitted", form("TRUNG-1", { phone: row.phone_raw, email: undefined, province: "Đà Nẵng" })));
    const twin = await leadOf("TRUNG-1");
    const again = { op: "lead.convert", id: twin.id, version: twin.version };
    const asked = await api(manager, again);
    const { error, matches } = await asked.json();
    assert.deepEqual([asked.status, error, matches.length], [409, "matches", 1]);
    assert.equal(matches[0].customer, results[0].customer);
    const joined = await (await api(manager, { ...again, customer: matches[0].customer })).json();
    assert.equal(joined.customer, results[0].customer);
    assert.equal(await count("records", "tenant=$1", [tenant]), before + 3);

    // Khách khớp nhưng thuộc người khác: chỉ báo có, không lộ tên hay mã.
    await post(event("lead.submitted", form("TRUNG-2", { phone: row.phone_raw })));
    const third = await leadOf("TRUNG-2");
    await api(manager, { op: "lead.assign", id: third.id, version: third.version, assignee: sale2.sub, reason: "Chia lại" });
    assert.deepEqual((await detail(sale2, third.id)).matches, [{ customer: null, label: null, code: null }]);
    assert.equal(
      (await api(sale2, { op: "lead.convert", id: third.id, version: third.version + 1, customer: results[0].customer }))
        .status,
      404,
    );
  });

  await t.test("đại lý: xét yêu cầu, gắn tài khoản, hồ sơ ra khỏi hàng chờ", async () => {
    await post(
      event("dealer.requested", {
        request_id: "RQ-1",
        company_name: "Đại lý Giả Định",
        contact_name: "Người Giả Định",
        phone: "0900000777",
        email: "daily@example.test",
        consent: agree(),
      }),
      romadio,
    );
    await post(event("lead.submitted", form("CT-DL", { form: "footer", party: "dealer" })));
    const list = (await (await api(manager, "view=requests&status=open")).json()).rows;
    assert.equal(list.length, 2);
    assert.equal(await count("dealers"), 0); // Không tự tạo đại lý.
    const request = list.find((r: { source: string }) => r.source === "romadio");
    const base = { id: request.id, version: request.version };
    assert.equal((await api(manager, { op: "request.accept", ...base })).status, 409);
    const accepted = await (await api(manager, { op: "request.accept", ...base, assignee: sale.sub })).json();
    assert.ok(accepted.dealer && accepted.customer);
    assert.equal((await api(manager, { op: "request.reject", ...base, reason: "Muộn" })).status, 409);

    const pending = (await (await api(manager, "view=dossiers&state=pending&limit=100")).json()).rows;
    const row = pending.find((d: { dossier_code: string; source: string }) => d.dossier_code === "HS-CHUNG" && d.source === "romadio");
    assert.equal((await (await api(sale, "view=dossiers&limit=100")).json()).rows.length, 0);
    const link = { op: "dossier.link", id: row.id, version: row.version, dealer: accepted.dealer };
    assert.equal((await api(sale, link)).status, 403);
    const { linked } = await (await api(manager, link)).json();
    assert.equal(linked, 4);
    // Hồ sơ Gertio cùng dealer_ref không bị gắn theo.
    assert.equal(
      (await one("select dealer from crm.web_dossiers where dossier_code='HS-CHUNG' and source='gertio'")).dealer,
      null,
    );
    const seen = (await (await api(sale, "view=dossiers&limit=100")).json()).rows;
    assert.equal(seen.length, 4);
    assert.equal(seen[0].dealer_name, "Đại lý Giả Định");
    assert.equal((await (await api(sale2, "view=dossiers&limit=100")).json()).rows.length, 0);
    const odd = seen.find((d: { stage: string | null }) => !d.stage);
    const fix = { op: "dossier.stage", id: odd.id, version: odd.version, stage: "contract" };
    assert.equal((await api(sale, fix)).status, 403);
    assert.equal((await api(manager, fix)).status, 200);
    // Người dùng đã chọn giai đoạn thì bản sau cùng giá trị lạ không xóa mất.
    await post(event("dossier.upserted", dossier("HS-LA", 2, { stage: "cho-ky-duyet" })), romadio);
    assert.equal((await one("select stage from crm.web_dossiers where dossier_code='HS-LA'")).stage, "contract");
    // Có quyền sửa hồ sơ mà không có quyền gắn đại lý thì cũng không gỡ được, kể cả ghi thẳng vào DB.
    const right = "update crm.grants set reviewed=$2 where actor=$1 and resource='web.dealer' and op='approve'";
    await admin.query(right, [manager.sub, false]);
    await assert.rejects(
      transaction(runtime, manager, (c) =>
        c.query("update crm.web_dossiers set dealer=null,version=version+1 where id=$1", [row.id]),
      ),
      { code: "42501" },
    );
    await admin.query(right, [manager.sub, true]);
    const dealers = (await (await api(sale, "view=dealers")).json()).rows;
    assert.deepEqual(dealers[0].accounts, [{ source: "romadio", ref: "DL-1" }]);
  });

  await t.test("phân trang và trạng thái kênh", async () => {
    const all = await leads(director),
      seen: LeadRow[] = [];
    for (let next = "", n = 0; n < 50; n++) {
      const p = await (await api(director, "view=leads&limit=4" + next)).json();
      seen.push(...p.rows);
      if (!p.next) break;
      next = "&before=" + p.next;
    }
    assert.deepEqual(seen.map((l) => l.id), all.map((l) => l.id));
    for (const bad of ["view=leads&limit=1000", "view=leads&sql=1", "view=x", ""])
      assert.equal((await api(director, bad)).status, 400);
    const { channels } = await (await api(director, "view=channels")).json();
    assert.deepEqual(channels.map((c: { source: string }) => c.source), ["gertio", "romadio"]);
    assert.equal(channels[1].late >= 1 && channels[0].failed === 0, true);
  });

  await t.test("W5 log và câu trả lời lỗi không chứa dữ liệu cá nhân", async (s) => {
    const lines: string[] = [];
    for (const level of ["log", "info", "warn", "error"] as const)
      s.mock.method(console, level, (...args: unknown[]) => lines.push(args.map(String).join(" ")));
    const secretName = "Tên Bí Mật Giả Định";
    const person = form("W5-1", { name: secretName, phone: "0900000555", email: "bimat@example.test" });
    await admin.query("alter table crm.web_leads add constraint test_fail check(submission_id<>'W5-1')");
    const replies = [
      await post(event("lead.submitted", person)),
      await post(event("lead.submitted", { ...person, la: 1 })),
      await post(event("lead.submitted", person), { ...gertio, secret: "sai".padEnd(40, "0") }),
      await post(event("lead.submitted", person), { ...gertio, id: "khong-co" }),
    ];
    await admin.query("update crm.web_channels set enabled=false where tenant=$1", [tenant]);
    replies.push(await post(event("lead.submitted", person)));
    await admin.query("update crm.web_channels set enabled=true where tenant=$1", [tenant]);
    await admin.query("alter table crm.web_leads drop constraint test_fail");
    assert.deepEqual(replies.map((r) => r.status), [202, 400, 401, 401, 503]);
    const out = lines.concat(replies.map((r) => r.text)).join("\n");
    assert.ok(lines.length);
    for (const word of [secretName, "0900000555", "bimat", gertio.secret, "v1="]) assert.ok(!out.includes(word), word);
    const events = JSON.stringify(await (await api(director, "view=events&limit=100")).json());
    for (const word of [secretName, "0900000555", "bimat"]) assert.ok(!events.includes(word), word);
  });

  await t.test("nhật ký kiểm toán liền mạch, ghi rõ việc của máy và của người", async () => {
    const rows = (await admin.query("select * from crm.audit_log where tenant=$1 order by seq", [tenant])).rows.map((r) => ({
      ...r,
      prev_hash: Buffer.from(r.prev_hash),
      row_hash: Buffer.from(r.row_hash),
    }));
    assert.ok(verifyChain(rows, { tenant, seq: rows.length, hash: rows.at(-1)!.row_hash.toString("hex") }));
    const nil = "00000000-0000-0000-0000-000000000000";
    assert.ok(rows.some((r) => r.event === "web_leads.INSERT" && r.actor === nil));
    assert.ok(rows.some((r) => r.event === "web_leads.UPDATE" && r.actor === manager.sub));
    assert.ok(rows.every((r) => r.actor !== nil || /^(web_|dealer_requests)/.test(r.event)));
    for (const table of ["web_leads", "web_events", "web_dossiers", "dealers", "dealer_accounts", "dealer_requests", "web_consents", "customer_profiles", "web_failures"])
      assert.equal(
        (await one("select relrowsecurity and relforcerowsecurity ok from pg_class where oid=('crm.'||$1)::regclass", [table])).ok,
        true,
        table,
      );
  });
}

// Nhập khách từ file, lưu giữ và xóa dữ liệu cá nhân. Dùng chung cho npm test và integration.
// Mọi tên, số điện thoại, email đều là giả định.
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import type { TestContext } from "node:test";
import { failure } from "../../lib/crm/records";
import { transaction, verifyChain } from "../../lib/crm/security";
import { webApi } from "../../lib/web/api";
import { commitImport, previewImport } from "../../lib/web/importer";
import { dueView, foundView, leadRow, page, personView } from "../../lib/web/live";
import { explainFailure } from "../../lib/web/operator";
import { reconcileStored } from "../../lib/web/reconcile";
import { dueForDeletion } from "../../lib/web/rules";
import { postgresStore } from "../../lib/web/store";
import type { WebEnv } from "./web-suite";

const header = "ma_khach,ten,dien_thoai,email,tinh,nguon,phu_trach,dong_y_muc_dich,dong_y_luc,dong_y_nguon";
export const customerFile = (lines: string[]) => Buffer.from("\uFEFF" + [header, ...lines].join("\r\n"));
/** 3.183 dòng giả định: mã có số 0 đầu, dấu cách bên trong, chữ hoa và chữ thường. */
export const customerLines = (prefix = "") =>
  Array.from({ length: 3183 }, (_, i) => {
    const n = String(i + 1).padStart(5, "0"),
      code = prefix + (i % 10 === 3 ? "KH " + n : i % 10 === 5 ? "kh" + n : i % 10 === 6 ? "KH" + n : n),
      agreed = i % 100 === 0 ? "contact,2026-03-01,Phiếu giấy" : ",,";
    return `${code},Khách giả định ${n},0900 ${n.slice(0, 2)}0 ${n.slice(2)},k${n}@example.test,Hà Nội,Excel,${i % 2 ? "Nhân viên giả định A" : ""},${agreed}`;
  });

/** Tenant giả định riêng cho từng bộ test, cùng các lối gọi như người dùng thật. */
export async function setup({ admin, runtime, intake }: WebEnv) {
  const tenant = uuid(),
    other = uuid(),
    g = uuid(),
    h = uuid();
  const one = async (sql: string, values?: unknown[]) => (await admin.query(sql, values)).rows[0];
  const count = async (table: string, where = "true") =>
    Number((await one(`select count(*)::int n from crm.${table} where tenant=$1 and ${where}`, [tenant])).n);

  async function member(tid: string, position: string, team: string | null, label?: string) {
    const actor = uuid(),
      sid = uuid(),
      cert = uuid() + uuid(),
      dealer = position === "dealer" ? uuid() : null;
    await admin.query("insert into crm.members values($1,$2,$3,$4,$5,true)", [tid, actor, position, team, dealer]);
    await admin.query("insert into crm.role_contexts values($1,$2,$3,$4,$5,true)", [tid, actor, position, team, dealer]);
    await admin.query(
      "insert into crm.sessions(sid,tenant,actor,device,expires,selected_role) values($1,$2,$3,$4,now()+interval '1 hour',$5)",
      [sid, tid, actor, cert, position],
    );
    if (label) await admin.query("insert into crm.web_staff values($1,$2,$3)", [tid, actor, label]);
    return { position, sub: actor, sid, cnf: { "x5t#S256": cert }, iat: 1, exp: 2, nbf: 1 };
  }
  type Member = Awaited<ReturnType<typeof member>>;
  const grant = (user: Member, ...pairs: string[]) =>
    admin.query(
      `insert into crm.grants(tenant,actor,position,resource,op,reviewed) select m.tenant,m.actor,m.position,split_part(x,':',1),split_part(x,':',2),true
       from crm.members m cross join unnest($2::text[]) x where m.actor=$1`,
      [user.sub, pairs],
    );
  const director = await member(tenant, "director", null),
    manager = await member(tenant, "manager", g),
    sale = await member(tenant, "sale", g, "Nhân viên giả định A"),
    sale2 = await member(tenant, "sale", h, "Nhân viên giả định B"),
    dealer = await member(tenant, "dealer", null),
    stranger = await member(other, "director", null);

  const as = <T>(user: Member, work: Parameters<typeof transaction<T>>[2]) => transaction(runtime, user, work);
  const preview = (user: Member, file: Buffer, expect?: number) =>
    as(user, (c, m) => previewImport(c, m.tenant, file, expect));
  const commit = (user: Member, file: Buffer, confirm: string, expect?: number) =>
    as(user, (c, m) => commitImport(c, m.tenant, file, confirm, expect));
  const api = (user: Member, input: string | object) =>
    as(user, (c, m) =>
      webApi(
        typeof input === "string"
          ? new Request("http://localhost/api/web?" + input)
          : new Request("http://localhost/api/web", { method: "POST", body: JSON.stringify(input) }),
        c,
        m,
      ),
    ).catch(failure);
  const told = async (r: Response) => [r.status, (await r.json().catch(() => null))?.error ?? null];
  const answer = async (user: Member, input: string | object) => told(await api(user, input));
  /** Giữ giao dịch đầu mở cho tới khi việc thứ hai bị chặn hoặc đã xong, rồi mới cho đi tiếp. Cần PostgreSQL thật. */
  async function overlap(first: [Member, object], second: [Member, object]) {
    let ready = () => {},
      go = () => {};
    const started = new Promise<void>((r) => (ready = r)),
      gate = new Promise<void>((r) => (go = r));
    const a = as(first[0], async (c, m) => {
      try {
        return await webApi(new Request("http://localhost/api/web", { method: "POST", body: JSON.stringify(first[1]) }), c, m);
      } finally {
        ready();
        await gate;
      }
    }).catch(failure);
    await started;
    let over = false;
    const b = api(...second).finally(() => (over = true));
    for (let i = 0; i < 200 && !over; i++) {
      const { n } = await one("select count(*)::int n from pg_stat_activity where datname=current_database() and wait_event_type='Lock'");
      if (n) break;
      await new Promise((r) => setTimeout(r, 10));
    }
    const waited = !over;
    go();
    return { waited, answers: [await told(await a), await told(await b)] };
  }
  const person = async (user: Member, kind: string, id: string) =>
    personView.parse(await (await api(user, `view=person&kind=${kind}&id=${id}`)).json());
  const find = async (user: Member, text: string) =>
    foundView.parse(await (await api(user, { op: "privacy.find", text })).json()).rows;
  const due = async () => dueView.parse(await (await api(director, "view=due")).json());

  const store = postgresStore(intake);
  let hash = 0;
  const send = (type: string, data: object) =>
    store.accept({
      tenant,
      source: "gertio",
      contentHash: String(++hash).padStart(64, "0"),
      receivedAt: new Date().toISOString(),
      event: { schema: "1", event_id: uuid(), type, occurred_at: new Date().toISOString(), data } as never,
    });
  const agree = {
    purpose: "contact",
    granted: true,
    at: new Date(Date.now() - 60_000).toISOString(),
    policy_version: "2026-01",
    notice_id: "n1",
  };
  const lead = (id: string, more: object = {}) =>
    send("lead.submitted", {
      submission_id: id,
      form: "contact",
      name: "Người " + id + " Giả Định",
      phone: "0900 990 " + String(++hash).padStart(3, "0"),
      email: id.toLowerCase() + "@example.test",
      province: "Đà Nẵng",
      message: "Lời nhắn riêng của " + id,
      consent: agree,
      ...more,
    });
  const leadId = async (submission: string) =>
    (await one("select id from crm.web_leads where tenant=$1 and submission_id=$2", [tenant, submission])).id as string;
  // Lùi thời điểm của dữ liệu giả để kiểm tra hạn lưu giữ.
  async function age(submission: string, interval: string) {
    await admin.query("alter table crm.web_leads disable trigger user");
    await admin.query("alter table crm.web_consents disable trigger user");
    await admin.query("update crm.web_leads set received_at=received_at-$3::interval where tenant=$1 and submission_id=$2", [
      tenant,
      submission,
      interval,
    ]);
    await admin.query("update crm.web_consents set at=at-$3::interval where tenant=$1 and ref=$2", [tenant, submission, interval]);
    await admin.query("alter table crm.web_leads enable trigger user");
    await admin.query("alter table crm.web_consents enable trigger user");
  }
  /** Tìm một chuỗi trong mọi bảng của tenant, kể cả cột jsonb. Trả về tên các bảng còn giữ nó. */
  async function leftovers(...words: string[]) {
    const tables = (
      await admin.query("select relname from pg_class c join pg_attribute a on a.attrelid=c.oid and a.attname='tenant' where relnamespace='crm'::regnamespace and relkind='r' order by 1")
    ).rows;
    const found: string[] = [];
    for (const { relname } of tables)
      for (const word of words)
        if ((await one(`select exists(select from crm.${relname} x where x.tenant=$2 and position($1 in x::text)>0) hit`, [word, tenant])).hit)
          found.push(relname + ": " + word);
    return found;
  }
  return {
    tenant,
    g,
    admin,
    director,
    manager,
    sale,
    sale2,
    dealer,
    stranger,
    one,
    count,
    grant,
    as,
    preview,
    commit,
    api,
    answer,
    overlap,
    person,
    find,
    due,
    send,
    agree,
    lead,
    leadId,
    age,
    leftovers,
  };
}

type User = Awaited<ReturnType<typeof setup>>["sale"];

export async function importSuite(t: TestContext, env: WebEnv) {
  const { tenant, g, admin, director, manager, sale, sale2, dealer, one, count, grant, as, preview, commit } =
    await setup(env);
  const lines = customerLines(),
    file = customerFile(lines);

  await t.test("nhập khách: mặc định từ chối, chỉ Giám đốc được cấp quyền mới chạy được", async () => {
    await assert.rejects(preview(director, file), { code: "42501" });
    for (const u of [manager, sale, dealer]) await grant(u, "customer:import", "customer:create");
    for (const u of [manager, sale, dealer]) await assert.rejects(preview(u, file), { code: "42501" });
    await grant(director, "customer:import");
    await assert.rejects(preview(director, file), { code: "42501" });
    await grant(director, "customer:create", "customer:read", "deal:read", "deal:create");
    // Vai trò runtime không ghi thẳng được mã khách cũ hoặc sổ nhập.
    for (const sql of [
      "insert into crm.customer_profiles(tenant,id,name,legacy_code) values(gen_random_uuid(),gen_random_uuid(),'x','1')",
      "insert into crm.customer_imports default values",
      "select * from crm.customer_imports",
      "insert into crm.erasures default values",
      "select crm.erase_subject(gen_random_uuid(),'lead',gen_random_uuid())",
      "select crm.import_tenant()",
    ])
      await assert.rejects(as(director, (c) => c.query(sql)), { code: "42501" }, sql);
  });

  await t.test("C2 chạy thử không ghi; sai mã, đổi file hoặc sai số dòng thì dừng", async () => {
    const plan = await preview(director, file, 3183);
    assert.deepEqual([plan.read, plan.create.length, plan.match.length, plan.reject.length], [3183, 3183, 0, 0]);
    assert.equal(plan.create.filter((r) => r.holder?.actor === sale.sub).length, 1591);
    assert.equal(plan.create.filter((r) => r.consent).length, 32);
    assert.equal((await preview(director, file, 3183)).confirm, plan.confirm);
    await assert.rejects(commit(director, file, "0".repeat(12), 3183), /import_confirm/);
    const changed = customerFile([...lines.slice(0, -1), lines.at(-1)!.replace("Hà Nội", "Huế")]);
    await assert.rejects(commit(director, changed, plan.confirm, 3183), /import_confirm/);
    await assert.rejects(commit(director, file, plan.confirm, 3182), /row_count/);
    for (const table of ["records", "customer_profiles", "customer_imports", "customer_consents", "audit_log"])
      assert.equal(await count(table), 0, table);
  });

  await t.test("C2 lỗi giữa chừng không ghi dòng nào và không lộ dữ liệu khách", async () => {
    const { confirm } = await preview(director, file);
    await admin.query("alter table crm.customer_profiles add constraint test_fail check(legacy_code<>'KH 02004')");
    const error = await commit(director, file, confirm).then(
      () => assert.fail("phải lỗi"),
      (e: unknown) => e,
    );
    await admin.query("alter table crm.customer_profiles drop constraint test_fail");
    assert.match(explainFailure(error), /chưa ghi dòng nào/);
    assert.ok(!explainFailure(error).includes("Khách giả định"));
    for (const table of ["records", "customer_profiles", "customer_imports", "customer_consents", "audit_log"])
      assert.equal(await count(table), 0, table);
  });

  await t.test("C2 ghi đủ 3.183 dòng, giữ nguyên mã; chạy lại hoặc chạy hai lần cùng lúc không tạo thêm", async () => {
    const { confirm } = await preview(director, file, 3183);
    const runs = await Promise.allSettled([1, 2].map(() => commit(director, file, confirm, 3183)));
    assert.deepEqual(runs.map((r) => r.status).sort(), ["fulfilled", "rejected"]);
    assert.match(String((runs.find((r) => r.status === "rejected") as PromiseRejectedResult).reason), /import_confirm/);
    const saved = (
      await admin.query(
        `select p.legacy_code code,p.name,p.phone_raw,p.phone,p.email,p.province,p.origin,r.title,r.assignee,r.team from crm.customer_profiles p
         join crm.records r using(tenant,id) where p.tenant=$1 and r.resource='customer' order by p.email`,
        [tenant],
      )
    ).rows;
    assert.deepEqual(saved.map((r) => r.code), lines.map((l) => l.split(",")[0]));
    assert.deepEqual([saved[0].code, saved[3].code, saved[5].code, saved[6].code], ["00001", "KH 00004", "kh00006", "KH00007"]);
    assert.deepEqual(saved[1], {
      code: "00002",
      name: "Khách giả định 00002",
      phone_raw: "0900 000 002",
      phone: "0900000002",
      email: "k00002@example.test",
      province: "Hà Nội",
      origin: "Excel",
      title: "Khách giả định 00002",
      assignee: sale.sub,
      team: g,
    });
    assert.equal(saved[0].assignee, null);
    assert.equal(await count("records"), 3183);
    assert.equal(await count("customer_consents"), 32);
    assert.equal(await count("customer_imports", "read=3183 and created=3183 and matched=0 and rejected=0"), 1);

    const again = await preview(director, file, 3183);
    assert.deepEqual([again.create.length, again.match.length], [0, 3183]);
    assert.equal((await commit(director, file, again.confirm, 3183)).batch, null);
    assert.equal(await count("records"), 3183);
    assert.equal(await count("customer_imports"), 1);
  });

  await t.test("C2 báo cáo nêu mã trùng, thiếu tên, trùng số trong CRM, đồng ý thiếu căn cứ; không tự gộp", async () => {
    const mixed = customerFile([
      "00001,Tên khác,,,,,,,,",
      "MOI-1,Khách mới giả định,+84 900 000 002,,,,Người lạ,contact,2026-03-01,",
      "MOI-2,Khách mới giả định,,,,,Nhân viên giả định B,marketing,01/03/2026,Phiếu giấy",
      "MOI-3,,,,,,,,,",
      "MOI-4,A,,,,,,,,",
      "MOI-4,B,,,,,,,,",
      "MOI-5," + "x".repeat(161) + ",,,,,,,,",
      // Hai nhân viên cùng tên hiển thị: không đoán giao cho ai.
      "MOI-6,Khách mới giả định,,,,,Nhân viên trùng tên,,,",
    ]);
    for (const team of [g, uuid()]) {
      const actor = uuid();
      await admin.query("insert into crm.members values($1,$2,'sale',$3,null,true)", [tenant, actor, team]);
      await admin.query("insert into crm.role_contexts values($1,$2,'sale',$3,null,true)", [tenant, actor, team]);
      await admin.query("insert into crm.web_staff values($1,$2,'Nhân viên trùng tên')", [tenant, actor]);
    }
    const plan = await preview(director, mixed);
    assert.equal(plan.read, plan.create.length + plan.match.length + plan.reject.length);
    assert.deepEqual(plan.match, ["00001"]);
    assert.deepEqual(plan.reject.map((r) => [r.row, r.reason]), [
      [5, "no_name"],
      [6, "duplicate_code"],
      [7, "duplicate_code"],
      [8, "too_long"],
    ]);
    assert.deepEqual([plan.phoneInCrmRows, plan.unknownHolderRows, plan.consentIncompleteRows], [[3], [3, 9], [3, 4]]);
    await commit(director, mixed, plan.confirm);
    assert.equal(await count("customer_profiles", "phone='0900000002'"), 2);
    // Khách đã có không bị file ghi đè.
    assert.equal(await count("customer_profiles", "legacy_code='00001' and name='Khách giả định 00001'"), 1);
    assert.equal(await count("customer_consents"), 32);
    const { id } = await one("select id from crm.records where tenant=$1 and assignee=$2", [tenant, sale2.sub]);
    await grant(sale2, "customer:read");
    assert.equal(
      (await as(sale2, (c) => c.query("select legacy_code from crm.customer_profiles where id=$1", [id]))).rows[0].legacy_code,
      "MOI-2",
    );
  });
}

export async function privacySuite(t: TestContext, env: WebEnv) {
  const {
    tenant,
    g,
    admin,
    director,
    manager,
    sale,
    sale2,
    dealer,
    stranger,
    one,
    count,
    grant,
    as,
    preview,
    commit,
    api,
    answer,
    person,
    find,
    due,
    send,
    agree,
    lead,
    leadId,
    age,
    leftovers,
  } = await setup(env);
  const people = ["web.privacy:read", "web.privacy:update"];
  const file = customerFile(customerLines().slice(0, 40));
  await grant(director, "customer:import", "customer:create", "customer:read", "deal:read", "deal:create");
  await commit(director, file, (await preview(director, file, 40)).confirm, 40);

  await t.test("tìm và xem dữ liệu một người theo đúng phạm vi", async () => {
    await admin.query("insert into crm.web_channels values($1,'gertio',true)", [tenant]);
    await admin.query("insert into crm.web_routes values($1,'Đà Nẵng',$2,$3)", [tenant, sale.sub, g]);
    for (const id of ["LD-1", "LD-2", "CU-1", "CU-2", "CU-3"]) await lead(id);
    await lead("BV-1", { form: "drawing_consult", file_ref: { ref: "tep-gia-dinh-77", type: "pdf", expires_at: agree.at } });
    await lead("DL-1", { form: "footer", party: "dealer" });

    assert.deepEqual(await answer(sale, { op: "privacy.find", text: "LD-1" }), [403, "denied"]);
    await grant(sale, ...people, "web.lead:read", "web.lead:update", "customer:read", "customer:create", "customer:update", "deal:read", "deal:create");
    await grant(sale2, ...people, "web.lead:read", "web.lead:update");
    await grant(manager, ...people, "web.privacy:approve", "web.lead:read", "web.request:read", "customer:read");
    await grant(
      director,
      ...people,
      "web.privacy:approve",
      "web.lead:read",
      "web.lead:update",
      "web.request:read",
      "web.dossier:read",
      "web.event:read",
      "web.event:replay",
      "customer:update",
    );
    await grant(dealer, ...people, "web.privacy:approve");
    await grant(stranger, ...people, "web.privacy:approve", "web.lead:read", "customer:read");
    // Quyền duyệt cấp nhầm cho Sale cũng không có tác dụng.
    await grant(sale, "web.privacy:approve");

    // Từ khóa tìm kiếm là dữ liệu cá nhân nên không được nằm trên URL.
    assert.equal((await api(sale, "view=find&text=LD-1")).status, 400);
    const id = await leadId("LD-1");
    for (const text of ["ld-1@example.test", "Người LD-1", "LD-1"])
      assert.deepEqual((await find(sale, text)).map((r) => r.id), [id], text);
    // Ký tự đại diện của SQL không mở rộng kết quả.
    assert.deepEqual(await find(sale, "%%%"), []);
    assert.deepEqual(await find(sale, "___"), []);
    const phone = (await one("select phone from crm.web_leads where id=$1", [id])).phone as string;
    assert.deepEqual((await find(sale, "+84 " + phone.slice(1))).map((r) => r.id), [id]);
    assert.deepEqual((await find(sale, "KH 00004")).map((r) => r.code), ["KH 00004"]);
    assert.deepEqual(await find(sale2, "LD-1"), []);
    // Khách của người khác không hiện, kể cả khi có quyền đọc khách.
    await grant(sale2, "customer:read");
    assert.deepEqual(await find(sale2, "KH 00004"), []);
    assert.deepEqual(await find(stranger, "LD-1"), []);
    assert.deepEqual((await find(director, "DL-1")).map((r) => r.kind), ["lead", "request"]);
    assert.equal((await api(sale2, "view=person&kind=lead&id=" + id)).status, 404);
    for (const u of [dealer]) assert.equal((await api(u, "view=person&kind=lead&id=" + id)).status, 403);

    const seen = await person(sale, "lead", id);
    assert.equal(seen.forms[0].message, "Lời nhắn riêng của LD-1");
    assert.deepEqual(seen.consents.map((c) => [c.purpose, c.granted, c.by_staff]), [["contact", true, false]]);
    assert.deepEqual([seen.editable, seen.erasable], [true, true]);
  });

  await t.test("sửa thông tin: đúng phiên bản, đúng quyền, không ghi thẳng vào bảng", async () => {
    const id = await leadId("LD-1");
    const fix = { op: "privacy.correct", kind: "lead", id, version: 1, name: "Tên Đã Sửa", phone: "0900 990 888", email: "", province: "Huế" };
    assert.equal((await api(manager, fix)).status, 403);
    assert.deepEqual(await answer(sale, { ...fix, phone: "" }), [400, "phone"]);
    assert.deepEqual(await answer(sale, { ...fix, phone: "abc" }), [400, "invalid_command"]);
    assert.equal((await api(sale, fix)).status, 200);
    assert.deepEqual(await answer(sale, fix), [409, "conflict"]);
    assert.deepEqual(
      await one("select name,phone_raw,phone,email,province,version from crm.web_leads where id=$1", [id]),
      { name: "Tên Đã Sửa", phone_raw: "0900 990 888", phone: "0900990888", email: null, province: "Huế", version: 2 },
    );
    const customer = (await find(sale, "00002"))[0].id;
    const change = { op: "privacy.correct", kind: "customer", id: customer, version: 1, name: "Khách Đã Sửa", phone: "", email: "moi@example.test", province: "" };
    assert.equal((await api(sale, change)).status, 200);
    const row = await one(
      "select p.name,p.phone,p.legacy_code,r.title,r.version from crm.customer_profiles p join crm.records r using(tenant,id) where p.id=$1",
      [customer],
    );
    assert.deepEqual(row, { name: "Khách Đã Sửa", phone: null, legacy_code: "00002", title: "Khách Đã Sửa", version: 2 });
    for (const sql of [
      "update crm.web_leads set name='x',version=version+1",
      "update crm.web_leads set phone='x',version=version+1",
      "update crm.customer_profiles set name='x',version=version+1",
      "update crm.customer_consents set granted=true",
      "delete from crm.customer_consents",
      "delete from crm.customer_profiles",
      "update crm.erasures set status='done'",
    ])
      await assert.rejects(as(director, (c) => c.query(sql)), { code: "42501" }, sql);
  });

  const convert = async (submission: string) => {
    const id = await leadId(submission);
    const r = await api(sale, { op: "lead.convert", id, version: 1, create: true });
    assert.equal(r.status, 200);
    return { lead: id, ...((await r.json()) as { customer: string; deal: string }) };
  };

  await t.test("C1 khách rút đồng ý sau khi đã thành khách hàng: có hiệu lực ngay, còn lịch sử", async () => {
    const made = await convert("CU-1");
    const contact = async () =>
      page(leadRow)
        .parse(await (await api(sale, "view=leads&limit=100")).json())
        .rows.find((l) => l.id === made.lead)!.contact;
    assert.equal(await contact(), true);
    const say = { op: "privacy.consent", id: made.customer, purpose: "contact", granted: false, reason: "Khách gọi điện" };
    assert.deepEqual(await answer(sale2, say), [404, "not_found"]);
    assert.equal((await api(sale, say)).status, 200);
    assert.equal(await contact(), false);
    const { consents } = await person(sale, "customer", made.customer);
    assert.deepEqual(consents.map((c) => [c.granted, c.by_staff]), [[false, true], [true, false]]);
  });

  await t.test("yêu cầu xóa: có hạn, cần người có quyền, còn đơn thì từ chối được", async () => {
    const id = await leadId("LD-2");
    const ask = { op: "privacy.request", kind: "lead", id, reason: "Khách Người LD-2 yêu cầu" };
    assert.deepEqual(await answer(sale2, ask), [404, "not_found"]);
    assert.equal((await api(sale, ask)).status, 200);
    assert.deepEqual(await answer(sale, ask), [409, "asked"]);
    const row = await one("select id,version,round(extract(epoch from due_at-requested_at)/86400)::int days from crm.erasures where subject=$1", [id]);
    assert.equal(row.days, 20);
    const yes = { op: "privacy.decide", id: row.id, version: row.version, approve: true, checked: true };
    assert.equal((await api(sale, yes)).status, 403);
    assert.equal((await api(stranger, yes)).status, 404);
    // Sale được cấp nhầm quyền duyệt cũng không gọi thẳng hàm được.
    await assert.rejects(as(sale, (c) => c.query("select crm.privacy_decide($1,1,true,true,null)", [row.id])), { code: "42501" });
    assert.deepEqual(await answer(manager, { ...yes, approve: false }), [400, "reason"]);
    assert.equal((await api(manager, { ...yes, approve: false, answer: "Còn đang trao đổi" })).status, 200);
    assert.deepEqual(await answer(manager, yes), [409, "conflict"]);
    assert.equal((await person(sale, "lead", id)).name, "Người LD-2 Giả Định");

    await admin.query("insert into crm.web_retention(tenant,erase_days) values($1,5)", [tenant]);
    assert.equal((await api(sale, ask)).status, 200);
    const next = await one(
      "select id,round(extract(epoch from due_at-requested_at)/86400)::int days from crm.erasures where subject=$1 and status='open'",
      [id],
    );
    assert.equal(next.days, 5);
    await admin.query("delete from crm.web_retention where tenant=$1", [tenant]);
    assert.equal((await api(manager, { ...yes, id: next.id })).status, 200);
    assert.deepEqual(await leftovers("LD-2 Giả Định", "ld-2@example", "riêng của LD-2", "Người LD-2"), []);
  });

  await t.test("xóa khách hàng: ẩn danh mọi nơi, giữ chứng từ và mã khách", async () => {
    const made = await convert("CU-2");
    assert.deepEqual(await answer(sale, { op: "privacy.request", kind: "lead", id: made.lead, reason: "x" }), [409, "converted"]);
    // Tên khách xuất hiện ở hồ sơ khách, tiêu đề, phiếu web và cơ hội.
    assert.equal((await leftovers("Người CU-2 Giả Định")).length, 3);
    const before = await count("records");
    assert.equal((await api(sale, { op: "privacy.request", kind: "customer", id: made.customer, reason: "Khách yêu cầu" })).status, 200);
    const asked = await one("select id,version from crm.erasures where subject=$1", [made.customer]);
    const yes = { op: "privacy.decide", id: asked.id, version: asked.version, approve: true };
    assert.deepEqual(await answer(manager, yes), [409, "documents"]);
    await assert.rejects(as(manager, (c) => c.query("select crm.privacy_decide($1,$2,true,false,null)", [asked.id, asked.version])), {
      code: "22023",
    });
    assert.equal((await api(manager, { ...yes, checked: true })).status, 200);
    assert.deepEqual(await leftovers("CU-2 Giả Định", "cu-2@example", "riêng của CU-2"), []);
    assert.equal(await count("records"), before);
    assert.equal(await count("web_leads", `id='${made.lead}' and status='converted' and deal='${made.deal}' and customer='${made.customer}'`), 1);
    const gone = await person(sale, "customer", made.customer);
    assert.deepEqual([gone.name, gone.phone_raw, gone.email, gone.editable, gone.erasable], ["Đã ẩn danh", null, null, false, false]);
    assert.ok(gone.erased_at && gone.consents.length);
    assert.deepEqual(await answer(sale, { op: "privacy.request", kind: "customer", id: made.customer, reason: "lần nữa" }), [409, "conflict"]);

    const old = (await find(sale, "00004"))[0]?.id ?? (await find(sale, "KH 00004"))[0].id;
    await api(sale, { op: "privacy.request", kind: "customer", id: old, reason: "Khách yêu cầu" });
    const { id, version } = await one("select id,version from crm.erasures where subject=$1", [old]);
    assert.equal((await api(manager, { op: "privacy.decide", id, version, approve: true, checked: true })).status, 200);
    assert.deepEqual(await leftovers("Khách giả định 00004", "k00004@", "0900000004", "0900 000 004"), []);
    assert.equal(await count("customer_profiles", "legacy_code='KH 00004' and name='Đã ẩn danh'"), 1);
    // Nhập lại file cũ không đưa dữ liệu đã xóa trở lại.
    const again = await preview(director, file, 40);
    assert.equal(again.create.length, 0);
    assert.deepEqual(await leftovers("Khách giả định 00004"), []);
  });

  await t.test("đến hạn lưu giữ: đúng quy tắc, không có khách hàng, không tự xóa, duyệt cả nhóm hoặc không mục nào", async () => {
    const customer = await convert("CU-3");
    for (const id of ["GIU-1", "HET-1", "MOI-L"]) await lead(id);
    await age("CU-3", "3 years");
    await age("HET-1", "12 months 1 day");
    await age("GIU-1", "11 months");
    await age("BV-1", "31 days");
    await age("DL-1", "13 months");
    // Khách được liên hệ lại tháng trước thì tính từ lần đó.
    await age("LD-1", "2 years");
    await admin.query("alter table crm.web_leads disable trigger user");
    await admin.query("update crm.web_leads set contacted_at=now()-interval '1 month' where submission_id='LD-1' and tenant=$1", [tenant]);
    await admin.query("alter table crm.web_leads enable trigger user");

    for (const u of [sale, dealer]) assert.equal((await api(u, "view=due")).status, 403);
    const list = await due();
    assert.deepEqual([list.lead_months, list.drawing_days, list.erase_days], [12, 30, 20]);
    const ids = { het: await leadId("HET-1"), dealer: await leadId("DL-1"), drawing: await leadId("BV-1") };
    const wanted = [["lead", ids.dealer], ["lead", ids.het], ["drawing", ids.drawing]];
    assert.deepEqual(list.rows.map((r) => [r.kind, r.subject]).sort(), wanted.sort());
    assert.ok(!list.rows.some((r) => r.subject === customer.lead || r.subject === customer.customer));
    // Khớp với hàm nghiệp vụ dùng chung với bản mô phỏng.
    const rows = (
      await admin.query(
        `select l.id,greatest(l.received_at,l.replied_at,l.contacted_at,(select max(c.at) from crm.web_consents c where c.tenant=l.tenant and c.ref=l.submission_id)) last,
         l.status='converted' done from crm.web_leads l where l.tenant=$1 and l.erased_at is null`,
        [tenant],
      )
    ).rows;
    assert.deepEqual(
      dueForDeletion(
        rows.map((r) => ({ id: r.id, lastContact: new Date(r.last).toISOString(), hasOrders: r.done, hasDebt: false })),
        new Date(),
      ).sort(),
      [ids.dealer, ids.het].sort(),
    );

    const item = (kind: string, id: string) => ({ kind, id });
    const wrong = { op: "privacy.expire", items: [item("lead", ids.het), item("lead", await leadId("MOI-L"))] };
    assert.equal((await api(sale, wrong)).status, 403);
    assert.equal((await api(director, wrong)).status, 409);
    assert.equal((await due()).total, 3);
    assert.equal(await count("web_leads", `id='${ids.het}' and erased_at is null`), 1);

    const ok = await api(director, { op: "privacy.expire", items: list.rows.map((r) => item(r.kind, r.subject)) });
    assert.deepEqual([ok.status, await ok.json()], [200, { done: 3 }]);
    assert.equal((await due()).total, 0);
    assert.deepEqual(await leftovers("HET-1 Giả Định", "het-1@", "DL-1 Giả Định", "dl-1@", "tep-gia-dinh-77"), []);
    // Bản vẽ hết hạn thì chỉ bỏ mã tham chiếu, khách tiềm năng vẫn còn.
    assert.equal(await count("web_leads", `id='${ids.drawing}' and erased_at is null and name like 'Người BV-1%'`), 1);
    assert.equal(await count("dealer_requests", "request_id='DL-1' and erased_at is not null and status='rejected'"), 1);
    assert.equal(await count("erasures", "origin='retention' and status='done'"), 3);
  });

  await t.test("phiếu đã xóa: web gửi lại không khôi phục, không thao tác tiếp được", async () => {
    const id = await leadId("HET-1");
    assert.equal(await lead("HET-1"), "stored");
    assert.deepEqual(await leftovers("HET-1 Giả Định"), []);
    const { version } = await one("select version from crm.web_leads where id=$1", [id]);
    for (const c of [
      { op: "lead.status", id, version, status: "contacting" },
      { op: "lead.convert", id, version, create: true },
      { op: "privacy.correct", kind: "lead", id, version, name: "Tên cũ", phone: "0900990999", email: "", province: "" },
    ])
      assert.deepEqual(await answer(sale, c), [409, "conflict"], c.op);
  });

  const ask = async (user: User, kind: string, id: string) => {
    const r = await api(user, { op: "privacy.request", kind, id, reason: "Khách yêu cầu" });
    return r.status === 200 ? ((await r.json()) as { id: string }).id : r.status;
  };
  const approve = (user: User, id: string) =>
    answer(user, { op: "privacy.decide", id, version: 1, approve: true, checked: true });

  await t.test("đang chờ xóa thì không chuyển phiếu thành khách mới, không gắn vào khách đã xóa", async () => {
    await grant(manager, "web.request:approve", "web.dealer:read", "customer:create");
    for (const id of ["CHO-1", "GAN-1"]) await lead(id);
    const first = await leadId("CHO-1"),
      asked = await ask(sale, "lead", first);
    assert.deepEqual(await answer(sale, { op: "lead.convert", id: first, version: 1, create: true }), [409, "erasing"]);
    // Bỏ qua API thì cơ sở dữ liệu vẫn chặn.
    const become = "update crm.web_leads set status='converted',customer=$2,deal=$2,version=version+1 where id=$1";
    const other = (await one("select customer from crm.web_leads where tenant=$1 and submission_id='CU-1'", [tenant])).customer;
    await assert.rejects(as(sale, (c) => c.query(become, [first, other])), { code: "40001", message: "erasing" });
    assert.deepEqual(await approve(manager, String(asked)), [200, null]);
    assert.deepEqual(await leftovers("CHO-1 Giả Định", "cho-1@"), []);

    // Khách đã ẩn danh không nhận thêm phiếu, đại lý hay cơ hội có tên người.
    const gone = (await one("select customer from crm.web_leads where tenant=$1 and submission_id='CU-2'", [tenant])).customer;
    const second = await leadId("GAN-1");
    assert.deepEqual(await answer(sale, { op: "lead.convert", id: second, version: 1, customer: gone }), [409, "erased"]);
    await assert.rejects(as(sale, (c) => c.query(become, [second, gone])), { code: "40001", message: "erased" });
    await assert.rejects(as(manager, (c) => c.query("insert into crm.dealers(tenant,customer) values($1,$2)", [tenant, gone])), {
      code: "40001",
      message: "erased",
    });

    // Phiếu của đại lý: yêu cầu mở tài khoản và phiếu gốc là cùng một người.
    for (const id of ["DLY-1", "DLY-2", "DLY-3"]) await lead(id, { form: "footer", party: "dealer" });
    const request = async (code: string) =>
      (await one("select id from crm.dealer_requests where tenant=$1 and request_id=$2", [tenant, code])).id as string;
    const accept = (id: string, more: object = { assignee: sale.sub }) =>
      answer(manager, { op: "request.accept", id, version: 1, ...more });
    const dealerForm = await request("DLY-1");
    const waiting = await ask(sale, "lead", await leadId("DLY-1"));
    assert.deepEqual(await accept(dealerForm), [409, "erasing"]);
    const open = "update crm.dealer_requests set status='accepted',dealer=(select id from crm.dealers limit 1),version=version+1 where id=$1";
    await assert.rejects(as(manager, (c) => c.query(open, [dealerForm])), { code: "40001", message: "erasing" });
    assert.deepEqual(await accept(await request("DLY-2"), { customer: gone }), [409, "erased"]);
    assert.deepEqual(await approve(manager, String(waiting)), [200, null]);
    assert.deepEqual(await leftovers("DLY-1 Giả Định", "dly-1@"), []);
    // Đã thành khách hàng thì yêu cầu xóa phải đi theo khách, không chỉ xóa phiếu.
    assert.deepEqual(await accept(await request("DLY-3")), [200, null]);
    const third = await leadId("DLY-3");
    assert.deepEqual(await answer(sale, { op: "privacy.request", kind: "lead", id: third, reason: "x" }), [409, "converted"]);
    await assert.rejects(as(sale, (c) => c.query("select crm.privacy_request('lead',$1,'x')", [third])), { code: "40001" });
    const { customer } = await person(sale, "lead", third);
    assert.deepEqual(await approve(manager, String(await ask(sale, "customer", customer!))), [200, null]);
    assert.deepEqual(await leftovers("DLY-3 Giả Định", "dly-3@"), []);
  });

  await t.test("nhiều người thao tác cùng lúc trên một người: không sót dữ liệu, không ghi trùng", async () => {
    const rounds = Array.from({ length: 8 }, (_, i) => i);
    for (const i of rounds) await lead("DUA-" + i);
    // Sale chuyển phiếu thành khách đúng lúc có yêu cầu xóa phiếu đó: chỉ một bên được.
    for (const i of rounds) {
      const id = await leadId("DUA-" + i);
      const [made, asked] = await Promise.all([
        api(sale, { op: "lead.convert", id, version: 1, create: true }),
        ask(sale, "lead", id),
      ]);
      assert.deepEqual([made.status, typeof asked].sort(), made.status === 200 ? [200, "number"] : [409, "string"], "DUA-" + i);
      if (typeof asked === "string") assert.deepEqual(await approve(manager, asked), [200, null]);
      else {
        // Phiếu khác gắn vào khách đúng lúc khách đó được duyệt xóa.
        const { customer } = (await made.json()) as { customer: string };
        const wait = String(await ask(sale, "customer", customer));
        await lead("KEM-" + i);
        const extra = await leadId("KEM-" + i);
        const [link, done] = await Promise.all([
          answer(sale, { op: "lead.convert", id: extra, version: 1, customer }),
          approve(manager, wait),
        ]);
        assert.deepEqual(done, [200, null]);
        if (link[0] === 200) assert.deepEqual(await leftovers(`KEM-${i} Giả Định`, `kem-${i}@`), []);
        else assert.deepEqual(link, [409, "erased"]);
      }
      assert.deepEqual(await leftovers(`DUA-${i} Giả Định`, `dua-${i}@`), []);
    }
    // Hai người cùng duyệt một danh sách đến hạn: một người được, sổ chỉ ghi một lần.
    for (const id of ["HAI-1", "HAI-2"]) {
      await lead(id);
      await age(id, "13 months");
    }
    const items = (await due()).rows.map((r) => ({ kind: r.kind, id: r.subject }));
    assert.equal(items.length, 2);
    const both = await Promise.all([director, director].map((u) => api(u, { op: "privacy.expire", items })));
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
    for (const { id } of items) assert.equal(await count("erasures", `subject='${id}'`), 1);
  });

  await t.test("nội dung của sự kiện lỗi cũng theo hạn lưu giữ", async () => {
    await admin.query("alter table crm.web_leads add constraint test_fail check(submission_id<>'LOI-1') not valid");
    await lead("LOI-1");
    await admin.query("alter table crm.web_leads drop constraint test_fail");
    assert.deepEqual(await leftovers("LOI-1 Giả Định"), ["web_failures: LOI-1 Giả Định"]);
    assert.equal((await due()).total, 0);
    await admin.query("alter table crm.web_events disable trigger user");
    await admin.query("update crm.web_events set received_at=received_at-interval '13 months' where tenant=$1 and ref='LOI-1'", [tenant]);
    await admin.query("alter table crm.web_events enable trigger user");
    const { rows } = await due();
    assert.deepEqual(rows.map((r) => [r.kind, r.label]), [["failure", "LOI-1"]]);
    assert.equal((await api(director, { op: "privacy.expire", items: [{ kind: "failure", id: rows[0].subject }] })).status, 200);
    assert.deepEqual(await leftovers("LOI-1 Giả Định", "loi-1@"), []);
    assert.equal((await api(director, { op: "event.retry", id: rows[0].subject })).status, 404);
  });

  await t.test("đối chiếu với file từ Drive: chỉ đọc, chỉ Giám đốc", async () => {
    const dossier = (code: string, stage: string, value: number) =>
      send("dossier.upserted", {
        dossier_code: code,
        dealer_ref: "DL-9",
        stage,
        est_value_vnd: value,
        updated_at: new Date().toISOString(),
        revision: 1,
        dossier_url: "https://gertio.com/ho-so?ma=" + code,
      });
    await dossier("A", "quoting", 100);
    await dossier("B", "intake", 200);
    await dossier("C", "contract", 300);
    const drive = Buffer.from(
      "ma_ho_so,phien_ban,trang_thai,gia_tri,thoi_diem\nA,1,quoting,100,x\nC,1,production,301,x\nD,1,intake,1,x",
    );
    const run = (u: User, bytes = drive) => as(u, (c, m) => reconcileStored(c, m, "gertio", bytes));
    // Thiếu quyền xem đại lý thì hồ sơ đã gắn bị ẩn, nên phải dừng thay vì báo thiếu.
    await assert.rejects(run(director), /Denied/);
    await grant(director, "web.dealer:read");
    const before = await count("audit_log");
    assert.deepEqual(await run(director), { missingInCrm: ["D"], missingInDrive: ["B"], stageDiff: ["C"], valueDiff: ["C"] });
    assert.equal(await count("audit_log"), before);
    await grant(manager, "web.dossier:read");
    for (const u of [manager, sale, stranger]) await assert.rejects(run(u), /Denied/);
  });

  await t.test("nhật ký kiểm toán liền mạch, không có dữ liệu cá nhân", async () => {
    const rows = (await admin.query("select * from crm.audit_log where tenant=$1 order by seq", [tenant])).rows.map((r) => ({
      ...r,
      prev_hash: Buffer.from(r.prev_hash),
      row_hash: Buffer.from(r.row_hash),
    }));
    assert.ok(verifyChain(rows, { tenant, seq: rows.length, hash: rows.at(-1)!.row_hash.toString("hex") }));
    for (const event of ["customer_imports.INSERT", "customer_consents.INSERT", "erasures.INSERT", "erasures.UPDATE", "customer_profiles.UPDATE"])
      assert.ok(rows.some((r) => r.event === event), event);
    for (const table of ["customer_imports", "customer_consents", "erasures"])
      assert.equal(
        (await one("select relrowsecurity and relforcerowsecurity ok from pg_class where oid=('crm.'||$1)::regclass", [table])).ok,
        true,
        table,
      );
  });
}

/** Hai việc chồng lên nhau trên cùng một người, thử cả hai thứ tự. Chỉ chạy với nhiều kết nối thật. */
export async function overlapSuite(t: TestContext, env: WebEnv) {
  const { tenant, g, admin, director, manager, sale, one, count, grant, api, overlap, due, lead, leadId, age, leftovers } =
    await setup(env);
  await admin.query("insert into crm.web_channels values($1,'gertio',true)", [tenant]);
  await admin.query("insert into crm.web_routes values($1,'Đà Nẵng',$2,$3)", [tenant, sale.sub, g]);
  const both = ["web.privacy:read", "web.privacy:update", "web.lead:read", "web.lead:update"];
  const records = ["customer:read", "customer:create", "customer:update", "deal:read", "deal:create"];
  await grant(sale, ...both, ...records);
  await grant(manager, ...both, ...records, "web.privacy:approve", "web.request:read", "web.request:approve", "web.dealer:read");
  await grant(director, ...both, ...records, "web.privacy:approve", "web.request:read");

  let n = 0;
  const form = async (more: object = {}) => {
    const code = "CH-" + ++n;
    await lead(code, more);
    return { code, id: await leadId(code) };
  };
  const convert = (id: string, customer?: string) => ({ op: "lead.convert", id, version: 1, ...(customer ? { customer } : { create: true }) });
  const ask = (kind: string, id: string) => ({ op: "privacy.request", kind, id, reason: "Khách yêu cầu" });
  const made = async (user: typeof sale, input: object) => {
    const r = await api(user, input);
    assert.equal(r.status, 200);
    return (await r.json()) as { id: string; customer: string };
  };
  const waiting = async () => {
    const { customer } = await made(sale, convert((await form()).id));
    const { id } = await made(sale, ask("customer", customer));
    return { customer, yes: { op: "privacy.decide", id, version: 1, approve: true, checked: true } };
  };
  const clean = async (code: string) =>
    assert.deepEqual(await leftovers(code + " Giả Định", code.toLowerCase() + "@"), [], code);

  await t.test("chuyển phiếu thành khách và yêu cầu xóa phiếu: chỉ việc đến trước được", async () => {
    const a = await form(),
      b = await form();
    assert.deepEqual(await overlap([sale, convert(a.id)], [sale, ask("lead", a.id)]), {
      waited: true,
      answers: [[200, null], [409, "converted"]],
    });
    assert.equal(await count("erasures", `subject='${a.id}'`), 0);
    assert.deepEqual(await overlap([sale, ask("lead", b.id)], [sale, convert(b.id)]), {
      waited: true,
      answers: [[200, null], [409, "erasing"]],
    });
    assert.equal(await count("customer_profiles", `name like 'Người ${b.code} %'`), 0);
  });

  await t.test("mở đại lý và yêu cầu xóa phiếu gốc: chỉ việc đến trước được", async () => {
    const accept = async (code: string) => ({
      op: "request.accept",
      id: (await one("select id from crm.dealer_requests where tenant=$1 and request_id=$2", [tenant, code])).id,
      version: 1,
      assignee: sale.sub,
    });
    const a = await form({ form: "footer", party: "dealer" }),
      b = await form({ form: "footer", party: "dealer" });
    assert.deepEqual((await overlap([manager, await accept(a.code)], [sale, ask("lead", a.id)])).answers, [[200, null], [409, "converted"]]);
    assert.equal(await count("erasures", `subject='${a.id}'`), 0);
    const late = await overlap([sale, ask("lead", b.id)], [manager, await accept(b.code)]);
    assert.deepEqual(late.answers, [[200, null], [409, "erasing"]]);
    assert.equal(await count("customer_profiles", `name like 'Người ${b.code} %'`), 0);
  });

  await t.test("xóa khách và gắn phiếu khác vào khách đó: không phiếu nào sót", async () => {
    const x = await waiting(),
      a = await form();
    assert.deepEqual(await overlap([manager, x.yes], [sale, convert(a.id, x.customer)]), {
      waited: true,
      answers: [[200, null], [409, "erased"]],
    });
    assert.equal(await count("web_leads", `id='${a.id}' and status='new' and customer is null`), 1);
    const y = await waiting(),
      b = await form();
    assert.deepEqual(await overlap([sale, convert(b.id, y.customer)], [manager, y.yes]), {
      waited: true,
      answers: [[200, null], [200, null]],
    });
    await clean(b.code);
  });

  await t.test("sửa thông tin và xóa khách: bản sửa không sống sót sau khi xóa", async () => {
    const fix = (id: string) => ({ op: "privacy.correct", kind: "customer", id, version: 1, name: "Tên Sửa Muộn", phone: "", email: "", province: "" });
    const x = await waiting(),
      y = await waiting();
    assert.deepEqual((await overlap([sale, fix(x.customer)], [manager, x.yes])).answers, [[200, null], [200, null]]);
    assert.deepEqual((await overlap([manager, y.yes], [sale, fix(y.customer)])).answers, [[200, null], [409, "conflict"]]);
    assert.deepEqual(await leftovers("Tên Sửa Muộn"), []);
  });

  await t.test("hai người cùng duyệt mục đến hạn, hoặc Sale vừa chuyển phiếu đó thành khách", async () => {
    const a = await form(),
      b = await form();
    for (const { code } of [a, b]) await age(code, "13 months");
    assert.equal((await due()).total, 2);
    const expire = ({ id }: { id: string }) => ({ op: "privacy.expire", items: [{ kind: "lead", id }] });
    assert.deepEqual(await overlap([director, expire(a)], [manager, expire(a)]), { waited: true, answers: [[200, null], [409, null]] });
    assert.equal(await count("erasures", `subject='${a.id}'`), 1);
    assert.deepEqual(await overlap([sale, convert(b.id)], [director, expire(b)]), { waited: true, answers: [[200, null], [409, null]] });
    assert.equal(await count("web_leads", `id='${b.id}' and erased_at is null and status='converted'`), 1);
  });
}

// Lỗi tìm thấy khi rà soát phần máy chủ ở N8, sửa bằng migration 013. Dùng chung cho npm test và integration.
// Mọi tên, số điện thoại, email đều là giả định.
import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { parseBody } from "../../lib/web/contract";
import { leadRow, leadView, page, requestRow, requestView } from "../../lib/web/live";
import { customerFile, setup } from "./privacy-suite";
import type { WebEnv } from "./web-suite";

export async function repairSuite(t: TestContext, env: WebEnv) {
  const {
    tenant, g, admin, director, manager, sale, one, count, grant, as, preview, commit, api, answer, person, find, due,
    send, agree, lead, leadId, age, leftovers,
  } = await setup(env);
  await admin.query("insert into crm.web_channels values($1,'gertio',true)", [tenant]);
  await admin.query("insert into crm.web_routes values($1,'Đà Nẵng',$2,$3)", [tenant, sale.sub, g]);
  const both = ["web.privacy:read", "web.privacy:update", "web.lead:read", "web.lead:update"];
  const records = ["customer:read", "customer:create", "customer:update", "deal:read", "deal:create"];
  const lead2 = ["web.privacy:approve", "web.request:read", "web.request:approve", "web.dealer:read", "web.dealer:approve"];
  await grant(sale, ...both, ...records);
  await grant(manager, ...both, ...records, ...lead2, "web.dossier:read", "web.dossier:update", "web.event:read", "web.event:replay");
  await grant(director, ...both, ...records, ...lead2, "customer:import");

  const dealerForm = (id: string, more: object = {}) => lead(id, { form: "footer", party: "dealer", ...more });
  const ask = (id: string, more: object = {}) =>
    send("dealer.requested", {
      request_id: id,
      company_name: "Công ty " + id + " Giả Định",
      contact_name: "Người " + id + " Giả Định",
      phone: "0900 880 001",
      email: "rq-" + id.toLowerCase() + "@example.test",
      consent: agree,
      ...more,
    });
  const refuse = (data: object) => send("consent.changed", { purpose: "contact", granted: false, ...data });
  const requestOf = async (code: string) =>
    (await one("select id from crm.dealer_requests where tenant=$1 and request_id=$2 order by lead nulls first limit 1", [tenant, code]))
      .id as string;
  const accept = async (code: string) => {
    const r = await api(manager, { op: "request.accept", id: await requestOf(code), version: 1, assignee: sale.sub });
    assert.equal(r.status, 200, code);
    return (await r.json()) as { dealer: string; customer: string };
  };
  const leadNow = async (id: string) => leadView.parse(await (await api(sale, "view=lead&id=" + id)).json()).lead;
  const requestNow = async (id: string) =>
    requestView.parse(await (await api(manager, "view=request&id=" + id)).json()).request;
  const outcome = async (type: string, ref: string) =>
    (await one("select outcome from crm.web_events where tenant=$1 and type=$2 and ref=$3", [tenant, type, ref])).outcome;

  await t.test("số phiếu và số yêu cầu đại lý trùng nhau: giữ đủ cả hai, đồng ý không lẫn sang nhau", async () => {
    await dealerForm("1001");
    await ask("1001");
    await ask("1002");
    await dealerForm("1002");
    for (const ref of ["1001", "1002"]) {
      assert.equal(await outcome("lead.submitted", ref), "applied");
      assert.equal(await outcome("dealer.requested", ref), "applied");
    }
    assert.equal(await count("dealer_requests", "request_id in ('1001','1002')"), 4);
    assert.equal(await count("web_failures"), 0);
    // Gửi lại cùng yêu cầu bằng sự kiện mới thì vẫn chỉ một bản.
    await ask("1001");
    assert.equal(await count("dealer_requests", "request_id='1001'"), 2);
    // Người gửi phiếu 1001 rút đồng ý, người gửi yêu cầu 1001 thì không.
    await refuse({ submission_id: "1001" });
    assert.equal((await leadNow(await leadId("1001"))).contact, false);
    const rows = page(requestRow).parse(await (await api(manager, "view=requests&limit=100")).json()).rows;
    const company = (name: string) => rows.find((r) => r.company === name)!;
    assert.equal(company("Công ty 1001 Giả Định").may_contact, true);
    assert.equal(company("Người 1001 Giả Định").may_contact, false);
  });

  await t.test("chữ có nửa ký tự emoji hoặc ký tự rỗng vẫn được nhận", async () => {
    const raw = JSON.stringify({ message: "Cửa đẹp \ud83d", project_name: "Nhà\u0000 A", name: "Khách 😀" });
    assert.equal(await lead("CHU-1", parseBody(raw) as object), "stored");
    assert.deepEqual(await one("select name,message,detail->>'project_name' project from crm.web_leads where submission_id='CHU-1' and tenant=$1", [tenant]), {
      name: "Khách 😀",
      message: "Cửa đẹp \uFFFD",
      project: "Nhà A",
    });
  });

  await t.test("duyệt yêu cầu đại lý thì phiếu gốc xong theo: có khách, hết quá hạn, không tạo khách thứ hai", async () => {
    await dealerForm("DL-A");
    const id = await leadId("DL-A");
    const { customer } = await accept("DL-A");
    const now = await leadNow(id);
    assert.deepEqual([now.status, now.customer, now.deal, now.overdue], ["converted", customer, null, false]);
    assert.ok(now.replied_at);
    const customers = await count("customer_profiles");
    assert.deepEqual(await answer(sale, { op: "lead.convert", id, version: now.version, create: true }), [409, "conflict"]);
    assert.equal(await count("customer_profiles"), customers);

    // Từ chối yêu cầu cũng là đã trả lời, phiếu vẫn để Sale xử lý tiếp.
    await dealerForm("DL-B");
    const other = await leadId("DL-B");
    assert.equal(
      (await api(manager, { op: "request.reject", id: await requestOf("DL-B"), version: 1, reason: "Ngoài khu vực" })).status,
      200,
    );
    await admin.query("alter table crm.web_leads disable trigger user");
    await admin.query("update crm.web_leads set respond_by=now()-interval '1 day' where tenant=$1 and submission_id in ('DL-A','DL-B')", [tenant]);
    await admin.query("alter table crm.web_leads enable trigger user");
    const late = page(leadRow).parse(await (await api(sale, "view=leads&overdue=1&limit=100")).json()).rows;
    assert.deepEqual(late.filter((l) => l.id === id || l.id === other), []);
    assert.equal((await leadNow(other)).status, "new");
  });

  await t.test("C1 rút đồng ý ở hồ sơ khách hoặc qua tài khoản đại lý có hiệu lực ở mọi phiếu của người đó", async () => {
    const agreed = { op: "privacy.consent", purpose: "contact", granted: true, reason: "Khách gọi lại" };
    await dealerForm("RUT-1");
    const id = await leadId("RUT-1"),
      request = await requestOf("RUT-1");
    const { customer, dealer } = await accept("RUT-1");
    const both = async () => [(await leadNow(id)).contact, (await requestNow(request)).may_contact];
    assert.deepEqual(await both(), [true, true]);
    assert.equal((await api(sale, { ...agreed, id: customer, granted: false })).status, 200);
    assert.deepEqual(await both(), [false, false]);
    assert.equal((await api(sale, { ...agreed, id: customer })).status, 200);
    assert.deepEqual(await both(), [true, true]);

    await send("dossier.upserted", {
      dossier_code: "HS-RUT",
      dealer_ref: "TK-1",
      stage: "quoting",
      est_value_vnd: 5,
      updated_at: new Date().toISOString(),
      revision: 1,
      dossier_url: "https://gertio.com/ho-so?ma=HS-RUT",
    });
    const d = await one("select id,version from crm.web_dossiers where tenant=$1 and dossier_code='HS-RUT'", [tenant]);
    assert.equal((await api(manager, { op: "dossier.link", ...d, dealer })).status, 200);
    await refuse({ dealer_ref: "TK-1" });
    assert.deepEqual(await both(), [false, false]);

    // Phiếu mới của cùng khách, gắn vào khách có sẵn, cũng không được liên hệ.
    await lead("RUT-2", { consent: { ...agree, at: new Date().toISOString() } });
    const next = await leadId("RUT-2");
    assert.equal((await api(sale, { op: "lead.convert", id: next, version: 1, customer })).status, 200);
    assert.equal((await leadNow(next)).contact, true, "đồng ý mới hơn, do chính khách gửi");
    await refuse({ dealer_ref: "TK-1" });
    assert.equal((await leadNow(next)).contact, false);
  });

  await t.test("yêu cầu đại lý: sửa được thông tin và ghi được lời rút đồng ý", async () => {
    await ask("SUA-1");
    const id = await requestOf("SUA-1");
    const seen = await person(manager, "request", id);
    assert.equal(seen.editable, true);
    const fix = { op: "privacy.correct", kind: "request", id, version: 1, name: "Tên Đúng", phone: "0900 880 777", email: "dung@example.test", province: "Huế" };
    assert.equal((await api(sale, fix)).status, 404);
    assert.deepEqual(await answer(manager, { ...fix, phone: "" }), [400, "phone"]);
    assert.equal((await api(manager, fix)).status, 200);
    assert.deepEqual(await answer(manager, fix), [409, "conflict"]);
    assert.deepEqual(await one("select company,contact,phone,email,province from crm.dealer_requests where id=$1", [id]), {
      company: "Công ty SUA-1 Giả Định",
      contact: "Tên Đúng",
      phone: "0900880777",
      email: "dung@example.test",
      province: "Huế",
    });
    const say = { op: "privacy.consent", kind: "request", id, purpose: "contact", granted: false, reason: "Khách gọi điện" };
    assert.equal((await api(sale, say)).status, 404);
    assert.equal((await api(manager, say)).status, 200);
    assert.equal((await requestNow(id)).may_contact, false);
    const { consents } = await person(manager, "request", id);
    assert.deepEqual(consents.map((c) => [c.granted, c.by_staff]), [[false, true], [true, false]]);
    // Đã thành khách thì ghi ở hồ sơ khách.
    assert.equal(
      (await api(manager, { op: "request.accept", id, version: (await requestNow(id)).version, assignee: sale.sub })).status,
      200,
    );
    assert.deepEqual(await answer(manager, say), [409, "converted"]);
    await assert.rejects(as(manager, (c) => c.query("select crm.privacy_consent($1,'contact',true,'x')", [id])), { code: "40001" });
  });

  await t.test("sửa phiếu của đại lý thì yêu cầu đi kèm sửa theo, và ngược lại", async () => {
    for (const code of ["CAP-1", "CAP-2"]) await dealerForm(code);
    const both = async (code: string) =>
      (
        await admin.query(
          `select l.name,l.phone,l.email,l.province from crm.web_leads l where l.tenant=$1 and l.submission_id=$2
           union all select q.contact,q.phone,q.email,q.province from crm.dealer_requests q where q.tenant=$1 and q.request_id=$2`,
          [tenant, code],
        )
      ).rows;
    const fixed = { name: "Tên Đúng", phone: "0900880992", email: "dung@example.test", province: "Huế" };
    const fix = { op: "privacy.correct", version: 1, ...fixed };
    assert.equal((await api(sale, { ...fix, kind: "lead", id: await leadId("CAP-1") })).status, 200);
    assert.equal((await api(manager, { ...fix, kind: "request", id: await requestOf("CAP-2") })).status, 200);
    for (const code of ["CAP-1", "CAP-2"]) assert.deepEqual(await both(code), [fixed, fixed], code);
    assert.deepEqual(await leftovers("CAP-1 Giả Định", "cap-1@", "CAP-2 Giả Định", "cap-2@"), []);
  });

  await t.test("đã thành đại lý thì không nằm trong danh sách đến hạn xóa", async () => {
    await dealerForm("HAN-1");
    await dealerForm("HAN-2");
    const [kept, old] = [await leadId("HAN-1"), await leadId("HAN-2")];
    const { customer } = await accept("HAN-1");
    for (const code of ["HAN-1", "HAN-2"]) await age(code, "13 months");
    assert.deepEqual((await due()).rows.map((r) => r.subject), [old]);
    assert.equal((await api(director, { op: "privacy.expire", items: [{ kind: "lead", id: kept }] })).status, 409);
    assert.equal((await person(sale, "customer", customer)).name, "Người HAN-1 Giả Định");
  });

  await t.test("xóa một người thì xóa cả sự kiện lỗi và tiêu đề cơ hội có tên họ", async () => {
    const same = { name: "Trần Bí Danh", phone: "0900 881 881", email: "tran-bi-danh@example.test" };
    await admin.query("alter table crm.web_leads add constraint test_fail check(submission_id<>'SK-1') not valid");
    await lead("SK-1", same);
    await lead("SK-1B", { name: "Người khác" });
    await admin.query("alter table crm.web_leads drop constraint test_fail");
    await lead("SK-2", { ...same, form: "drawing_consult", project_name: "Nhà anh Trần Bí Danh 0900881881" });
    assert.equal(await count("web_failures", "state='open'"), 1);
    const id = await leadId("SK-2");
    const { customer, deal } = await (await api(sale, { op: "lead.convert", id, version: 1, create: true })).json();
    assert.equal((await one("select title from crm.records where id=$1", [deal])).title, "Nhà anh Trần Bí Danh 0900881881");
    const wanted = await (await api(sale, { op: "privacy.request", kind: "customer", id: customer, reason: "Khách yêu cầu" })).json();
    assert.equal((await api(manager, { op: "privacy.decide", id: wanted.id, version: 1, approve: true, checked: true })).status, 200);
    const words = ["Trần Bí Danh", "0900 881 881", "0900881881", "tran-bi-danh@"];
    assert.deepEqual(await leftovers(...words), []);
    // Không còn gì để xử lý lại, nên không thể đưa dữ liệu trở về.
    const failed = await one("select id,state,code from crm.web_failures where tenant=$1", [tenant]);
    assert.deepEqual([failed.state, failed.code], ["done", "erased"]);
    assert.equal((await api(manager, { op: "event.retry", id: failed.id })).status, 404);
    assert.deepEqual(await find(director, "0900 881 881"), []);
    // Người khác không bị ảnh hưởng.
    assert.equal(await count("web_leads", "submission_id='SK-1B' and erased_at is null"), 1);
  });

  await t.test("lời rút tới trước phiếu vẫn thắng dù đồng hồ web chạy nhanh", async () => {
    await refuse({ submission_id: "GIO-1" });
    await lead("GIO-1", { consent: { ...agree, at: new Date(Date.now() + 240_000).toISOString() } });
    assert.equal((await leadNow(await leadId("GIO-1"))).contact, false);
    // Đồng ý tới trước phiếu thì vẫn là đồng ý.
    await refuse({ submission_id: "GIO-2", granted: true });
    await lead("GIO-2");
    assert.equal((await leadNow(await leadId("GIO-2"))).contact, true);
  });

  await t.test("nhập khách: ô điện thoại nhiều số ghi được, số quá dài bị nêu ở lần chạy thử", async () => {
    const file = customerFile([
      "N-1,Khách giả định,0900 771 001 / 0900 771 002,,,,,,,",
      "N-2,Khách giả định,0900771001,,,,,,,",
      "N-3,Khách giả định,09007710010900771002,,,,,,,",
    ]);
    const plan = await preview(director, file, 3);
    assert.deepEqual(plan.reject.map((r) => [r.row, r.reason]), [[4, "bad_phone"]]);
    assert.deepEqual(plan.manyPhoneRows, [2]);
    assert.equal(plan.samePhoneRows.length, 1);
    await commit(director, file, plan.confirm, 3);
    assert.deepEqual(await one("select phone_raw,phone from crm.customer_profiles where tenant=$1 and legacy_code='N-1'", [tenant]), {
      phone_raw: "0900 771 001 / 0900 771 002",
      phone: "0900771001",
    });
  });
}

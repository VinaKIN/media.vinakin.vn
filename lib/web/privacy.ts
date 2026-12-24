// Xem, sửa, rút đồng ý, yêu cầu xóa và duyệt xóa dữ liệu của một người.
// Mọi thay đổi trên dữ liệu cá nhân đi qua các hàm crm.privacy_* của migration 011, không ghi thẳng vào bảng.
import type { PoolClient, QueryResultRow } from "pg";
import type { Membership } from "../crm/security";
import { normalizePhone } from "./contract";
import { defaultEraseDays, defaultRetention } from "./rules";
import { dueView, foundView, personView, type WebCommand } from "./live";

type Db = Pick<PoolClient, "query">;
type Command = Extract<WebCommand, { op: `privacy.${string}` }>;
type Kind = "lead" | "request" | "customer";
/** Kết quả hoặc mã lỗi kèm mã trạng thái HTTP. */
export type Answer = { data: object } | { error: string; status: number };

const missing: Answer = { error: "not_found", status: 404 };
const stale: Answer = { error: "conflict", status: 409 };
export const plain = (row: QueryResultRow) =>
  Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v]));

// Lần trả lời gần nhất về liên hệ, dù người đó nói ở phiếu, ở yêu cầu đại lý, ở hồ sơ khách hay qua tài khoản web.
// Hàm trong DB đọc đủ mọi nơi, kể cả nơi người đang xem không có quyền mở. Cùng thời điểm thì rút đồng ý thắng.
export const leadContact = "crm.person_contact('lead',l.id)";

/** Hàm trong DB tìm trước rồi mới xét phạm vi từng người khớp, nên vẫn nhanh khi có nhiều khách. */
async function find(db: Db, text: string) {
  const phone = /^\+?[\d\s().-]+$/.test(text) ? normalizePhone(text) : "";
  const { rows } = await db.query("select * from crm.privacy_find($1,$2)", [text, phone]);
  return { data: foundView.parse({ rows: rows.slice(0, 20).map(plain), more: rows.length > 20 }) };
}

const formSql = `select id,source,form,received_at,name,phone_raw,email,province,party,message,detail from crm.web_leads where tenant=$1 and `;
export async function readPerson(db: Db, t: string, kind: Kind, id: string): Promise<Answer> {
  const main = {
    lead: `select id,version,name,null contact_name,phone_raw,email,province,submission_id code,'web:'||source origin,null note,null sale_email,
      erased_at,crm.person_customer('lead',id) customer,status<>'converted' and crm.person_customer('lead',id) is null own from crm.web_leads where tenant=$1 and id=$2`,
    request: `select q.id,q.version,q.company name,q.contact contact_name,q.phone_raw,q.email,q.province,q.request_id code,'web:'||q.source origin,q.note,q.sale_email,
      q.erased_at,crm.person_customer('request',q.id) customer,q.status<>'accepted' and crm.person_customer('request',q.id) is null own from crm.dealer_requests q where q.tenant=$1 and q.id=$2`,
    customer: `select id,version,name,null contact_name,phone_raw,email,province,legacy_code code,origin,null note,null sale_email,
      erased_at,null::uuid customer,true own from crm.customer_profiles where tenant=$1 and id=$2`,
  }[kind];
  const row = (await db.query(main, [t, id])).rows[0];
  if (!row) return missing;
  const forms = await db.query(
    formSql +
      {
        lead: "id=$2",
        request: "id=(select lead from crm.dealer_requests where tenant=$1 and id=$2)",
        customer: "customer=$2",
      }[kind] +
      " order by ordinal desc",
    [t, id],
  );
  const accounts =
    kind === "customer"
      ? await db.query(
          `select a.source,a.dealer_ref ref from crm.dealer_accounts a join crm.dealers d on d.tenant=a.tenant and d.id=a.dealer
           where a.tenant=$1 and d.customer=$2 order by a.source,a.dealer_ref`,
          [t, id],
        )
      : { rows: [] };
  // Gộp lời đồng ý từ phiếu web, yêu cầu mở tài khoản, tài khoản đại lý và lời nhân viên ghi nhận.
  const history = await db.query(
    `select purpose,granted,at,note,notice_id,by_staff from (
      select c.purpose,c.granted,c.at,c.note,c.notice_id,c.actor is not null by_staff from crm.web_consents c where c.tenant=$1 and (
       (c.subject='submission' and exists(select from crm.web_leads l where l.tenant=$1 and l.source=c.source and l.submission_id=c.ref and l.id=any($3::uuid[])))
       or (c.subject='request' and exists(select from crm.dealer_requests q left join crm.dealers d on d.tenant=q.tenant and d.id=q.dealer
        where q.tenant=$1 and q.lead is null and q.source=c.source and q.request_id=c.ref and $2 in (q.id,d.customer)))
       or (c.subject='dealer' and exists(select from crm.dealer_accounts a join crm.dealers d on d.tenant=a.tenant and d.id=a.dealer
        where a.tenant=$1 and a.source=c.source and a.dealer_ref=c.ref and d.customer=$2)))
      union all select k.purpose,k.granted,k.at,k.note,null,true from crm.customer_consents k where k.tenant=$1 and k.customer=$2
     ) x order by at desc,granted`,
    [t, id, forms.rows.map((f) => f.id)],
  );
  const asked = await db.query(
    `select id,version,kind,subject,origin,reason,requested_at,due_at,status,decided_at,answer from crm.erasures
     where tenant=$1 and subject=$2 order by ordinal desc`,
    [t, id],
  );
  const { own, ...person } = row;
  const live = own && !person.erased_at;
  return {
    data: personView.parse({
      ...plain(person),
      kind,
      editable: live,
      erasable: live && !asked.rows.some((e) => e.status === "open"),
      forms: forms.rows.map(plain),
      accounts: accounts.rows,
      consents: history.rows.map(plain),
      erasures: asked.rows.map(plain),
    }),
  };
}

/** Tên người chỉ hiện khi còn trong phạm vi được xem. */
export const erasureSql = `select e.id,e.version,e.kind,e.subject,e.origin,e.reason,e.requested_at,e.due_at,e.status,e.decided_at,e.answer,e.ordinal,
 (e.status='open' and e.due_at<clock_timestamp()) late,
 case e.kind when 'customer' then (select p.name from crm.customer_profiles p where p.tenant=e.tenant and p.id=e.subject)
  when 'request' then (select q.company from crm.dealer_requests q where q.tenant=e.tenant and q.id=e.subject)
  when 'failure' then (select v.ref from crm.web_events v where v.tenant=e.tenant and v.id=e.subject)
  else (select l.name from crm.web_leads l where l.tenant=e.tenant and l.id=e.subject) end label
 from crm.erasures e where e.tenant=$1`;

export async function readDue(db: Db, t: string): Promise<Answer> {
  const { rows } = await db.query("select *,count(*) over()::int total from crm.privacy_due() limit 100");
  const kept = await db.query(
    `select coalesce(r.lead_months,$2) lead_months,coalesce(r.drawing_days,$3) drawing_days,coalesce(r.erase_days,$4) erase_days
     from (select $1::uuid tenant) a left join crm.web_retention r using(tenant)`,
    [t, defaultRetention.leadMonths, defaultRetention.drawingDays, defaultEraseDays],
  );
  return { data: dueView.parse({ ...kept.rows[0], total: rows[0]?.total ?? 0, rows: rows.map(plain) }) };
}

export async function privacyCommand(db: Db, m: Membership, c: Command): Promise<Answer> {
  const t = m.tenant;
  switch (c.op) {
    case "privacy.find":
      return find(db, c.text);
    case "privacy.correct": {
      const now = await readPerson(db, t, c.kind, c.id);
      if ("error" in now) return now;
      const p = personView.parse(now.data);
      if (p.version !== c.version || !p.editable) return stale;
      // Phiếu web luôn có số điện thoại; chỉ khách nhập từ file mới có thể trống.
      if (c.kind !== "customer" && !c.phone) return { error: "phone", status: 400 };
      await db.query("select crm.privacy_correct($1,$2,$3,$4,$5,$6,$7,$8)", [
        c.kind,
        c.id,
        c.version,
        c.name,
        c.phone,
        normalizePhone(c.phone),
        c.email || null,
        c.province || null,
      ]);
      return { data: { ok: true } };
    }
    case "privacy.consent": {
      const now = await readPerson(db, t, c.kind, c.id);
      if ("error" in now) return now;
      if (c.kind === "request") {
        const p = personView.parse(now.data);
        if (!p.editable) return { error: p.customer ? "converted" : "conflict", status: 409 };
        await db.query("select crm.privacy_consent($1,$2,$3,$4)", [c.id, c.purpose, c.granted, c.reason]);
        return { data: { ok: true } };
      }
      await db.query(
        "insert into crm.customer_consents(tenant,customer,purpose,granted,note,actor) values($1,$2,$3,$4,$5,$6)",
        [t, c.id, c.purpose, c.granted, c.reason, m.actor],
      );
      return { data: { ok: true } };
    }
    case "privacy.request": {
      const now = await readPerson(db, t, c.kind, c.id);
      if ("error" in now) return now;
      const p = personView.parse(now.data);
      if (p.erasures.some((e) => e.status === "open")) return { error: "asked", status: 409 };
      if (!p.erasable) return { error: p.customer ? "converted" : "conflict", status: 409 };
      const { rows } = await db.query<{ id: string }>("select crm.privacy_request($1,$2,$3) id", [
        c.kind,
        c.id,
        c.reason,
      ]);
      return { data: { id: rows[0].id } };
    }
    case "privacy.decide": {
      const { rows } = await db.query("select version,status,kind from crm.erasures where tenant=$1 and id=$2", [
        t,
        c.id,
      ]);
      const asked = rows[0];
      if (!asked) return missing;
      if (asked.status !== "open" || asked.version !== c.version) return stale;
      if (!c.approve && !c.answer) return { error: "reason", status: 400 };
      if (c.approve && asked.kind === "customer" && !c.checked) return { error: "documents", status: 409 };
      await db.query("select crm.privacy_decide($1,$2,$3,$4,$5)", [
        c.id,
        c.version,
        c.approve,
        c.checked ?? false,
        c.answer || null,
      ]);
      return { data: { ok: true } };
    }
    case "privacy.expire": {
      const { rows } = await db.query<{ done: number }>("select crm.privacy_expire($1,$2) done", [
        c.items.map((i) => i.kind),
        c.items.map((i) => i.id),
      ]);
      return { data: { done: rows[0].done } };
    }
  }
}

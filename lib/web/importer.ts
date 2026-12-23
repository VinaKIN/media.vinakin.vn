// Bước ghi khi nhập khách. Chạy trong transaction() của người có quyền customer:import.
import type { PoolClient } from "pg";
import { planImport, type Holder } from "./import";

type Db = Pick<PoolClient, "query">;

/** Khóa phiên nhập của tenant, rồi lập kế hoạch theo đúng dữ liệu đang có. Không ghi. */
export async function previewImport(db: Db, tenant: string, bytes: Uint8Array, expect?: number) {
  const all = planImport(bytes, new Set(), expect).create;
  const { rows } = await db.query<{ known_code: string | null; known_phone: string | null }>(
    "select * from crm.import_known($1,$2)",
    [all.map((r) => r.code), all.map((r) => r.phoneKey).filter(Boolean)],
  );
  const staff = (
    await db.query<Holder & { label: string | null }>("select actor,team,label from crm.web_holders()")
  ).rows;
  // Hai người cùng tên hiển thị thì không biết giao cho ai, nên coi như không khớp.
  const holders = new Map(
    staff
      .filter((s) => s.label && staff.filter((o) => o.label === s.label).length === 1)
      .map(({ label, actor, team }) => [label!.trim(), { actor, team }]),
  );
  const set = (key: "known_code" | "known_phone") =>
    new Set(rows.flatMap((r) => (r[key] === null ? [] : [r[key]])));
  return planImport(bytes, set("known_code"), expect, { tenant, phones: set("known_phone"), holders });
}

/** Ghi tất cả hoặc không ghi gì. Mã xác nhận phải là mã của lần chạy thử với đúng file và dữ liệu này. */
export async function commitImport(
  db: Db,
  tenant: string,
  bytes: Uint8Array,
  confirm: string,
  expect?: number,
) {
  const plan = await previewImport(db, tenant, bytes, expect);
  if (plan.confirm !== confirm) throw Error("import_confirm");
  if (!plan.create.length) return { plan, batch: null };
  const { rows } = await db.query<{ id: string }>("select crm.import_customers($1,$2,$3,$4,$5) id", [
    Buffer.from(plan.fileHash, "hex"),
    plan.confirm,
    JSON.stringify(
      plan.create.map((r) => ({
        code: r.code,
        name: r.name,
        phone_raw: r.phone,
        phone: r.phoneKey,
        email: r.email,
        province: r.province,
        origin: r.source,
        team: r.holder?.team,
        holder: r.holder?.actor,
        consent: r.consent,
      })),
    ),
    plan.match.length,
    plan.reject.length,
  ]);
  return { plan, batch: rows[0].id };
}

import { Client } from "pg";
import { webLogin } from "../../modules/identity/server/config";

type Probe = (
  url: string,
) => Promise<{ timezone: boolean; vietnamese: boolean }>;

// Read-only probe. Test the same expressions as team_name and web_counts,
// including a UTC instant that belongs to the next day in Vietnam.
const inspect: Probe = async (connectionString) => {
  const client = new Client({
    connectionString,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
  });
  client.on("error", () => console.warn("crm.preflight_unavailable"));
  try {
    await client.connect();
    const { rows } = await client.query<{
      timezone: boolean;
      vietnamese: boolean;
    }>(`
      select (select count(*)=2 from pg_catalog.pg_timezone_names
              where name in ('UTC','Asia/Ho_Chi_Minh')) as timezone,
        lower(btrim('ĐỘI A'))=lower(btrim(' đội a ')) as vietnamese
    `);
    const check = rows[0];
    if (check?.timezone) {
      const date = await client.query<{ ok: boolean }>(`
        select (timestamptz '2026-12-18 17:00:00+00' at time zone 'Asia/Ho_Chi_Minh')
            = timestamp '2026-12-19 00:00:00' as ok
      `);
      check.timezone = date.rows[0]?.ok === true;
    }
    return check;
  } finally {
    await client.end();
  }
};

export async function checkDatabaseLocale(
  env: Record<string, string | undefined>,
  probe: Probe = inspect,
) {
  const sources = new Set<string>();
  if (webLogin(env) && env.CRM_AUTH_DATABASE_URL)
    sources.add(env.CRM_AUTH_DATABASE_URL);
  if (env.CRM_INTAKE === "enabled" && env.CRM_INTAKE_DATABASE_URL)
    sources.add(env.CRM_INTAKE_DATABASE_URL);
  for (const url of sources) {
    let result;
    try {
      result = await probe(url);
    } catch {
      throw Error(
        "Không kiểm tra được PostgreSQL. Kiểm tra kết nối và dữ liệu múi giờ.",
      );
    }
    if (result?.timezone !== true)
      throw Error("PostgreSQL cần múi giờ UTC và Asia/Ho_Chi_Minh.");
    if (result.vietnamese !== true)
      throw Error(
        "PostgreSQL chưa so sánh đúng chữ hoa và chữ thường tiếng Việt.",
      );
  }
}

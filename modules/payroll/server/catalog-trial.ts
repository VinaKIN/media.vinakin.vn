import { PGlite } from "@electric-sql/pglite";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import {
  type Catalog,
  type Item,
  command,
  component,
  change,
  initial,
  library,
  parseCatalogRows,
  setTrialLibrary,
  stateSchema,
  usages,
  validate,
  live,
  blank,
  units,
} from "../logic/catalog";
import {
  emptyQuery,
  query,
  filterRows,
  exportSpec,
  exportRows,
  common,
} from "../logic/filter";
import { parseFormula } from "../logic/formula";

export type Actor = {
  role: string;
  tenant: string;
  user: string;
  scope: readonly string[];
};
export type Call = { method: string; url: URL; body?: unknown; key?: string };
export class Fault extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
function insist(ok: unknown, message: string, status = 422): asserts ok {
  if (!ok) throw new Fault(status, message);
}
export function trialSeed(source?: string): Catalog {
  if (!source) return initial();
  const rows = parseCatalogRows(
    z
      .array(z.array(z.string()).length(7))
      .length(204)
      .parse(JSON.parse(source)),
  );
  const items = rows.slice(0, 202);
  insist(
    items.filter((x) => x.origin === "Mặc định").length === 137,
    "Kiểm tra nguồn danh mục.",
  );
  validate(items);
  validate(rows);
  setTrialLibrary(rows.filter((r) => r.origin === "Mặc định"));
  return { items, revision: 0 };
}
const readQuery = (url: URL) => {
  const p = url.searchParams;
  const parts = p.get("sort")?.split(":");
  const size = Number(p.get("pageSize") ?? 25);
  const page = Number(p.get("page") ?? 1);
  insist(Number.isSafeInteger(page) && page >= 1, "Số trang không hợp lệ.");
  let rules;
  try {
    rules = JSON.parse(p.get("filters") ?? "[]");
  } catch {
    throw new Fault(400, "Bộ lọc không hợp lệ.");
  }
  const orgs = p
    .getAll("unitIds")
    .flatMap((x) => x.split(","))
    .filter(Boolean);
  const status = p.get("status") || "";
  insist(
    orgs.every((x) => units.some((u) => u === x)) &&
      ["", "Đang theo dõi", "Ngừng theo dõi"].includes(status),
    "Kiểm tra đơn vị và trạng thái.",
  );
  return query.parse({
    ...emptyQuery,
    q: p.get("search") || "",
    size,
    offset: (page - 1) * size,
    orgs,
    status,
    rules,
    sort: parts?.[0],
    desc: parts?.[1] === "desc",
    screen: url.pathname.endsWith("system-salary-components")
      ? p.get("notAdded") === "true"
        ? "pick"
        : "system"
      : p.get("screen") || "list",
  });
};
const id = component.shape.code;
const bulk = z.strictObject({
  version: command.shape.version,
  ids: z.array(id).min(1).max(500),
});
const edit = z.strictObject({
  version: command.shape.version,
  item: component,
});
const noItem = "Không tìm thấy thành phần.";
function find(items: Item[], code: string) {
  const row = items.find((x) => x.code === code && live(x));
  insist(row, noItem, 404);
  return row;
}
function mutation(method: string, part: string, body: unknown, items: Item[]) {
  if (method === "POST") {
    if (!part) {
      const { version, item } = edit.parse(body);
      return { version, op: { action: "save", item } };
    }
    if (part === "bulk-settings") {
      const { version, ids, units, visible } = bulk
        .extend({
          units: component.shape.units.optional(),
          visible: component.shape.visible.optional(),
        })
        .parse(body);
      return { version, op: { action: "batch", codes: ids, units, visible } };
    }
    if (part === "bulk-status") {
      const { version, ids, active } = bulk
        .extend({ active: z.boolean() })
        .parse(body);
      return {
        version,
        op: { action: active ? "resume" : "stop", codes: ids },
      };
    }
    if (["from-system", "bulk-delete", "restore"].includes(part)) {
      const { version, ids } = bulk.parse(body);
      return {
        version,
        op: {
          action:
            part === "from-system"
              ? "add"
              : part === "restore"
                ? "restore"
                : "remove",
          codes: ids,
        },
      };
    }
    if (part.endsWith("/duplicate")) {
      const { version, code, name } = z
        .strictObject({
          version: command.shape.version,
          code: id,
          name: component.shape.name,
        })
        .parse(body);
      const src = find(items, part.split("/")[0]);
      return {
        version,
        op: {
          action: "save",
          item: {
            ...src,
            code,
            name,
            origin: "Tự thêm",
            mode: src.mode === "Mặc định" ? "Công thức" : src.mode,
            status: "Đang theo dõi",
          },
        },
      };
    }
  }
  if (method === "PUT" && id.safeParse(part).success) {
    const { version, item } = edit.parse(body);
    return { version, op: { action: "save", item, previous: part } };
  }
  if (method === "DELETE" && id.safeParse(part).success) {
    const { version } = z
      .strictObject({ version: command.shape.version })
      .parse(body);
    return { version, op: { action: "remove", codes: [part] } };
  }
  throw new Fault(404, "Không tìm thấy thao tác.");
}
const schema = `
DO $$ BEGIN IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='pc_view') THEN
 CREATE ROLE pc_view NOLOGIN;
 CREATE ROLE pc_edit NOLOGIN;
END IF; END $$;
CREATE TABLE IF NOT EXISTS pay_catalog (tenant text PRIMARY KEY, body jsonb NOT NULL, stamp text NOT NULL);
CREATE TABLE IF NOT EXISTS pay_audit (tenant text, request_id uuid, actor text NOT NULL, action text NOT NULL, digest text NOT NULL, revision int NOT NULL, affected int NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(tenant,request_id));
REVOKE ALL ON pay_catalog,pay_audit FROM PUBLIC;
GRANT SELECT ON pay_catalog TO pc_view,pc_edit;
GRANT UPDATE(body) ON pay_catalog TO pc_edit;
GRANT SELECT,INSERT ON pay_audit TO pc_edit;
ALTER TABLE pay_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE pay_catalog FORCE ROW LEVEL SECURITY;
ALTER TABLE pay_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE pay_audit FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pc_tenant ON pay_catalog;
DROP POLICY IF EXISTS pc_tenant ON pay_audit;
CREATE POLICY pc_tenant ON pay_catalog USING(tenant=current_setting('pay.tenant',true));
CREATE POLICY pc_tenant ON pay_audit USING(tenant=current_setting('pay.tenant',true));
`;
const hash = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
const base = "/api/salary-components";
export async function catalogTrial(
  dir = "memory://",
  seed = initial(),
  tenant = "trial",
) {
  const db = new PGlite(dir);
  await db.exec(schema);
  const stamp = hash([seed, library]);
  await db.transaction(async (tx) => {
    const inserted = await tx.query(
      "INSERT INTO pay_catalog VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING tenant",
      [tenant, JSON.stringify(seed), stamp],
    );
    if (inserted.rows.length)
      await tx.query(
        "INSERT INTO pay_audit(tenant,request_id,actor,action,digest,revision,affected) VALUES ($1,$2,'trial','seed',$3,0,$4)",
        [tenant, randomUUID(), stamp, seed.items.length],
      );
  });
  async function execute(actor: Actor, call: Call) {
    const { url, body, method } = call;
    const { pathname } = url;
    const root = actor.scope.includes(units[0]);
    const writable = actor.role === "finance" && root;
    insist(
      actor.tenant &&
        actor.user &&
        ["finance", "director"].includes(actor.role) &&
        actor.scope.length &&
        actor.scope.every((u) => units.some((x) => x === u)),
      "Bạn không có quyền xem danh mục.",
      403,
    );
    const system = pathname === "/api/system-salary-components",
      formula = pathname === "/api/formulas/validate";
    insist(
      pathname === base || pathname.startsWith(base + "/") || system || formula,
      "Không tìm thấy đường dẫn.",
      404,
    );
    const part = decodeURIComponent(pathname.slice(base.length + 1));
    const exporting = part === "export" && ["GET", "POST"].includes(method);
    const writing = (method !== "GET" && !formula) || exporting;
    insist(!writing || writable, "Bạn chỉ có quyền xem.", 403);
    return db.transaction(async (tx) => {
      await tx.exec(
        writable ? "SET LOCAL ROLE pc_edit" : "SET LOCAL ROLE pc_view",
      );
      await tx.query("SELECT set_config('pay.tenant',$1,true)", [actor.tenant]);
      const result = await tx.query<{ body: Catalog; stamp: string }>(
        "SELECT body,stamp FROM pay_catalog" + (writing ? " FOR UPDATE" : ""),
      );
      const row = result.rows[0];
      insist(row, "Chưa có danh mục của đơn vị này.", 403);
      insist(
        row.stamp === stamp,
        "Nguồn dữ liệu đã đổi. Hãy mở đúng thư mục thử.",
        409,
      );
      const state = stateSchema.parse(row.body);
      const items = root
        ? state.items
        : state.items.filter(
            (x) =>
              x.units.includes("VinaKIN") ||
              x.units.every((u) => actor.scope.includes(u)),
          );
      if (formula && method === "POST") {
        const { formula: f, componentCode: code } = z
          .strictObject({ formula: z.string().max(600), componentCode: id })
          .parse(body);
        const old = items.find((x) => x.code === code && live(x));
        const builtin =
          !!old &&
          library.some(
            (x) =>
              x.code === code &&
              x.formula === "=" + code &&
              f.trim() === x.formula,
          );
        const refs = builtin ? [] : parseFormula(f).codes;
        const candidate: Item = {
          ...(old ?? blank()),
          code,
          formula: f,
          mode: builtin ? "Mặc định" : "Công thức",
          target: "",
        };
        validate([...items.filter((x) => x.code !== code), candidate]);
        return { valid: true, builtin, references: refs };
      }
      if (method === "GET" && !exporting) {
        if (pathname === base || system) {
          if (url.searchParams.get("snapshot") === "1" && !system) {
            insist(root, "Chỉ cho phép đọc theo phạm vi đơn vị.", 403);
            return { catalog: state, library };
          }
          const q = readQuery(url);
          insist(
            root ||
              (!q.orgs.some((x) => !actor.scope.includes(x)) &&
                q.screen === "list"),
            "Ngoài phạm vi đơn vị.",
            403,
          );
          const list = filterRows(items, q);
          return {
            items: list.slice(q.offset, q.offset + q.size),
            total: list.length,
            version: state.revision,
            page: q.offset / q.size + 1,
            pageSize: q.size,
          };
        }
        const item = find(items, part.split("/")[0]);
        if (part === item.code) return item;
        if (part === item.code + "/usages") return usages(items, item.code);
        throw new Fault(404, noItem);
      }
      insist(
        !formula && !system && writable,
        "Thao tác không được hỗ trợ.",
        405,
      );
      const key = call.key ?? randomUUID();
      insist(z.uuid().safeParse(key), "Mã yêu cầu không hợp lệ.", 400);
      const digest = hash([actor.user, method, url.pathname, url.search, body]);
      const prior = (
        await tx.query<{ digest: string }>(
          "SELECT digest FROM pay_audit WHERE request_id=$1",
          [key],
        )
      ).rows[0];
      if (prior) {
        insist(prior.digest === digest, "Mã yêu cầu đã được sử dụng.", 409);
        if (!exporting) return state;
      }
      let action: string,
        count: number,
        next = state;
      let rows: string[][] | undefined;
      if (exporting) {
        const { spec, version } =
          method === "GET"
            ? {
                version: state.revision,
                spec: exportSpec.parse({
                  filter: readQuery(url),
                  codes: url.searchParams.getAll("ids"),
                  columns: url.searchParams.has("columns")
                    ? url.searchParams.getAll("columns")
                    : common,
                }),
              }
            : z
                .strictObject({
                  spec: exportSpec,
                  version: command.shape.version,
                })
                .parse(body);
        insist(
          version === state.revision,
          "Danh mục đã đổi. Tải lại trước khi xuất.",
          409,
        );
        rows = exportRows(items, spec);
        count = rows.length - 1;
        action = "export";
      } else {
        const c = command.parse(mutation(method, part, body, items));
        insist(
          c.version === state.revision,
          "Dữ liệu đã thay đổi. Tải lại trước khi lưu.",
          409,
        );
        next = change(state, c, new Date().toISOString());
        action = part.endsWith("/duplicate")
          ? "duplicate"
          : c.op.action === "save"
            ? c.op.previous
              ? "update"
              : "create"
            : c.op.action;
        count = c.op.action === "save" ? 1 : new Set(c.op.codes).size;
        await tx.query("UPDATE pay_catalog SET body=$1 WHERE tenant=$2", [
          JSON.stringify(next),
          actor.tenant,
        ]);
      }
      if (!prior)
        await tx.query(
          "INSERT INTO pay_audit(tenant,request_id,actor,action,digest,revision,affected) VALUES($1,$2,$3,$4,$5,$6,$7)",
          [actor.tenant, key, actor.user, action, digest, next.revision, count],
        );
      return rows ?? next;
    });
  }
  return {
    execute,
    close: () => db.close(),
    audit: async () =>
      (
        await db.query<{ action: string }>(
          "SELECT action FROM pay_audit ORDER BY at",
        )
      ).rows.map((r) => r.action),
  };
}

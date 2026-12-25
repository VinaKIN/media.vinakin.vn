import { useSales } from "./useSales";
import type { Row } from "../../lib/crm/sales-model";
import type { ModuleSlug } from "../../config/business-menu.config";
const pages: Partial<Record<Row["kind"], ModuleSlug>> = {
  customer: "crm-customers",
  deal: "crm-deals",
  quote: "crm-quotes",
  order: "crm-orders",
  activity: "crm-activities",
  contact: "crm-contacts",
  lead: "crm-customers",
  product: "crm-products",
};
export const slugOf = (r: Row): ModuleSlug => pages[r.kind] ?? "crm-customers";
// Resolve through the scoped store, never through the unfiltered seed.
export function RecordLink({ id, label }: { id?: string; label?: string }) {
  const m = useSales(),
    row = id ? m.db[id] : undefined,
    slug = row && pages[row.kind];
  if (!row || !slug || (!row.rep && row.kind === "deal"))
    return <>Ngoài phạm vi</>;
  return (
    <a
      className="sx-record-link"
      href={m.href(slug, { view: row.id })}
      onClick={(e) => e.stopPropagation()}
    >
      {label ||
        (row.kind === "customer" ? row.name : row.id + " · " + row.name)}
    </a>
  );
}
export function RelatedActivities({ row }: { row: Row }) {
  const m = useSales();
  const rows = m
    .rows("activity")
    .filter(
      (a) =>
        a.customer === row.customer &&
        (row.kind === "order"
          ? a.order === row.id
          : row.kind === "deal"
            ? a.deal === row.id
            : (!!row.deal && a.deal === row.deal) ||
              (!!a.order && m.db[a.order]?.quote === row.id)),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section className="sx-stack">
      <h3>Hoạt động liên quan · {rows.length}</h3>
      {rows.map((a) => (
        <RecordLink
          key={a.id}
          id={a.id}
          label={a.id + " · " + a.name + " · " + a.status}
        />
      ))}
      <a
        className="sx-link"
        href={m.href("crm-activities", { view: "new", from: row.id })}
      >
        Tạo hoạt động
      </a>
    </section>
  );
}

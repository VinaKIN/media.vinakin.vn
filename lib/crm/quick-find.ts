import { searchKey } from "./customer-demo";
import { cash, descendants, plus, tariff, total, vi } from "./sales-calc";
import {
  isOpenTask,
  list,
  type DB,
  type Kind,
  type Role,
  type Row,
} from "./sales-model";
import { docLabels, docTabs, isDoc, leadTab, turnOf } from "./after-view";
import type { ModuleSlug } from "../../config/business-menu.config";
import { siteTab } from "./web-view";
import { lotTab } from "./lots";
import { crmRelationsIndex, alias } from "./relations";

// Every function here reads a database that is already limited to the current
// role by scope(), so nothing can surface a record the lists would hide.
// Documents and leads share a page with orders and customers, one tab each.
type Group = {
  kind: Kind;
  kinds?: readonly Kind[];
  slug: ModuleSlug;
  label: string;
  tab?: string;
};
export const groups: Group[] = [
  { kind: "customer", slug: "crm-customers", label: "Khách hàng" },
  { kind: "contact", slug: "crm-contacts", label: "Liên hệ" },
  { kind: "lead", slug: "crm-customers", label: leadTab, tab: leadTab },
  { kind: "deal", slug: "crm-deals", label: "Cơ hội" },
  { kind: "quote", slug: "crm-quotes", label: "Báo giá" },
  { kind: "order", slug: "crm-orders", label: "Đơn hàng" },
  ...docTabs.map(([tab, kinds]): Group => ({
    kind: kinds[0],
    kinds,
    slug: "crm-orders",
    label: tab,
    tab,
  })),
  { kind: "product", slug: "crm-products", label: "Hàng hóa" },
  { kind: "activity", slug: "crm-activities", label: "Hoạt động" },
  { kind: "site", slug: "crm-deals", label: siteTab, tab: siteTab },
  { kind: "lot", slug: "crm-products", label: lotTab, tab: lotTab },
];
// The page, and the tab on it, where one record opens.
export function linkTo(r: Row): [ModuleSlug, Record<string, string>] {
  const at = groups.find((g) => (g.kinds ?? [g.kind]).includes(r.kind));
  // Web records have no list of their own in search; they open from Customers.
  const web = ["dossier", "request", "notice", "event"].includes(r.kind);
  return [
    at?.slug ?? (web ? "crm-customers" : "crm-all"),
    { view: r.id, tab: at?.tab ?? "" },
  ];
}
const join = (...parts: (string | undefined | false)[]) =>
  parts.filter(Boolean).join(" · ");

export function describe(db: DB, r: Row, today: string) {
  const customer = r.customer ? db[r.customer]?.name : undefined;
  if (isDoc(r.kind))
    return join(
      docLabels[r.kind],
      customer,
      r.status,
      !!r.amount && cash(r.amount),
    );
  const // Deals and orders are usually named after their customer already.
    buyer = customer === r.name ? undefined : customer;
  switch (r.kind) {
    case "customer":
      return join(r.city, r.phone, r.rep);
    case "site":
      return join(r.group, r.city, r.rep);
    case "lot":
      return join(r.org, r.status, "dự kiến " + vi(r.eta));
    case "contact":
      return join(buyer, r.job, r.phone);
    case "lead":
      return join(r.org, r.phone, r.status, r.rep || "Chưa giao");
    case "deal":
      return join(buyer, r.status, r.amount !== undefined && cash(r.amount));
    case "quote":
    case "order":
      return join(buyer, r.status, cash(total(r)));
    case "product": {
      const now = tariff(r, today);
      return join(r.color, now && cash(now.price) + "/" + r.unit);
    }
    default:
      return join(r.group, vi(r.date), r.time, r.status);
  }
}

// Lower is better; undefined means the row does not match.
function score(
  db: DB,
  r: Row,
  words: string[],
  phrase: string,
  digits: string,
  labels: string[],
) {
  const id = searchKey(r.id),
    name = searchKey(r.name);
  if (id === phrase || (alias(phrase) && alias(id) === alias(phrase))) return 0;
  if (digits) {
    const numbers = [r.phone, r.taxId, r.zalo].map(
      (x) => x?.replace(/\D/g, "") ?? "",
    );
    if (numbers.some((n) => n.includes(digits))) return 2;
  }
  const buyer = r.customer ? db[r.customer]?.name : "";
  const text = searchKey(
    [
      r.id,
      r.name,
      r.shortName,
      r.phone,
      r.email,
      r.taxId,
      r.color,
      buyer,
      r.org,
      r.invoiceNo,
      ...labels,
      // Documents are often looked for by their order or delivery.
      isDoc(r.kind) && r.order,
      isDoc(r.kind) && r.shipment,
    ]
      .filter(Boolean)
      .join(" "),
  );
  if (!words.every((w) => text.includes(w))) return undefined;
  if (id.startsWith(phrase)) return 1;
  if (name.startsWith(phrase)) return 1;
  if ((" " + name).includes(" " + phrase)) return 2;
  return name.includes(phrase) ? 3 : 4;
}

export type Hit = { id: string; name: string; info: string };
export function findAll(db: DB, query: string, today: string, limit = 4) {
  const phrase = searchKey(query),
    words = phrase.split(" ").filter(Boolean);
  // A phone or tax number may be typed with spaces, dots or dashes.
  const digits = /^[\d\s.+-]+$/.test(query)
    ? query.replace(/\D/g, "").replace(/^84(?=\d{9}$)/, "0")
    : "";
  if (!phrase) return [];
  const relations = crmRelationsIndex(db, today);
  return groups.flatMap((group) => {
    const found = (group.kinds ?? [group.kind])
      .flatMap((kind) => list(db, kind))
      .map((r) => ({
        r,
        rank: score(
          db,
          r,
          words,
          phrase,
          digits.length > 2 ? digits : "",
          relations.get(r.id)?.tags.map((t) => t.label) ?? [],
        ),
      }))
      .filter((x): x is { r: Row; rank: number } => x.rank !== undefined)
      .sort(
        (a, b) => a.rank - b.rank || Number(b.r.active) - Number(a.r.active),
      );
    if (!found.length) return [];
    return {
      ...group,
      count: found.length,
      hits: found.slice(0, limit).map(({ r }): Hit => ({
        id: r.id,
        name: r.name,
        info: join(describe(db, r, today), !r.active && "Ngừng theo dõi"),
      })),
    };
  });
}

// Quotes this role may still change, newest first, to put a product on.
export const draftQuotes = (db: DB) =>
  list(db, "quote")
    .filter((q) => ["Nháp", "Trả lại"].includes(q.status))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

export function reminders(db: DB, today: string, ahead = 7) {
  const open = list(db, "activity")
    .filter((r) => isOpenTask(r) && r.date <= plus(today, ahead))
    .sort((a, b) =>
      (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")),
    );
  return {
    late: open.filter((r) => r.date < today),
    today: open.filter((r) => r.date === today),
    soon: open.filter((r) => r.date > today),
  };
}

// Quotes whose next approval step belongs to this role.
export const awaiting = (db: DB, role: Role) =>
  list(db, "quote").filter((q) => turnOf(q, role));

export function findGoods(db: DB, query: string, category = "") {
  const words = searchKey(query).split(" ").filter(Boolean),
    within = category ? descendants(db, category) : undefined;
  return list(db, "product").filter((p) => {
    const text = searchKey([p.id, p.name, p.color, p.keywords].join(" "));
    if (within && !within.has(p.parent ?? "")) return false;
    return p.active && words.every((w) => text.includes(w));
  });
}

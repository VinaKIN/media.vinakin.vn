import { searchKey } from "./customer-demo";
import { cash, plus, tariff, total, vi } from "./sales-calc";
import { list, type DB, type Kind, type Role, type Row } from "./sales-model";
import type { ModuleSlug } from "../../config/business-menu.config";
import { leadTab } from "./after-view";
import { siteTab } from "./web-view";
import { lotTab } from "./lots";

// Every function here reads a database that is already limited to the current
// role by scope(), so nothing can surface a record the lists would hide.
export const groups: {
  kind: Kind;
  slug: ModuleSlug;
  label: string;
  // The list tab that shows this kind, when it is not the first one.
  tab?: string;
}[] = [
  { kind: "customer", slug: "crm-customers", label: "Khách hàng" },
  { kind: "contact", slug: "crm-contacts", label: "Liên hệ" },
  { kind: "deal", slug: "crm-deals", label: "Cơ hội" },
  { kind: "quote", slug: "crm-quotes", label: "Báo giá" },
  { kind: "order", slug: "crm-orders", label: "Đơn hàng" },
  { kind: "product", slug: "crm-products", label: "Hàng hóa" },
  { kind: "activity", slug: "crm-activities", label: "Hoạt động" },
  { kind: "lead", slug: "crm-customers", label: leadTab, tab: leadTab },
  { kind: "site", slug: "crm-deals", label: siteTab, tab: siteTab },
  { kind: "lot", slug: "crm-products", label: lotTab, tab: lotTab },
];
const join = (...parts: (string | undefined | false)[]) =>
  parts.filter(Boolean).join(" · ");

function describe(db: DB, r: Row, today: string) {
  const customer = r.customer ? db[r.customer]?.name : undefined,
    // Deals and orders are usually named after their customer already.
    buyer = customer === r.name ? undefined : customer;
  switch (r.kind) {
    case "customer":
      return join(r.city, r.phone, r.rep);
    case "lead":
      return join(r.status, r.phone, r.rep || "Chưa giao");
    case "site":
      return join(r.group, r.city, r.rep);
    case "lot":
      return join(r.org, r.status, "dự kiến " + vi(r.eta));
    case "contact":
      return join(buyer, r.job, r.phone);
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
function score(db: DB, r: Row, words: string[], phrase: string, digits: string) {
  const id = searchKey(r.id),
    name = searchKey(r.name);
  if (id === phrase) return 0;
  if (digits) {
    const numbers = [r.phone, r.taxId].map((x) => x?.replace(/\D/g, "") ?? "");
    if (numbers.some((n) => n.includes(digits))) return 2;
  }
  const buyer = r.customer ? db[r.customer]?.name : "";
  const text = searchKey(
    [r.id, r.name, r.shortName, r.phone, r.email, r.taxId, r.color, buyer]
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
  return groups.flatMap((group) => {
    const found = list(db, group.kind)
      .map((r) => ({
        r,
        rank: score(db, r, words, phrase, digits.length > 2 ? digits : ""),
      }))
      .filter((x): x is { r: Row; rank: number } => x.rank !== undefined)
      .sort(
        (a, b) =>
          a.rank - b.rank || Number(b.r.active) - Number(a.r.active),
      );
    if (!found.length) return [];
    return {
      ...group,
      count: found.length,
      hits: found.slice(0, limit).map(
        ({ r }): Hit => ({
          id: r.id,
          name: r.name,
          info: join(describe(db, r, today), !r.active && "Ngừng theo dõi"),
        }),
      ),
    };
  });
}

export function reminders(db: DB, today: string, ahead = 7) {
  const open = list(db, "activity")
    .filter((r) => r.status !== "Hoàn thành" && r.date <= plus(today, ahead))
    .sort((a, b) =>
      (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")),
    );
  return {
    late: open.filter((r) => r.date < today),
    today: open.filter((r) => r.date === today),
    soon: open.filter((r) => r.date > today),
  };
}

// Quotes whose next approval step belongs to this role and was written by
// someone else; the same rule as the approval box on the quote.
export function awaiting(db: DB, role: Role) {
  return list(db, "quote").filter(
    (q) =>
      q.status === "Chờ duyệt" &&
      q.approval?.[q.approved?.length ?? 0] === role &&
      q.creator !== role &&
      q.sender !== role,
  );
}

export function findGoods(db: DB, query: string) {
  const words = searchKey(query).split(" ").filter(Boolean);
  return list(db, "product").filter((p) => {
    const text = searchKey([p.id, p.name, p.color, p.keywords].join(" "));
    return p.active && words.every((w) => text.includes(w));
  });
}

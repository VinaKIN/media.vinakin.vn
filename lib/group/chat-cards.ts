import { customerKey, decodeDirectory } from "../crm/customer-demo";
import { describe, linkTo } from "../crm/quick-find";
import { searchKey } from "../crm/customer-demo";
import { localDay, resolveCustomer } from "../crm/sales-calc";
import { list, salesKey, type DB, type Row } from "../crm/sales-model";
import { seedAll } from "../crm/sales-seed-web";
import { loadChanges, mergeDirectory } from "../crm/sales-store";
import { turnOf } from "../crm/after-view";
import { person } from "./chat-people";
import type { Card, CardKind } from "./chat-rooms";
import { demoNow } from "./demo";

// CRM records shown in chat. Loaded only when a card is on screen, because the
// sample book is large.
const today = localDay(demoNow);
let base: DB | undefined;
export function openBook(get: (key: string) => string | null): DB {
  base ??= seedAll(demoNow);
  return {
    ...mergeDirectory(base, decodeDirectory(get(customerKey)), today),
    ...loadChanges(get(salesKey))?.rows,
  };
}
const customerOf = (db: DB, r: Row) =>
  r.customer ? db[resolveCustomer(db, r.customer)] : undefined;
// Same limits as the CRM lists: managers see every record, a sale only their
// own customers, everyone else in the company only goods.
export function sees(db: DB, who: string, r: Row) {
  const p = person(who);
  if (!p || p.outside) return false;
  if (p.role === "director" || p.role === "manager" || r.kind === "product")
    return true;
  return p.role === "sale" && (customerOf(db, r) ?? r).rep === p.name;
}
export type CardInfo =
  | { state: "missing" | "hidden" }
  | {
      state: "ok";
      name: string;
      info: string;
      approve: boolean;
      page: string;
      query: string;
    };
export function cardInfo(db: DB, who: string, c: Card): CardInfo {
  const r = Object.hasOwn(db, c.id) ? db[c.id] : undefined;
  if (!r || r.kind !== c.kind) return { state: "missing" };
  if (!sees(db, who, r)) return { state: "hidden" };
  const role = person(who)?.role,
    [page, query] = linkTo(r);
  return {
    state: "ok",
    name: r.name,
    info: describe(db, r, today),
    approve: !!role && turnOf(r, role) === "approve",
    page,
    query: new URLSearchParams(
      Object.entries(query).filter(([, value]) => value),
    ).toString(),
  };
}
export function findCards(
  db: DB,
  who: string,
  kind: CardKind,
  text: string,
  limit = 8,
) {
  const words = searchKey(text).split(" ").filter(Boolean);
  return list(db, kind)
    .filter((r) => {
      const all = searchKey(
        [r.id, r.name, customerOf(db, r)?.name].filter(Boolean).join(" "),
      );
      return (
        r.active && sees(db, who, r) && words.every((w) => all.includes(w))
      );
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit)
    .map((r) => ({ id: r.id, name: r.name, info: describe(db, r, today) }));
}

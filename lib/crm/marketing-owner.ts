import { phoneKey } from "../../shared/data/logic/twins";
import { customerKey, decodeDirectory } from "./customer-demo";
import { demoNow } from "../group/demo";
import { localDay } from "./sales-calc";
import { list, live, salesKey, type DB } from "./sales-model";
import { seedAll } from "./sales-seed-web";
import { loadChanges, mergeDirectory } from "./sales-store";

type Contact = { phone?: string; email?: string };
// undefined = new contact. null = ambiguous or unreadable. Never return a customer record.
export type ResolveOwner = (contact: Contact) => string | null | undefined;
export function ownerIndex(db: DB): ResolveOwner {
  const keys = new Map<string, Set<string>>();
  const phone = (v?: string) => phoneKey(v);
  const email = (v?: string) => v?.trim().toLowerCase();
  for (const row of [...list(db, "customer"), ...list(db, "contact")]) {
    const customer = row.kind === "customer" ? row : db[row.customer ?? ""];
    if (!customer || customer.mergedInto) continue;
    for (const key of [phone(row.phone), phone(row.phone2), email(row.email)]) {
      if (!key) continue;
      const ids = keys.get(key) ?? new Set<string>();
      ids.add(customer.id);
      keys.set(key, ids);
    }
  }
  return (c) => {
    const ids = new Set([
      ...(keys.get(phone(c.phone)) ?? []),
      ...(keys.get(email(c.email) ?? "") ?? []),
    ]);
    if (!ids.size) return undefined;
    const row = db[Array.from(ids)[0]];
    return ids.size === 1 &&
      row.active &&
      !row.team &&
      !row.assignedSaleId &&
      row.rep
      ? row.rep
      : null;
  };
}

// Standalone public preview only. Rebuild from the current revision for each batch.
export function previewOwners(): ResolveOwner {
  try {
    const changes = loadChanges(localStorage.getItem(salesKey));
    const dir = decodeDirectory(localStorage.getItem(customerKey));
    if (changes && dir) {
      const base = mergeDirectory(seedAll(demoNow), dir, localDay(demoNow));
      return ownerIndex(live({ ...base, ...changes.rows }));
    }
  } catch {
    // Storage blocked: the lead can still be saved for review.
  }
  return () => null;
}

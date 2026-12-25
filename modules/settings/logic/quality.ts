// What is missing on the records in view. The settings page, the work desk,
// the report and the hints all count with these same tests.
import { type DB, type Row, list } from "../../../lib/crm/sales-model";
import { phoneKey } from "../../../shared/data/logic/twins";
import {
  carries,
  listFields,
  listKeys,
  listNames,
  listOf,
  wordsOf,
  type ListKey,
} from "./lists";
import { idleClients } from "./watch";

export const needs = {
  phone: "Khách thiếu điện thoại",
  tax: "Khách công ty thiếu mã số thuế",
  city: "Khách thiếu tỉnh, thành",
  group: "Khách thiếu nhóm",
  rep: "Khách chưa có người phụ trách",
  twin: "Khách có thể trùng",
  person: "Liên hệ thiếu điện thoại và email",
  words: "Giá trị ngoài danh mục",
  idle: "Khách lâu không chăm sóc",
} as const;
export type Need = keyof typeof needs;
export const isNeed = (v: string | undefined): v is Need =>
  !!v && Object.hasOwn(needs, v);

// Words a record holds that its list no longer has.
export function strays(
  db: DB,
  r: Row,
  known = knownWords(db),
): { key: ListKey; word: string }[] {
  return listKeys.flatMap((key) =>
    carries(key, r)
      ? wordsOf(key, r)
          .filter((w) => !known(key).has(w))
          .map((word) => ({ key, word }))
      : [],
  );
}
// Each list is read once, however many records are held against it.
function knownWords(db: DB) {
  const sets = new Map<ListKey, Set<string>>();
  return (key: ListKey) => {
    let names = sets.get(key);
    if (!names) {
      names = new Set(listOf(db.settings?.lists, key).map((x) => x.name));
      sets.set(key, names);
    }
    return names;
  };
}
export const strayText = (db: DB, r: Row) =>
  strays(db, r)
    .map((x) => listNames[x.key] + ": " + x.word)
    .join(", ");

export function gaps(db: DB, today: string): Record<Need, Row[]> {
  const clients = list(db, "customer").filter((r) => r.active && !r.mergedInto),
    marks = new Map<string, Row[]>();
  for (const c of clients)
    for (const k of [
      phoneKey(c.phone) && "p" + phoneKey(c.phone),
      c.taxId && "t" + c.taxId.replace(/\s/g, ""),
      c.email && "e" + c.email.toLowerCase(),
    ])
      if (k) marks.set(k, [...(marks.get(k) ?? []), c]);
  const known = knownWords(db),
    carriers = new Set<string>(
      listKeys.flatMap((key) => listFields[key].kinds),
    );
  return {
    phone: clients.filter((c) => !c.phone),
    tax: clients.filter((c) => c.legal === "Công ty" && !c.taxId),
    city: clients.filter((c) => !c.city),
    group: clients.filter((c) => !c.group),
    rep: clients.filter((c) => !c.rep),
    twin: [...new Set([...marks.values()].filter((g) => g.length > 1).flat())],
    person: list(db, "contact").filter((c) => c.active && !c.phone && !c.email),
    words: Object.values(db).filter(
      (r) =>
        carriers.has(r.kind) && r.active && strays(db, r, known).length > 0,
    ),
    idle: idleClients(db, today).map((x) => x.row),
  };
}
// The part a person can fill in: missing facts, not opinions about care.
export const toFill: Need[] = [
  "phone",
  "tax",
  "city",
  "group",
  "rep",
  "twin",
  "person",
  "words",
];

// Records a rule from Settings points at: goods held too long, customers left
// alone, papers forgotten.
import { type DB, type Row, list } from "../../../lib/crm/sales-model";
import {
  confirmed,
  days,
  dealerRank,
  plus,
  quantity,
} from "../../../lib/crm/sales-calc";
import { noContact } from "../../../lib/crm/web-view";
import { defaultHolds, docsOf, holdsOf, idleOf, scoringOf } from "./rules";
import { scoreOf } from "./score";

export function holdEnd(
  db: DB,
  o: Row,
  from: string,
  today: string,
  rule = holdsOf(db.settings),
) {
  const rank = dealerRank(db, o.customer ?? "", today);
  return plus(from, rule.days + (rank ? rule.ranks[rank - 1] : 0));
}
// Orders whose goods still sit in the warehouse, the oldest promise first.
// An order confirmed before it carried its own day keeps the first rule.
export function heldOrders(db: DB, today: string) {
  return list(db, "order")
    .filter(
      (o) => confirmed(o) && o.lines?.some((l) => quantity(l) > l.delivered),
    )
    .map((order) => {
      const until =
        order.holdUntil ?? holdEnd(db, order, order.date, today, defaultHolds);
      return { order, until, left: days(today, until) };
    })
    .sort((a, b) => a.until.localeCompare(b.until));
}
// Drafts nobody came back to, and offers about to run out.
export const forgotten = (db: DB, today: string) =>
  [...list(db, "quote"), ...list(db, "order")].filter(
    (r) =>
      r.status === "Nháp" &&
      days(r.date, today) >= docsOf(db.settings).draftDays,
  );
export const expiring = (
  db: DB,
  today: string,
  ahead = docsOf(db.settings).quoteWarn,
) =>
  list(db, "quote").filter(
    (q) =>
      ["Đã duyệt", "Đã gửi"].includes(q.status) &&
      !!q.until &&
      q.until >= today &&
      days(today, q.until) <= ahead,
  );
// The last day anyone dealt with each customer.
export function lastTouch(db: DB, today: string) {
  const last = new Map<string, string>();
  for (const r of Object.values(db)) {
    if (!r.customer || !["order", "quote", "activity"].includes(r.kind))
      continue;
    if (r.kind === "activity" && !(r.status === "Hoàn thành" || r.result))
      continue;
    if (r.date > today || r.date <= (last.get(r.customer) ?? "")) continue;
    last.set(r.customer, r.date);
  }
  return last;
}
export function idleClients(
  db: DB,
  today: string,
  limit = idleOf(db.settings),
) {
  const last = lastTouch(db, today);
  return list(db, "customer")
    .filter((c) => c.active && !c.mergedInto)
    .map((row) => {
      const at = last.get(row.id);
      return {
        row,
        idle: at ? days(at, today) : undefined,
        // A customer just written down has not been neglected yet.
        since: days(at ?? row.date, today),
      };
    })
    .filter((x) => x.since >= limit)
    .sort((a, b) => b.since - a.since);
}
// Leads worth calling first: hot by the points in Settings, nobody has yet, and
// the person has not asked to be left alone.
export function hotLeads(db: DB) {
  const rules = scoringOf(db.settings);
  return list(db, "lead")
    .filter((r) => r.active && r.status === "Mới" && !noContact(r))
    .map((lead) => ({ lead, score: scoreOf(lead, rules) }))
    .filter((x) => x.score.level === "Nóng")
    .sort((a, b) => b.score.points - a.score.points);
}
